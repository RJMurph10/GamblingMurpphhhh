"""Live NBA model props: rebound and block unders (bets), assist unders (tracked only). One unit each, always.

A pick is saved at the DraftKings line and price the first time it qualifies and never changes. It's graded from
the season's saved results. Reads saved files and sportsdataverse's free box scores; makes no odds requests.

  python nba.py --site props-site --data line-history/data --cache boxes
  in   <site>/nba/upcoming.json, <site>/nba/<season>/*.json, <data>/nba/<season>/*.json (opening spread and total),
       <data>/injuries/nba/*.json
  out  <site>/nba/model-props.json (picks, and `against`: rebound unders this model says to skip, which the props
       page takes off the older ★ rebound list; those lost 34 units over 2,212 bets, 2023-24 to 2026-27)
       <site>/nba/away.json (how many of his team's games in a row each player has missed, for the prop leads job)
"""
import argparse
import glob
import json
import os
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

import nba_engine as e
from common import chance_of, grade, open_games, read, save, season_of, stamp, under_chance, when, worst_price

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE_FROM = "2026-12-26"
BOX = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_player_boxscores/player_box_{}.parquet"
BETS = {"Rebounds", "Blocks"}  # Assists lost at the lines our log could catch in 2026-27, so it's tracked, not bet
PAIRS = {"Reb+Ast": ("Rebounds", "Assists")}  # tracked: early lines only (research/props/rebounds_assists.md)
MIN_EDGE, STAR2 = 0.01, 0.03
MINUTES_DOWN = -4  # last three games' minutes against his expected minutes
LOW, HIGH = -180, 160  # prices the test graded


def boxes(cache, season, now):
    """Four earlier seasons to learn from and this one. Finished seasons are downloaded once per runner."""
    os.makedirs(cache, exist_ok=True)
    out = []
    for y in range(2023, season + 1):
        f = os.path.join(cache, f"player_box_{y}.parquet")
        if y == season or not os.path.exists(f):
            urllib.request.urlretrieve(BOX.format(y), f + ".tmp")
            os.replace(f + ".tmp", f)
        out.append(f)
    return out


def opener(game):
    """(points the home team is favored by, total) when the game was first posted, else as posted last."""
    for k in ("open", "close"):
        board = ((game.get("lines") or {}).get(k) or {}).get("scoreboard") or []
        for b in board:
            if b.get("spread") is not None and b.get("overUnder") is not None:
                return -float(b["spread"]), float(b["overUnder"])
    return None


def listed_out(data, now):
    """Names listed Out on the newest saved injury report (none when it's more than 2 days old)."""
    files = sorted(glob.glob(os.path.join(data, "injuries", "nba", "*.json")))
    for f in reversed(files):
        snaps = (read(f) or {}).get("snapshots") or []
        if snaps:
            if now - when(snaps[-1]["at"]) > timedelta(days=2):
                return set()
            return {(e.norm(p[0]), p[1]) for p in snaps[-1]["players"].values() if p[3] == "Out"}
    return set()


def board_rows(upcoming, now):
    """Posted lines on games that start more than an hour from now, at prices the test graded."""
    for g in open_games(upcoming, now):
        for r in g.get("props") or []:
            name, team, market, line, over, under = r[:6]
            if (market in e.MARKETS or market in PAIRS) and None not in (line, over, under) and LOW <= over <= HIGH and LOW <= under <= HIGH:
                if float(chance_of(over) + chance_of(under)) > 1:
                    yield g, name, team, market, line, over, under


def project(walker, games, out, models, season):
    """A feature row with projections for each player posted in `games`."""
    latest = {}
    res = []
    for g, players, spread, total, box in games:
        ids_of = {}
        for a, name, team, team_id in box:
            ids_of.setdefault((name, team), a)
            latest[team] = team_id
        ab = {"away": g["away"]["abbr"], "home": g["home"]["abbr"]}
        for side, abbr in ab.items():
            opp = ab["home" if side == "away" else "away"]
            if abbr not in latest or opp not in latest:
                continue
            ids = [ids_of[(n, t)] for n, t in players if t == abbr and (n, t) in ids_of]
            gone = frozenset(a for (n, t), a in ids_of.items() if (n, t) in out)
            day = pd.Timestamp(when(g["date"]) - timedelta(hours=5)).tz_localize(None).normalize()
            rows = walker.rows(day, ids, latest[abbr], latest[opp], season, side == "home", gone)
            d = pd.DataFrame([(g["id"], season, latest[abbr], *r) for r in rows],
                             columns=["gid", "season", "team_id"] + e.NAMES)
            d["spr"], d["tot"] = spread if side == "home" else -spread, total
            res.append(d)
    if not res or not sum(map(len, res)):
        return pd.DataFrame()
    d = pd.concat(res)
    d = d[d.em >= 8]
    return e.predict(models, e.with_lines(d)) if len(d) else d

def away(box, season):
    """{team: {through: its last finished game's day, missed: {player: team games in a row he has missed, 3+}}}."""
    b = box[box.season == season].sort_values(["dt", "game_id"])
    last = b.drop_duplicates("aid", keep="last")  # the team he last played for
    out = {}
    for team, g in b.groupby("team_abbreviation"):
        n = {gid: i for i, gid in enumerate(g.drop_duplicates("gid").gid)}
        mine = last[last.team_abbreviation == team]
        gone = {r.athlete_display_name: len(n) - 1 - n[r.gid] for r in mine.itertuples()}
        out[team] = {"through": g.dt.max().strftime("%Y-%m-%d"), "missed": {k: v for k, v in gone.items() if v >= 3}}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--data", required=True)
    ap.add_argument("--cache", default="boxes")
    ap.add_argument("--now", help="pretend it is this time (tests)")
    a = ap.parse_args()
    now = when(a.now) if a.now else datetime.now(timezone.utc)
    season, label = season_of(now)
    target = os.path.join(a.site, "nba", "model-props.json")
    saved = read(target, {}) or {}
    picks = saved.get("picks", []) if saved.get("season") == label else []
    against = []  # rebound lines where our chance of the under is below what its price needs
    rows = list(board_rows(read(os.path.join(a.site, "nba", "upcoming.json"), []), now))
    if rows:
        weights = read(os.path.join(HERE, "nba_weights.json"))
        box = e.load(boxes(a.cache, season, now))
        today = pd.Timestamp(now - timedelta(hours=5)).tz_localize(None).normalize()
        box = box[box.dt < today]  # finished days only
        with open(os.path.join(a.site, "nba", "away.json"), "w") as f:
            json.dump(dict(updated=stamp(now), season=label, teams=away(box, season)), f, separators=(",", ":"))
        walker, train = e.history(box, rows_until=season - 1)
        lines = pd.read_csv(os.path.join(HERE, "nba_openers.csv"), dtype={"gid": str})
        y = box[["gid", "aid", "team_abbreviation", "minutes", "rebounds", "assists", "blocks"]]
        train = train.merge(y, on=["gid", "aid"]).merge(
            lines, left_on=["gid", "team_abbreviation"], right_on=["gid", "tm"], how="left")
        train = e.with_lines(train[train.em >= 12])
        models = e.fit(train)
        now_box = box[box.season == season].drop_duplicates("aid", keep="last")
        who = [(r.aid, e.norm(r.athlete_display_name), r.team_abbreviation, r.team_id) for r in now_box.itertuples()]
        out = listed_out(a.data, now)
        games = {}
        for g, name, team, *_ in rows:
            games.setdefault(g["id"], (g, set()))[1].add((e.norm(name), team))
        slate = []
        for gid, (g, players) in games.items():
            f = glob.glob(os.path.join(a.data, "nba", label, f"*-{gid}.json"))
            line = opener(read(f[0], {})) if f else None
            # no opening line saved: an even game with the usual total. Left blank, the trees (which learned with a line)
            # cut a 33-minute starter to 14, which would make every under look good
            slate.append((g, sorted(players), *(line or (0.0, float(train.tot.mean()))), who))
        d = project(walker, slate, out, models, season)
        names = {(n, t): i for i, n, t, _ in who}
        by = {(str(r.gid), r.aid): r for r in d.itertuples()} if len(d) else {}
        have = {(p["id"], e.norm(p["player"]), p["market"]) for p in picks}
        board = {(str(g["id"]), e.norm(name), market): [line, under] for g, name, team, market, line, over, under in rows}
        for p in picks:  # where each open pick's line is now, so the site can say when it's too late
            at = board.get((p["id"], e.norm(p["player"]), p["market"]))
            if at and not p.get("result"):
                p["now"] = at
        for g, name, team, market, line, over, under in rows:
            r = by.get((str(g["id"]), names.get((e.norm(name), team))))
            if r is None:
                continue
            mu = sum(float(getattr(r, f"proj_{m}")) for m in PAIRS.get(market, (market,)))
            f = float(under_chance(mu, line, over, under, 0.8 * r.ms / r.em, weights[market]))
            edge = f - float(chance_of(under))
            # minutes down: the line already has it, and he tends to get them back. Those unders lost 9.5% a bet, so no
            # pick, and no ★ from the site's rebound rule either (research/props/rebound_tuning.md)
            low = r.l3 - r.em <= MINUTES_DOWN
            if market == "Rebounds" and (edge < 0 or low):
                against.append(f"{g['id']}|{e.norm(name)}")
            if low or edge <= MIN_EDGE or (str(g["id"]), e.norm(name), market) in have:
                continue
            picks.append(dict(id=str(g["id"]), date=g["date"], game=g["name"], player=name, team=team, market=market,
                              side="under", line=line, price=under, proj=round(mu, 1), chance=round(f, 3),
                              edge=round(edge, 3), stars=0 if market not in BETS else 2 if edge > STAR2 else 1,
                              worst=worst_price(f, MIN_EDGE, LOW), at=stamp(now)))
    grade(picks, a.site, "nba", label, now)
    save(target, picks, label, LIVE_FROM, now, len(rows), against=sorted(set(against)))


if __name__ == "__main__":
    sys.exit(main())

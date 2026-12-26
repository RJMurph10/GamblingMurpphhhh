"""Live NBA model props: rebound and block unders (bets), assist unders (tracked only). One unit each, always.

A pick is saved at the DraftKings line and price the first time it qualifies and never changes. It's graded from
the season's saved results. Reads saved files and sportsdataverse's free box scores; makes no odds requests.

  python run.py --site props-site --data line-history/data --cache boxes
  in   <site>/nba/upcoming.json, <site>/nba/<season>/*.json, <data>/nba/<season>/*.json (opening spread and total),
       <data>/injuries/nba/*.json
  out  <site>/nba/model-props.json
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
from scipy.stats import nbinom

import engine as e

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE_FROM = "2026-12-26"
BOX = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_player_boxscores/player_box_{}.parquet"
BETS = {"Rebounds", "Blocks"}  # Assists lost at the lines our log could catch in 2026-27, so it's tracked, not bet
MIN_EDGE, STAR2 = 0.01, 0.03
LOW, HIGH = -180, 160  # prices the test graded
LAST_CALL = timedelta(hours=1)  # picks found in the last hour lost in the replay
VOID_DAYS = 3


def chance_of(odds):
    odds = np.asarray(odds, float)
    return np.where(odds < 0, -odds / (100 - odds), 100 / (100 + odds))


def payout(odds):
    return odds / 100 if odds > 0 else 100 / -odds


def american(p):
    """The American price that needs a win rate of p."""
    return round(-100 * p / (1 - p)) if p > 0.5 else round(100 * (1 - p) / p)


def model_under(mu, line, spread, cv):
    """Chance the count lands under the line: negative binomial, wider when his minutes jump around."""
    mu = np.maximum(mu, 0.05)
    v = mu + spread * mu**2 + 0.5 * (mu * cv) ** 2 + 1e-6
    r = mu**2 / (v - mu)
    return nbinom.cdf(np.floor(line), r, r / (r + mu)).clip(0.005, 0.995)


def under_chance(mu, line, over, under, cv, w):
    logit = lambda p: np.log(p / (1 - p))
    po, pu = chance_of(over), chance_of(under)
    z = w["weights"][0] + w["weights"][1] * logit(pu / (pu + po)) + w["weights"][2] * logit(
        model_under(mu, line, w["spread"], cv))
    return 1 / (1 + np.exp(-z))


def worst_price(f):
    """The worst price that still leaves the smallest edge we bet."""
    return max(LOW, american(f - MIN_EDGE)) if f - MIN_EDGE > 0.5 else american(f - MIN_EDGE)


def read(path, default=None):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def when(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def season_of(now):
    y = now.year if now.month >= 8 else now.year - 1
    return y + 1, f"{y}-{str(y + 1)[2:]}"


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
    for g in upcoming or []:
        if when(g["date"]) - now <= LAST_CALL:
            continue
        for r in g.get("props") or []:
            name, team, market, line, over, under = r[:6]
            if market in e.MARKETS and None not in (line, over, under) and LOW <= over <= HIGH and LOW <= under <= HIGH:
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


def grade(picks, site, label, now):
    results = {}
    if any(not p.get("result") for p in picks):
        for f in glob.glob(os.path.join(site, "nba", label, "*.json")):
            for g in read(f, []):
                for r in g.get("props") or []:
                    if len(r) > 6 and r[6] is not None:
                        results[(str(g["id"]), e.norm(r[0]), r[2])] = r[6]
    for p in picks:
        if p.get("result"):
            continue
        a = results.get((p["id"], e.norm(p["player"]), p["market"]))
        if a is not None:
            p["actual"] = a
            p["result"] = "push" if a == p["line"] else "win" if a < p["line"] else "loss"
        elif now - when(p["date"]) > timedelta(days=VOID_DAYS):
            p["result"] = "void"
    return picks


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
    rows = list(board_rows(read(os.path.join(a.site, "nba", "upcoming.json"), []), now))
    if rows:
        weights = read(os.path.join(HERE, "weights.json"))
        box = e.load(boxes(a.cache, season, now))
        today = pd.Timestamp(now - timedelta(hours=5)).tz_localize(None).normalize()
        box = box[box.dt < today]  # finished days only
        walker, train = e.history(box, rows_until=season - 1)
        lines = pd.read_csv(os.path.join(HERE, "openers.csv"), dtype={"gid": str})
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
            slate.append((g, sorted(players), *(line or (np.nan, np.nan)), who))
        d = project(walker, slate, out, models, season)
        names = {(n, t): i for i, n, t, _ in who}
        by = {(str(r.gid), r.aid): r for r in d.itertuples()} if len(d) else {}
        have = {(p["id"], e.norm(p["player"]), p["market"]) for p in picks}
        for g, name, team, market, line, over, under in rows:
            r = by.get((str(g["id"]), names.get((e.norm(name), team))))
            if r is None:
                continue
            mu = float(getattr(r, f"proj_{market}"))
            f = float(under_chance(mu, line, over, under, 0.8 * r.ms / r.em, weights[market]))
            edge = f - float(chance_of(under))
            if edge <= MIN_EDGE or (str(g["id"]), e.norm(name), market) in have:
                continue
            picks.append(dict(id=str(g["id"]), date=g["date"], game=g["name"], player=name, team=team, market=market,
                              side="under", line=line, price=under, proj=round(mu, 1), chance=round(f, 3),
                              edge=round(edge, 3), stars=0 if market not in BETS else 2 if edge > STAR2 else 1,
                              worst=worst_price(f), at=now.isoformat(timespec="seconds").replace("+00:00", "Z")))
    grade(picks, a.site, label, now)
    picks.sort(key=lambda p: (p["date"], -p["stars"], -p["edge"]))
    with open(target, "w") as f:
        json.dump(dict(updated=now.isoformat(timespec="seconds").replace("+00:00", "Z"), season=label,
                       liveFrom=LIVE_FROM, picks=picks), f, separators=(",", ":"))
    done = [p for p in picks if p.get("result") in ("win", "loss") and p["stars"]]
    units = sum(payout(p["price"]) if p["result"] == "win" else -1 for p in done)
    print(f"{len(picks)} picks saved, {len(rows)} lines read, record "
          f"{sum(p['result'] == 'win' for p in done)}-{sum(p['result'] == 'loss' for p in done)}, {units:+.1f}u")


if __name__ == "__main__":
    sys.exit(main())

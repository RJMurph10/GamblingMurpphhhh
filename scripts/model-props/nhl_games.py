"""Live NHL shot-quality model (nhl_shots.py): win chances and expected goals for the next few days, and goalie saves unders.

Free data only: sportsdataverse play-by-play, schedule and box scores. The moneyline and total picks are made from
shot-model.json by scripts/picks/nhl-picks.ts, which sees new lines within a minute.

  python nhl_games.py --site props-site --cache boxes
  in   <site>/nhl/upcoming.json, <site>/nhl/<season>/*.json
  out  <site>/nhl/shot-model.json, saves picks added to <site>/nhl/model-props.json
"""
import argparse
import json
import os
import pickle
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

import pandas as pd

import nhl_shots as e
from common import chance_of, grade, norm, open_games, read, season_of, stamp, under_chance, when, worst_price
from nhl_engine import key

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"
PLAYS = DATA + "nhl_pbp_full/play_by_play_{}.parquet"
SCHEDULE = DATA + "nhl_schedules/nhl_schedule_{}.parquet"
BOX = DATA + "nhl_player_boxscores/player_box_{}.parquet"
FIRST = 2022  # ratings fade fast: starting in 2021-22 moves today's win chances by 0.1 points at most
AHEAD = 4  # days
SAVES_EDGE, LOW, HIGH, SPREAD = 0.02, -200, 180, 0.08
ESPN = {"LAK": "LA", "NJD": "NJ", "SJS": "SJ", "TBL": "TB", "UTA": "UTAH"}


def fetch(url, path):
    urllib.request.urlretrieve(url, path + ".tmp")
    os.replace(path + ".tmp", path)


def season_tables(cache, y, current):
    """A finished season is condensed once and kept."""
    f = os.path.join(cache, f"nhl_shots_{y}.pkl")
    if not current and os.path.exists(f):
        with open(f, "rb") as h:
            return pickle.load(h)
    raw = os.path.join(cache, "nhl_plays.parquet")
    fetch(PLAYS.format(y), raw)
    out = e.condense(raw)
    os.remove(raw)
    if not current:
        with open(f, "wb") as h:
            pickle.dump(out, h)
    return out


def ahead(ratings, sched, played, today, weights):
    """One row per game in the next few days. Games played but not in the plays file yet still count as rest."""
    sched = sched[sched.game_type.isin(["R", "P"])].sort_values("game_time")
    sched = sched.assign(day=[e.days_of(d) for d in sched.game_date])
    for g in sched[(sched.day < today) & ~sched.game_id.astype(str).isin(played)].itertuples():
        if g.day >= today - 10:
            for t in (g.home_team_abbr, g.away_team_abbr):
                ratings.days[e.franchise(t)] = sorted(ratings.days[e.franchise(t)] + [g.day])[-6:]
    rows = []
    for g in sched[(sched.day >= today) & (sched.day < today + AHEAD)].itertuples():
        # a team's own game tonight comes before its game tomorrow
        kept = {t: list(ratings.days[t]) for t in map(e.franchise, (g.home_team_abbr, g.away_team_abbr))}
        between = sched[(sched.day >= today) & (sched.day < g.day)]
        for t in kept:
            days = [b.day for b in between.itertuples() if t in map(e.franchise, (b.home_team_abbr, b.away_team_abbr))]
            ratings.days[t] = (kept[t] + days)[-6:]
        f = ratings.features(g.home_team_abbr, g.away_team_abbr, int(g.season), g.day, g.game_type == "P")
        ratings.days.update(kept)
        rows.append({"gid": str(g.game_id), "day": g.day, "date": g.game_date, "start": g.game_time, **f,
                     "home_abbr": g.home_team_abbr, "away_abbr": g.away_team_abbr})
    return e.predict(pd.DataFrame(rows), weights) if rows else pd.DataFrame()


def goalie_ids(cache, season):
    """{(initial|last name, team): id} from this season's box scores; None when two share it."""
    f = os.path.join(cache, f"nhl_box_{season}.parquet")
    if not os.path.exists(f):
        fetch(BOX.format(season), f)
    d = pd.read_parquet(f, columns=["player_id", "player_name", "team_abbrev", "position", "game_id"])
    d = d[d.position.isna()].sort_values("game_id").drop_duplicates("player_id", keep="last")
    out = {}
    for p, n, t in zip(d.player_id, d.player_name, d.team_abbrev):
        out[key(n), t] = None if (key(n), t) in out else int(p)
    return out


def saves_picks(picks, games, board, ratings, starters, ids, weights, now):
    """Unders where the saves projection beats the price by 2+ points, at the first line that qualifies."""
    have = {(p["id"], norm(p["player"])) for p in picks if p["market"] == "Saves"}
    to_nhl = {v: k for k, v in ESPN.items()}
    by, rows, seen = {}, [], 0
    for g in games.to_dict("records"):
        by[g["home_abbr"], g["away_abbr"], g["date"]] = g
    for g in open_games(board, now):
        home, away = (to_nhl.get(g[s]["abbr"], g[s]["abbr"]) for s in ("home", "away"))
        day = (when(g["date"]) - timedelta(hours=5)).strftime("%Y-%m-%d")
        m = by.get((home, away, day))
        for name, team, market, line, over, under, *_ in g.get("props") or []:
            if market != "Saves" or not m or None in (line, over, under):
                continue
            if not (LOW <= over <= HIGH and LOW <= under <= HIGH) or float(chance_of(over) + chance_of(under)) <= 1:
                continue
            seen += 1
            t = to_nhl.get(team, team)
            goalie = ids.get((key(name), t))
            row = goalie and ratings.goalie_row(m, "h" if t == home else "a", goalie, m["day"])
            if row and (str(g["id"]), norm(name)) not in have:
                rows.append({"gid": m["gid"], **row, "pick": (g, name, team, line, over, under)})
    if not rows:
        return seen
    model = e.fit_saves(starters)
    d = e.with_game(pd.DataFrame(rows), games)
    for (g, name, team, line, over, under), mu in zip(d.pick, model.predict(d[e.SAVES])):
        f = float(under_chance(mu, line, over, under, SPREAD, weights["Saves"]))
        edge = f - float(chance_of(under))
        if edge > SAVES_EDGE:
            picks.append(dict(id=str(g["id"]), date=g["date"], game=g["name"], player=name, team=team, market="Saves",
                              side="under", line=line, price=under, proj=round(float(mu), 1), chance=round(f, 3),
                              edge=round(edge, 3), stars=0, worst=worst_price(f, SAVES_EDGE, LOW), at=stamp(now)))
    return seen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--cache", default="boxes")
    ap.add_argument("--now", help="pretend it is this time (tests)")
    a = ap.parse_args()
    now = when(a.now) if a.now else datetime.now(timezone.utc)
    season, label = season_of(now)
    os.makedirs(a.cache, exist_ok=True)
    weights = read(os.path.join(HERE, "nhl_shot_weights.json"))
    tables = [season_tables(a.cache, y, y == season) for y in range(FIRST, season + 1)]
    teams, goalies, skaters = (pd.concat([t[i] for t in tables], ignore_index=True) for i in range(3))
    today = (now - timedelta(hours=5)).strftime("%Y-%m-%d")  # Eastern
    done = set(teams.gid[teams.date.astype(str).str[:10] < today])  # finished days only
    teams, goalies, skaters = (t[t.gid.isin(done)] for t in (teams, goalies, skaters))
    ratings, _, starters = e.walk(teams, goalies, skaters, weights["adjust"], weights)
    f = os.path.join(a.cache, "nhl_schedule.parquet")
    fetch(SCHEDULE.format(season), f)
    games = ahead(ratings, pd.read_parquet(f), done, e.days_of(today), weights)
    out = dict(updated=stamp(now), through=str(teams.date.max())[:10], games=[
        dict(id=g["gid"], day=g["date"], start=g["start"], home=ESPN.get(g["home_abbr"], g["home_abbr"]),
             away=ESPN.get(g["away_abbr"], g["away_abbr"]), win=round(g["p_shots"], 4), plain=round(g["p_plain"], 4),
             goals=round(g["goals"], 3), played=int(g["games"]), playoff=bool(g["playoff"]))
        for g in (games.to_dict("records") if len(games) else [])])
    os.makedirs(os.path.join(a.site, "nhl"), exist_ok=True)
    with open(os.path.join(a.site, "nhl", "shot-model.json"), "w") as h:
        json.dump(out, h, separators=(",", ":"))
    print(f"shot model through {out['through']}: {len(out['games'])} games ahead")
    target = os.path.join(a.site, "nhl", "model-props.json")
    saved = read(target)
    if not saved or saved.get("season") != label or not len(games):
        return  # nhl.py starts the season's file
    before = len(saved["picks"])
    board = read(os.path.join(a.site, "nhl", "upcoming.json"), [])
    seen = saves_picks(saved["picks"], games, board, ratings, starters, goalie_ids(a.cache, season), weights, now)
    grade(saved["picks"], a.site, "nhl", label, now)
    with open(target, "w") as h:
        json.dump(saved, h, separators=(",", ":"))
    print(f"saves: {seen} lines, {len(saved['picks']) - before} new picks")


if __name__ == "__main__":
    sys.exit(main())

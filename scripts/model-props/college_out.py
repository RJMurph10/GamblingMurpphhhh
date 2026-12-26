"""Women's college basketball: how many minutes of regulars each team is missing, for the ★ short-handed pick.

A regular averages 15+ minutes in the games he or she played among the team's last 10. Missing = didn't play in the
team's last game, which is known before the next line opens. No injury feed and no odds requests: only
sportsdataverse's free box scores (updated daily).

Output wcbb/out.json:
  games: game id → {team id: minutes missing going into it}   (grades finished games without hindsight)
  teams: team id → {last: its newest game id, min, players: [[name, minutes]]}   (upcoming games)
"""
import argparse
import json
import os
import urllib.request
from datetime import datetime, timezone

import numpy as np
import pandas as pd

import common

URL = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_womens_college_basketball_player_boxscores/player_box_{}.parquet"
COLS = ["game_id", "game_date_time", "athlete_id", "athlete_display_name", "team_id", "minutes"]
REGULAR, WINDOW, FIRST = 15, 10, 3


def missing(minutes, i):
    """Rows of `minutes` (players × games) that are regulars going into game i but sat out game i-1, and their averages."""
    w = minutes[:, max(0, i - WINDOW):i]
    played = (w > 0).sum(1)
    avg = np.where(played > 0, w.sum(1) / np.maximum(played, 1), 0)
    return np.flatnonzero((avg >= REGULAR) & (played >= 2) & (minutes[:, i - 1] == 0)), avg


def build(d):
    d = d[d.athlete_id.notna()].copy()
    d["min"] = pd.to_numeric(d.minutes, errors="coerce").fillna(0)
    d["gid"], d["tid"] = d.game_id.astype("int64").astype(str), d.team_id.astype("int64").astype(str)
    full = d.groupby(["tid", "gid"])["min"].transform("sum") >= 150  # skip box scores without minutes
    games, teams = {}, {}
    for tid, q in d[full].groupby("tid"):
        order = q.groupby("gid").game_date_time.min().sort_values(kind="stable").index
        m = q.pivot_table(index="athlete_id", columns="gid", values="min", aggfunc="max", fill_value=0)[order]
        names = q.drop_duplicates("athlete_id", keep="last").set_index("athlete_id").athlete_display_name
        a = m.to_numpy(float)
        for i, gid in enumerate(order):
            if i >= FIRST:
                k, avg = missing(a, i)
                games.setdefault(gid, {})[tid] = round(float(avg[k].sum()), 1)
        n = len(order)
        if n >= FIRST:
            k, avg = missing(a, n)
            out = sorted(([str(names[m.index[x]]), round(float(avg[x]), 1)] for x in k), key=lambda r: -r[1])
            teams[tid] = {"last": order[-1], "min": round(float(avg[k].sum()), 1), "players": out}
    return {"games": {g: v for g, v in games.items() if len(v) == 2}, "teams": teams}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--site", required=True)
    p.add_argument("--box", help="a local parquet file (tests)")
    a = p.parse_args()
    now = datetime.now(timezone.utc)
    year, label = common.season_of(now)
    if now.month in (5, 6, 7, 8, 9, 10):
        return print("out of season")
    path = a.box or "wcbb.parquet"
    if not a.box:
        urllib.request.urlretrieve(URL.format(year), path)
    out = build(pd.read_parquet(path, columns=COLS))
    dest = os.path.join(a.site, "wcbb", "out.json")
    old = common.read(dest, {})
    if all(old.get(k) == out[k] for k in out):
        return print("no change")
    with open(dest, "w") as f:
        json.dump({"season": label, "updated": now.strftime("%Y-%m-%dT%H:%MZ"), **out}, f, separators=(",", ":"))
    print(len(out["games"]), "games,", len(out["teams"]), "teams,", sum(t["min"] >= 35 for t in out["teams"].values()), "teams missing 35+ minutes")


if __name__ == "__main__":
    main()

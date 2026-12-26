"""Live NHL model props: shots on goal unders (3+ point edge) and blocked shots unders (1+), one unit each.

Tracked, not starred yet: shots lines only go back two seasons. Reads saved DraftKings lines and
sportsdataverse's free NHL box scores; makes no odds requests.

  python nhl.py --site props-site --cache boxes
  in   <site>/nhl/upcoming.json, <site>/nhl/<season>/*.json
  out  <site>/nhl/model-props.json
"""
import argparse
import os
import pickle
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

import pandas as pd

import nhl_engine as e
from common import chance_of, grade, norm, open_games, read, save, season_of, stamp, under_chance, when, worst_price

HERE = os.path.dirname(os.path.abspath(__file__))
LIVE_FROM = "2026-12-26"
BOX = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/nhl_player_boxscores/player_box_{}.parquet"
MIN_EDGE = {"Shots on goal": 0.03, "Blocked shots": 0.01}
LOW, HIGH = -200, 180  # prices the test graded
SPREAD = 0.08
TEAM = {"LA": "LAK", "NJ": "NJD", "SJ": "SJS", "TB": "TBL", "UTAH": "UTA"}  # ESPN -> NHL


def boxes(cache, season):
    os.makedirs(cache, exist_ok=True)
    out = []
    for y in range(2022, season + 1):
        f = os.path.join(cache, f"nhl_box_{y}.parquet")
        if y == season or not os.path.exists(f):
            urllib.request.urlretrieve(BOX.format(y), f + ".tmp")
            os.replace(f + ".tmp", f)
        out.append(f)
    return out


def trained(cache, box, season):
    """Models from earlier seasons never change during a season, so they're kept between runs."""
    f = os.path.join(cache, f"nhl_models_{season}.pkl")
    if os.path.exists(f):
        walker, _ = e.history(box, rows_until=0)
        with open(f, "rb") as h:
            return walker, pickle.load(h)
    walker, rows = e.history(box, rows_until=season - 1)
    models = e.fit(rows)
    with open(f, "wb") as h:
        pickle.dump(models, h)
    return walker, models


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--cache", default="boxes")
    ap.add_argument("--now", help="pretend it is this time (tests)")
    a = ap.parse_args()
    now = when(a.now) if a.now else datetime.now(timezone.utc)
    season, label = season_of(now)
    target = os.path.join(a.site, "nhl", "model-props.json")
    saved = read(target, {}) or {}
    picks = saved.get("picks", []) if saved.get("season") == label else []
    rows = []
    for g in open_games(read(os.path.join(a.site, "nhl", "upcoming.json"), []), now):
        for name, team, market, line, over, under, *_ in g.get("props") or []:
            if market in e.TARGETS and None not in (line, over, under) and LOW <= over <= HIGH and LOW <= under <= HIGH:
                if float(chance_of(over) + chance_of(under)) > 1:
                    rows.append((g, name, TEAM.get(team, team), team, market, line, over, under))
    if rows:
        weights = read(os.path.join(HERE, "nhl_weights.json"))
        box = e.load(boxes(a.cache, season))
        box = box[box.dt < pd.Timestamp(now - timedelta(hours=5)).tz_localize(None).normalize()]  # finished days
        walker, models = trained(a.cache, box, season)
        last = box[box.season == season].drop_duplicates("player_id", keep="last")
        who = {}
        for p, n, t in zip(last.player_id, last.player_name, last.team_abbrev):
            k = (e.key(n), t)
            who[k] = None if k in who else p  # two players the initial can't tell apart: skip both
        feats = []
        for g in {r[0]["id"]: r[0] for r in rows}.values():
            ab = {s: TEAM.get(g[s]["abbr"], g[s]["abbr"]) for s in ("away", "home")}
            day = pd.Timestamp(when(g["date"]) - timedelta(hours=5)).tz_localize(None).normalize()
            for side, other in (("away", "home"), ("home", "away")):
                ids = sorted({who[k] for r in rows if r[0]["id"] == g["id"] and r[2] == ab[side]
                              for k in [(e.key(r[1]), r[2])] if who.get(k)})
                feats += [(str(g["id"]), *r) for r in walker.rows(day, ids, ab[side], ab[other], season, side == "home")]
        by = {}
        if feats:
            d = e.predict(models, pd.DataFrame(feats, columns=["gid"] + e.NAMES))
            by = {(r["gid"], r["pid"]): r for r in d.to_dict("records")}
        have = {(p["id"], norm(p["player"]), p["market"]) for p in picks}
        for g, name, team, shown, market, line, over, under in rows:
            r = by.get((str(g["id"]), who.get((e.key(name), team))))
            if r is None or (str(g["id"]), norm(name), market) in have:
                continue
            mu = float(r[f"proj_{market}"])
            f = float(under_chance(mu, line, over, under, SPREAD, weights[market]))
            edge = f - float(chance_of(under))
            if edge > MIN_EDGE[market]:
                picks.append(dict(id=str(g["id"]), date=g["date"], game=g["name"], player=name, team=shown, market=market,
                                  side="under", line=line, price=under, proj=round(mu, 1), chance=round(f, 3),
                                  edge=round(edge, 3), stars=0, worst=worst_price(f, MIN_EDGE[market], LOW), at=stamp(now)))
    grade(picks, a.site, "nhl", label, now)
    save(target, picks, label, LIVE_FROM, now, len(rows))


if __name__ == "__main__":
    sys.exit(main())

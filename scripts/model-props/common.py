"""Shared by the live model props jobs (nba.py, nhl.py): odds math, blending, grading and saving picks.

A pick is saved at the DraftKings line and price the first time it qualifies and never changes. One unit each.
"""
import glob
import json
import os
import re
import unicodedata
from datetime import datetime, timedelta, timezone

import numpy as np
from scipy.stats import nbinom

LAST_CALL = timedelta(hours=1)  # no new picks in the last hour before a game
VOID_DAYS = 3
NO_SHOW_DAYS = 0.5  # once the game has results


def norm(name):
    s = unicodedata.normalize("NFD", str(name).lower())
    return re.sub(r"\b(jr|sr|ii|iii|iv|v)\b", "", re.sub(r"[^a-z ]", "", s)).replace(" ", "")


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
    def logit(p):
        return np.log(p / (1 - p))

    po, pu = chance_of(over), chance_of(under)
    z = w["weights"][0] + w["weights"][1] * logit(pu / (pu + po)) + w["weights"][2] * logit(
        model_under(mu, line, w["spread"], cv))
    return 1 / (1 + np.exp(-z))


def worst_price(f, min_edge, low):
    """The worst price that still leaves the smallest edge we bet."""
    return max(low, american(f - min_edge)) if f - min_edge > 0.5 else american(f - min_edge)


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


def grade(picks, site, league, label, now):
    results, done, dnp = {}, set(), set()
    if any(not p.get("result") for p in picks):
        for f in glob.glob(os.path.join(site, league, label, "*.json")):
            for g in read(f, []):
                for r in g.get("props") or []:
                    if len(r) > 6 and r[6] is not None:
                        results[(str(g["id"]), norm(r[0]), r[2])] = r[6]
                        done.add(str(g["id"]))
                    elif len(r) > 7 and r[7] == 1:
                        dnp.add((str(g["id"]), norm(r[0])))
    for p in picks:
        if p.get("result"):
            continue
        a = results.get((p["id"], norm(p["player"]), p["market"]))
        if a is not None:
            p["actual"] = a
            p["result"] = "push" if a == p["line"] else "win" if a < p["line"] else "loss"
        # he didn't play: said so in the box score, or the game's results are in and he has none
        elif (p["id"], norm(p["player"])) in dnp or now - when(p["date"]) > timedelta(
                days=NO_SHOW_DAYS if p["id"] in done else VOID_DAYS):
            p["result"] = "void"
    return picks


def open_games(upcoming, now):
    return [g for g in upcoming or [] if when(g["date"]) - now > LAST_CALL]


def save(target, picks, label, live_from, now, lines_read, **extra):
    picks.sort(key=lambda p: (p["date"], -p["stars"], -p["edge"]))
    with open(target, "w") as f:
        json.dump(dict(updated=stamp(now), season=label, liveFrom=live_from, picks=picks, **extra), f, separators=(",", ":"))
    done = [p for p in picks if p.get("result") in ("win", "loss")]
    units = sum(payout(p["price"]) if p["result"] == "win" else -1 for p in done)
    won = sum(p["result"] == "win" for p in done)
    print(f"{len(picks)} picks saved, {lines_read} lines read, graded {won}-{len(done) - won}, {units:+.1f}u")


def stamp(t):
    return t.isoformat(timespec="seconds").replace("+00:00", "Z")

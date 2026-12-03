"""
Pregame outcome tables for the NBA Markets tab: for every spread and total a game can have, how likely
each final margin and each final total is (claude/nba-pregame-model.md).

    python3 -I scripts/nba/pregame_outcomes.py <dir with nba-lines-<season>.json> src/data/nba/pregame-outcomes.json

Input: the saved closing lines and final scores (props-history nba-lines/, regular season + playoffs;
All-Star games and impossible lines dropped).

Method: each past game is weighted by how close its closing line was to this line (normal kernel:
3 points for spreads, 4 for totals), its result moved by the whole-point difference between the two
lines, then smoothed (1.5 points; totals 3). No key-number factors (unlike the NFL they didn't help) and no ties
(overtime always decides). Tested 2023-24 to 2026-27, each season predicted only from earlier ones:
the chance of clearing any alternate line within ±21 points is calibrated within about a point.
Refresh once a season: add the finished season's file and rerun.
"""
import glob
import json
import math
import os
import sys
from collections import defaultdict

BANDWIDTH = {"margin": 3.0, "total": 4.0}
SMOOTH = {"margin": 1.5, "total": 3.0}  # totals have no key numbers to keep
SPREADS = [x / 2 for x in range(-40, 41)]  # home favored by -20 .. +20
TOTALS = [x / 2 for x in range(380, 541)]  # 190 .. 270
MIN_WEIGHT = 250  # kernel-weighted games a line needs for its own row (fewer: bumpy)
MIN_P = 1e-4


def load(folder):
    rows, seasons = [], []
    for path in sorted(glob.glob(os.path.join(folder, "nba-lines-*.json"))):
        season = os.path.basename(path)[len("nba-lines-") : -len(".json")]
        for g in json.load(open(path)):
            c = g.get("close")
            if g.get("hs") is None or not c or c[0] is None or c[1] is None:
                continue
            if "All-Star" in (g.get("note") or "") or not 150 <= c[1] <= 300:
                continue
            # the file's spread is the home team's line (-6.5 = home favored by 6.5)
            rows.append((-c[0], g["hs"] - g["as"], c[1], g["hs"] + g["as"]))
            if season not in seasons:
                seasons.append(season)
    return rows, seasons


def smooth(d, bw):
    out = defaultdict(float)
    reach = int(4 * bw) + 1
    for k, v in d.items():
        for j in range(-reach, reach + 1):
            out[k + j] += v * math.exp(-0.5 * (j / bw) ** 2)
    s = sum(out.values())
    return {k: v / s for k, v in out.items()}


def weight(rows, line, line_of, bw):
    return sum(math.exp(-0.5 * ((line_of(r) - line) / bw) ** 2) for r in rows)


def table(rows, lines, kind, line_of, outcome_of):
    bw = BANDWIDTH[kind]
    keep, out = [], []
    for line in lines:
        if weight(rows, line, line_of, bw) < MIN_WEIGHT:
            continue
        d = defaultdict(float)
        tw = 0.0
        for r in rows:
            w = math.exp(-0.5 * ((line_of(r) - line) / bw) ** 2)
            if w < 1e-3:
                continue
            d[outcome_of(r) + math.floor(line - line_of(r) + 0.5)] += w
            tw += w
        shape = smooth({k: v / tw for k, v in d.items()}, SMOOTH[kind])
        if kind == "margin":
            shape[0] = 0.0  # no ties
        s = sum(shape.values())
        probs = {k: v / s for k, v in shape.items() if v / s >= MIN_P}
        s = sum(probs.values())
        lo, hi = min(probs), max(probs)
        keep.append(line)
        out.append([lo] + [round(probs.get(k, 0) / s, 5) for k in range(lo, hi + 1)])
    return keep, out


def main():
    rows, seasons = load(sys.argv[1])
    ms, mr = table(rows, SPREADS, "margin", lambda r: r[0], lambda r: r[1])
    ts, tr = table(rows, TOTALS, "total", lambda r: r[2], lambda r: r[3])
    result = {
        "source": "saved NBA closing lines and final scores (props-history nba-lines)",
        "seasons": [seasons[0], seasons[-1]],
        "games": len(rows),
        "margin": {"lines": ms, "rows": mr},
        "total": {"lines": ts, "rows": tr},
    }
    with open(sys.argv[2], "w") as f:
        json.dump(result, f, separators=(",", ":"))
    print(f"{len(rows)} games, spreads {ms[0]}..{ms[-1]}, totals {ts[0]}..{ts[-1]} -> {sys.argv[2]}")


if __name__ == "__main__":
    main()

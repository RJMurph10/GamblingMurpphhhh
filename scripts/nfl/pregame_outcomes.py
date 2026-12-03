"""
Pregame outcome tables for the NFL Markets tab: for every spread and total a game can have, how
likely each final margin and each final total is. Built from nflverse's games file (free, public).

    python3 -I scripts/nfl/pregame_outcomes.py <nflverse games.csv> src/data/nfl/pregame-outcomes.json

Method (claude/nfl-pregame-model.md):
1. Shape: each past game (16 seasons) is weighted by how close its closing line was to this line
   (normal kernel, 3 points wide) and its result moved by the whole-point difference between the
   two lines, then smoothed (1.5 points) so it is centered on this line.
2. Key numbers: multiplied by how much more (or less) often each exact result happens than its
   smoothed neighbors over all games (margins of 3, 7, 10, 6, 14; totals 41, 44, 37, 51), and
   renormalized.
Tested on 2010-2026, every season predicted only from the seasons before it:
- pushes at a 3-point spread: 9.3% predicted, 9.0% actual; at 7: 6.3% vs 7.2% (the shift alone
  gave 5.1% and 4.4%);
- the chance of each exact final margin / total is calibrated within about half a point;
- covers and overs at the posted line come out near 50%, as they should: nothing tested beat the
  market there (log loss 0.694, a coin flip).
Refresh once a season: change LAST_SEASON and rerun.
"""
import csv
import json
import math
import sys
from collections import defaultdict

LAST_SEASON = 2025
SEASONS = 16
BANDWIDTH = 3.0
SMOOTH = 1.5
KEY_SMOOTH = 2.5
KEY_MIN_GAMES = 20
KEY_CAP = 2.5
# a line needs this much nearby history (kernel-weighted games) to get its own row; beyond the rows,
# the site moves the nearest row by the difference
MIN_WEIGHT = 100
SPREADS = [x / 2 for x in range(-48, 49)]  # home favored by -24 .. +24
TOTALS = [x / 2 for x in range(60, 141)]  # 30 .. 70
MIN_P = 1e-4


def load(path):
    rows = []
    for r in csv.DictReader(open(path, newline="")):
        season = int(r["season"])
        if not (LAST_SEASON - SEASONS < season <= LAST_SEASON):
            continue
        if not r["home_score"] or not r["spread_line"] or not r["total_line"]:
            continue
        hs, as_ = int(r["home_score"]), int(r["away_score"])
        rows.append((float(r["spread_line"]), hs - as_, float(r["total_line"]), hs + as_))
    return rows


def smooth(d, bw):
    out = defaultdict(float)
    reach = int(4 * bw) + 1
    for k, v in d.items():
        for j in range(-reach, reach + 1):
            out[k + j] += v * math.exp(-0.5 * (j / bw) ** 2)
    s = sum(out.values())
    return {k: v / s for k, v in out.items()}


def key_factors(rows, outcome_of):
    """How much more often each exact result happens than its smoothed neighbors (all games)."""
    counts = defaultdict(float)
    for row in rows:
        counts[outcome_of(row)] += 1
    n = sum(counts.values())
    freq = {k: v / n for k, v in counts.items()}
    smoothed = smooth(freq, KEY_SMOOTH)
    # only where enough games land nearby to measure it (about 20+), and capped: rare results
    # (a 70-point total, a 40-point margin) keep the smooth shape
    return {
        k: min(KEY_CAP, max(1 / KEY_CAP, freq.get(k, 0) / smoothed[k]))
        for k in smoothed
        if smoothed[k] * n >= KEY_MIN_GAMES
    }


def supported(rows, lines, line_of):
    keep = []
    for line in lines:
        tw = sum(math.exp(-0.5 * ((line_of(r) - line) / BANDWIDTH) ** 2) for r in rows)
        if tw >= MIN_WEIGHT:
            keep.append(line)
    return keep


def table(rows, lines, line_of, outcome_of):
    keys = key_factors(rows, outcome_of)
    out = []
    for line in lines:
        d = defaultdict(float)
        tw = 0.0
        for row in rows:
            w = math.exp(-0.5 * ((line_of(row) - line) / BANDWIDTH) ** 2)
            if w < 1e-3:
                continue
            d[outcome_of(row) + math.floor(line - line_of(row) + 0.5)] += w
            tw += w
        shape = smooth({k: v / tw for k, v in d.items()}, SMOOTH)
        keyed = {k: v * keys.get(k, 1.0) for k, v in shape.items()}
        s = sum(keyed.values())
        probs = {k: v / s for k, v in keyed.items() if v / s >= MIN_P}
        s = sum(probs.values())
        lo, hi = min(probs), max(probs)
        out.append([lo] + [round(probs.get(k, 0) / s, 5) for k in range(lo, hi + 1)])
    return out


def main():
    rows = load(sys.argv[1])
    spreads = supported(rows, SPREADS, lambda r: r[0])
    totals = supported(rows, TOTALS, lambda r: r[2])
    result = {
        "source": "nflverse games.csv, closing lines and final scores",
        "seasons": [LAST_SEASON - SEASONS + 1, LAST_SEASON],
        "games": len(rows),
        "bandwidth": BANDWIDTH,
        "smooth": SMOOTH,
        "margin": {
            "lines": spreads,
            # per spread (points the home team is favored by): [lowest home margin, p, p, ...]
            "rows": table(rows, spreads, lambda r: r[0], lambda r: r[1]),
        },
        "total": {
            "lines": totals,
            "rows": table(rows, totals, lambda r: r[2], lambda r: r[3]),
        },
    }
    with open(sys.argv[2], "w") as f:
        json.dump(result, f, separators=(",", ":"))
    print(
        f"{len(rows)} games, spreads {spreads[0]}..{spreads[-1]}, totals {totals[0]}..{totals[-1]}"
        f" -> {sys.argv[2]}"
    )


if __name__ == "__main__":
    main()

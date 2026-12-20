"""
Pregame outcome tables for the Markets tab, one league at a time: for every spread and total a game
can have, how likely each final margin and each final total is (claude/pregame-models.md).
The NFL and NBA have their own builders (scripts/nfl/pregame_outcomes.py, scripts/nba/pregame_outcomes.py);
this one covers the rest with per-league settings.

    python3 -I scripts/pregame/outcomes.py cbb  <cbb-history dir>              src/data/cbb/pregame-outcomes.json
    python3 -I scripts/pregame/outcomes.py wcbb <wcbb-history dir>             src/data/wcbb/pregame-outcomes.json
    python3 -I scripts/pregame/outcomes.py cfb  research/football/data/football.csv src/data/cfb/pregame-outcomes.json
    python3 -I scripts/pregame/outcomes.py nhl  <nhl-games.json>               src/data/nhl/pregame-outcomes.json
    python3 -I scripts/pregame/outcomes.py clax <dir of props-site clax ncaa-*.json and lines-*.json> src/data/clax/pregame-outcomes.json

Method (the same as the NBA's, with the NFL's key numbers where they help): each past game is weighted
by how close its closing line was (normal kernel), its result moved by the whole-point difference
between the lines, smoothed, optionally multiplied by key-number factors, and no ties where overtime
always decides. Each league was tested season by season on earlier seasons only (alternate lines
calibrated within about a point; see the doc for numbers). Refresh once a season.
"""
import csv
import glob
import gzip
import json
import math
import os
import sys
from collections import defaultdict

LEAGUES = {
    # bw = kernel width by line (points), smooth = smoothing of the result, keyed = key-number factors
    "cbb": dict(bw=(3.0, 4.0), smooth=(1.5, 3.0), keyed=False, spreads=(-40, 40), totals=(110, 180)),
    "wcbb": dict(bw=(3.0, 4.0), smooth=(1.5, 3.0), keyed=False, spreads=(-45, 45), totals=(100, 175)),
    "cfb": dict(bw=(3.0, 3.0), smooth=(1.5, 1.5), keyed=True, spreads=(-45, 45), totals=(35, 85)),
    # hockey: puck lines are almost all ±1.5 (the strength is in the prices), so the NHL margin table is
    # keyed by the home team's no-vig win chance in percent (lines 20..80), not by the spread, and
    # results are not shifted; the site tilts each row to the game's exact win chance
    "nhl": dict(bw=(3.0, 0.25), smooth=(0.0, 0.6), keyed=False, spreads=(20, 80), totals=(4.5, 7.5),
                step=1.0, shift_margin=False, min_weight=60),
    # men's college lacrosse: DraftKings lines from the owner's sheets (2023 on), goals scored in a
    # sudden-victory game (no ties); a smaller sample, so narrower lines and a lower minimum weight
    "clax": dict(bw=(1.5, 2.0), smooth=(1.0, 1.5), keyed=False, spreads=(-15, 15), totals=(14, 32),
                 min_weight=80),
}
MIN_WEIGHT = 250
MIN_P = 1e-4
KEY_SMOOTH, KEY_MIN_GAMES, KEY_CAP = 2.5, 20, 2.5


def hoops_rows(folder):
    rows = []
    for path in sorted(glob.glob(os.path.join(folder, "*.jsonl.gz"))):
        for line in gzip.open(path):
            g = json.loads(line)
            c = g.get("close")
            if not c or c[0] is None or c[1] is None or g["h"][1] is None or g["a"][1] is None:
                continue
            if not 80 <= c[1] <= 200 or abs(c[0]) > 45:
                continue
            # the file's spread is the home team's line (-6.5 = home favored by 6.5)
            rows.append((-c[0], g["h"][1] - g["a"][1], c[1], g["h"][1] + g["a"][1]))
    return rows


def clax_rows(folder):
    """The NCAA's results joined to the saved DraftKings lines by NCAA game id (props-site clax/)."""
    rows = []
    for lp in sorted(glob.glob(os.path.join(folder, "lines-*.json"))):
        year = lp.split("-")[-1].split(".")[0]
        gp = os.path.join(folder, f"ncaa-{year}.json")
        if not os.path.exists(gp):
            continue
        lines = json.load(open(lp))["games"]
        for g in json.load(open(gp))["games"]:
            l = lines.get(g[0])
            if not l or l[0] is None or l[1] is None or g[2] != "final" or g[4] is None or g[7] is None:
                continue
            rows.append((-l[0], g[4] - g[7], l[1], g[4] + g[7]))
    return rows


def nhl_rows(path):
    """ESPN's closing lines and results (the league-predictors probe), two-way moneylines only (2024-25 on:
    2023-24's Bet365 prices are three-way)."""

    def implied(ml):
        return -ml / (-ml + 100) if ml < 0 else 100 / (ml + 100)

    rows = []
    for g in json.load(open(path)):
        if g.get("mlh") is None or g.get("mla") is None or not g.get("total") or g["season"] < 2025:
            continue
        h, a = implied(g["mlh"]), implied(g["mla"])
        rows.append((100 * h / (h + a), g["hs"] - g["as"], g["total"], g["hs"] + g["as"]))
    return rows


def cfb_rows(path):
    rows = []
    for r in csv.DictReader(open(path, newline="")):
        if r["league"] != "cfb" or not r["spread_close"] or not r["total_close"] or not r["home_pts"]:
            continue
        hs, as_ = int(float(r["home_pts"])), int(float(r["away_pts"]))
        rows.append((-float(r["spread_close"]), hs - as_, float(r["total_close"]), hs + as_))
    return rows


def smooth(d, bw):
    if bw <= 0:
        return dict(d)
    out = defaultdict(float)
    reach = int(4 * bw) + 1
    for k, v in d.items():
        for j in range(-reach, reach + 1):
            out[k + j] += v * math.exp(-0.5 * (j / bw) ** 2)
    s = sum(out.values())
    return {k: v / s for k, v in out.items()}


def key_factors(rows, outcome_of):
    counts = defaultdict(float)
    for r in rows:
        counts[outcome_of(r)] += 1
    n = sum(counts.values())
    freq = {k: v / n for k, v in counts.items()}
    sm = smooth(freq, KEY_SMOOTH)
    return {
        k: min(KEY_CAP, max(1 / KEY_CAP, freq.get(k, 0) / sm[k]))
        for k in sm
        if sm[k] * n >= KEY_MIN_GAMES
    }


def table(rows, lines, line_of, outcome_of, bw, sm, keys, no_ties, shift=True, min_weight=MIN_WEIGHT):
    keep, out = [], []
    for line in lines:
        tw = sum(math.exp(-0.5 * ((line_of(r) - line) / bw) ** 2) for r in rows)
        if tw < min_weight:
            continue
        d = defaultdict(float)
        for r in rows:
            w = math.exp(-0.5 * ((line_of(r) - line) / bw) ** 2)
            if w < 1e-3:
                continue
            d[outcome_of(r) + (math.floor(line - line_of(r) + 0.5) if shift else 0)] += w
        total = sum(d.values())
        shape = smooth({k: v / total for k, v in d.items()}, sm)
        if keys:
            shape = {k: v * keys.get(k, 1.0) for k, v in shape.items()}
        if no_ties:
            shape[0] = 0.0
        s = sum(shape.values())
        probs = {k: v / s for k, v in shape.items() if v / s >= MIN_P}
        s = sum(probs.values())
        lo, hi = min(probs), max(probs)
        keep.append(line)
        out.append([lo] + [round(probs.get(k, 0) / s, 5) for k in range(lo, hi + 1)])
    return keep, out


def steps(lo, hi, step=0.5):
    n = int(round((hi - lo) / step))
    return [lo + i * step for i in range(n + 1)]


def main():
    league, src, dst = sys.argv[1], sys.argv[2], sys.argv[3]
    cfg = LEAGUES[league]
    rows = (
        cfb_rows(src)
        if league == "cfb"
        else nhl_rows(src)
        if league == "nhl"
        else clax_rows(src)
        if league == "clax"
        else hoops_rows(src)
    )
    km = key_factors(rows, lambda r: r[1]) if cfg["keyed"] else None
    kt = key_factors(rows, lambda r: r[3]) if cfg["keyed"] else None
    mw = cfg.get("min_weight", MIN_WEIGHT)
    ms, mr = table(rows, steps(*cfg["spreads"], cfg.get("step", 0.5)), lambda r: r[0], lambda r: r[1],
                   cfg["bw"][0], cfg["smooth"][0], km, True, cfg.get("shift_margin", True), mw)
    ts, tr = table(rows, steps(*cfg["totals"]), lambda r: r[2], lambda r: r[3],
                   cfg["bw"][1], cfg["smooth"][1], kt, False, True, mw)
    result = {
        "league": league,
        # NHL: margin rows are keyed by the home team's no-vig win chance (percent), not the spread
        "marginKey": "winPct" if league == "nhl" else "spread",
        "seasons": [],
        "games": len(rows),
        "margin": {"lines": ms, "rows": mr},
        "total": {"lines": ts, "rows": tr},
    }
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w") as f:
        json.dump(result, f, separators=(",", ":"))
    print(f"{league}: {len(rows)} games, spreads {ms[0]}..{ms[-1]}, totals {ts[0]}..{ts[-1]} -> {dst}")


if __name__ == "__main__":
    main()

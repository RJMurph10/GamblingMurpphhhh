"""Replaces quarter-point lines in the past college football seasons with a line a sportsbook really had.

The saved closing line is the median across sportsbooks, and with an even number of them that is the midpoint of
the middle two: 7.5 and 8 became 7.75. Each of those becomes DraftKings' line when it's within a point, else the
line most sportsbooks had nearest the median (a half point first when it's even). Run after add-past-games.py:

  python3 scripts/cfb/real-lines.py cfb_line_odds.csv.gz src/data/cfb/seasons
"""
import glob, json, sys
from collections import Counter
import pandas as pd

quarter = lambda v: v is not None and (v * 2) % 1 != 0
odds = pd.read_csv(sys.argv[1], low_memory=False, usecols=["game_id", "market_type", "abbr", "lines", "book"])
odds = odds[odds.game_id.notna() & odds.lines.notna() & odds.market_type.isin(["spread", "total"])]
odds["id"] = odds.game_id.astype("int64").astype(str)
seasons = {f: json.load(open(f)) for f in sorted(glob.glob(f"{sys.argv[2]}/*.json"))}
ids = {r[0] for rows in seasons.values() for r in rows if quarter(r[8]) or quarter(r[9])}
odds = odds[odds.id.isin(ids) & (odds.lines * 2 % 1 == 0)]
books = {k: list(zip(g.book, g.lines)) for k, g in odds.groupby(["id", "market_type"])}


def real(game, market, mid):
    # a spread is saved once per team, so its two sides are the same number with opposite signs
    sign = -1 if market == "spread" and mid < 0 else 1
    near = [(b, l) for b, l in books.get((game, market), []) if abs(l - mid) <= 1]
    if market == "spread" and abs(mid) < 1:
        near = []  # can't tell the two sides apart this close to a pick'em
    dk = [l for b, l in near if "draftkings" in str(b).lower()]
    if dk:
        return min(dk, key=lambda l: abs(l - mid))
    if near:
        n = Counter(l for _, l in near)
        gap = min(abs(l - mid) for l in n)
        return max((l for l in n if abs(l - mid) == gap), key=lambda l: (n[l], l % 1 != 0))
    # no sportsbook line on file: the nearest half point
    return sign * (int(abs(mid) * 2) / 2 if (abs(mid) * 2) // 1 % 2 else (int(abs(mid) * 2) + 1) / 2)


how = Counter()
for f, rows in seasons.items():
    for r in rows:
        for i, market in ((8, "spread"), (9, "total")):
            if quarter(r[i]):
                new = real(r[0], market, r[i])
                had = any(l == new for _, l in books.get((r[0], market), []))
                how["real line" if had else "nearest half point"] += 1
                r[i] = int(new) if new == int(new) else new
    json.dump(rows, open(f, "w"), separators=(",", ":"))
print(dict(how))

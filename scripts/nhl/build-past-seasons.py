"""
Past NHL seasons for the team pages' season picker: every game's final score and closing lines,
src/data/nhl/seasons/<season>.json.

    python3 scripts/nhl/build-past-seasons.py <folder of downloads> <lines-history/main/nhl>

- Games and overtime: the NHL's schedules and shots by period saved by sportsdataverse
  (fastRhockey-nhl-data): nhl_schedules_<year>.parquet, nhl_sbp_<year>.parquet.
- Lines 2011-12 to 2021-22: the SportsBookReview archive (sbr_nhl.json,
  flancast90/sportsbookreview-scraper). It has no over/under prices for both sides.
- Lines 2022-23 on: ESPN's saved closing lines. Several books there have regulation-only moneylines (both
  sides add up to under 100%), so a game uses the first book whose prices make sense.
"""
import collections
import gzip
import json
import os
import re
import sys

import pandas as pd

RAW, LINES = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "data", "nhl", "seasons")
# the site's abbreviations
ABBR = {"TBL": "TB", "NJD": "NJ", "LAK": "LA", "SJS": "SJ", "UTA": "UTAH", "PHX": "ARI", "WAS": "WSH"}
abbr = lambda a: ABBR.get(a, a)
NICK = {"Ducks": "ANA", "Coyotes": "ARI", "Arizonas": "ARI", "Bruins": "BOS", "Sabres": "BUF", "Flames": "CGY",
        "Hurricanes": "CAR", "Blackhawks": "CHI", "Avalanche": "COL", "Blue Jackets": "CBJ", "BlueJackets": "CBJ",
        "Stars": "DAL", "Red Wings": "DET", "RedWings": "DET", "Oilers": "EDM", "Panthers": "FLA", "Kings": "LA",
        "Wild": "MIN", "Canadiens": "MTL", "Predators": "NSH", "Devils": "NJ", "Islanders": "NYI",
        "Rangers": "NYR", "Senators": "OTT", "Flyers": "PHI", "Penguins": "PIT", "Sharks": "SJ", "Kraken": "SEA",
        "Blues": "STL", "St.Louis": "STL", "Phoenix": "ARI", "SeattleKraken": "SEA", "WinnipegJets": "WPG", "Tampa": "TB", "Tampa Bay": "TB", "NY Islanders": "NYI", "Lightning": "TB", "Maple Leafs": "TOR", "MapleLeafs": "TOR", "Canucks": "VAN",
        "Golden Knights": "VGK", "GoldenKnights": "VGK", "Capitals": "WSH", "Jets": "WPG"}
BOOKS = ["100", "58", "52", "47", "45", "41", "57"]


def num(x):
    if x is None or pd.isna(x):
        return None
    x = float(x)
    return int(x) if x == int(x) else x


def chance(a):
    return 100 / (a + 100) if a > 0 else -a / (100 - a)


def fair(a, b):
    """Both sides of a real two-way price."""
    return bool(a and b) and abs(a) >= 100 and abs(b) >= 100 and 1.0 <= chance(a) + chance(b) <= 1.13


NONE = [None] * 8
FINAL = {}


def line(spread, total, mh, ma, ph, pa, over, under):
    """[puck line, total, ML home, ML away, puck line home, away, over, under]; only whole, sane pairs."""
    mh, ma = (mh, ma) if fair(mh, ma) else (None, None)
    ph, pa = (ph, pa) if fair(ph, pa) else (None, None)
    over, under = (over, under) if fair(over, under) else (None, None)
    spread = spread if spread is not None and abs(spread) == 1.5 else None
    if spread is None:
        ph = pa = None
    total = total if total and 4 <= total <= 9 else None
    return [num(v) for v in (spread, total, mh, ma, ph, pa, over, under)]


def sbr():
    out, unknown = {}, collections.Counter()
    for r in json.load(open(os.path.join(RAW, "sbr_nhl.json"))):
        h, a = NICK.get(str(r["home_team"]).strip()), NICK.get(str(r["away_team"]).strip())
        if not h or not a:
            unknown.update(t for t in (r["home_team"], r["away_team"]) if str(t).strip() not in NICK)
            continue
        n = lambda k: float(r[k]) if isinstance(r[k], (int, float)) or re.fullmatch(r"-?[\d.]+", str(r[k])) else None
        # the archive's year is wrong for 2020-21: October on is the season's first year, the rest its second
        md = str(int(r["date"]))[4:]
        day = f"{r['season'] + (0 if md >= '1000' else 1)}{md}"
        FINAL[(day, h, a)] = (str(r["away_final"]), str(r["home_final"]))
        out[(day, h, a)] = line(
            n("home_close_spread"), n("close_over_under"), n("home_close_ml"), n("away_close_ml"),
            n("home_close_spread_odds"), n("away_close_spread_odds"), None, None)
    if unknown:
        print("unknown teams", unknown.most_common(10))
    return out


def espn(year):
    """{(day, home, away): (ESPN id, line)}; the day is the Eastern date."""
    path = os.path.join(LINES, f"{year}.jsonl.gz")
    out = {}
    if not os.path.exists(path):
        return out
    for text in gzip.open(path, "rt"):
        g = json.loads(text)
        if g["type"] not in (2, 3) or g["status"] != "STATUS_FINAL":
            continue
        side = {t["homeAway"]: abbr(t["abbr"]) for t in g["teams"]}
        day = pd.Timestamp(g["date"]).tz_convert("America/New_York").strftime("%Y%m%d")
        best = NONE
        for book in sorted((b for b in g.get("books") or [] if b["id"] in BOOKS), key=lambda b: BOOKS.index(b["id"])):
            h, a = book.get("homeTeamOdds") or {}, book.get("awayTeamOdds") or {}
            got = line(book.get("spread"), book.get("overUnder"), h.get("moneyLine"), a.get("moneyLine"),
                       h.get("spreadOdds"), a.get("spreadOdds"), book.get("overOdds"), book.get("underOdds"))
            if got[2] is None:  # a three-way moneyline: nothing from this book
                continue
            if sum(v is not None for v in got) > sum(v is not None for v in best):
                best = got
            if None not in best:
                break
        out[(day, side["home"], side["away"])] = (g["id"], best)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    archive = sbr()
    for year in range(2012, 2027):
        s = pd.read_parquet(os.path.join(RAW, f"nhl_schedules_{year}.parquet"))
        s = s[s.game_type.isin(["R", "P"])].drop_duplicates("game_id").sort_values("game_time")
        p = pd.read_parquet(os.path.join(RAW, f"nhl_sbp_{year}.parquet"))
        last = p.groupby("game_id")[PERIOD(p)].max()
        feed = espn(year)
        rows, lined, found = [], 0, 0
        for g in s.itertuples():
            h, a = abbr(g.home_team_abbr), abbr(g.away_team_abbr)
            day = str(g.game_date).replace("-", "")
            near = [day] + [(pd.Timestamp(day) + pd.Timedelta(days=d)).strftime("%Y%m%d") for d in (-1, 1)]
            gid, got = None, None
            for d in near:
                if (d, h, a) in feed:
                    gid, got = feed[(d, h, a)]
                    break
                if (d, h, a) in archive:
                    got = archive[(d, h, a)]
                    break
            if got is None and (day, a, h) in archive:  # listed the other way round (neutral ice)
                x = archive[(day, a, h)]
                got = [-x[0] if x[0] else None, x[1], x[3], x[2], x[5], x[4], x[7], x[6]]
            lined += bool(got) and got[2] is not None
            found += gid is not None
            # no ESPN id: the day and teams, which the game page looks up
            rows.append([gid or f"nhl-{day}-{a}-{h}", g.game_time, a, h, int(g.away_score), int(g.home_score),
                         1 if last.get(g.game_id, 3) > 3 else 0, 3 if g.game_type == "P" else 2, g.venue or "",
                         *(got or NONE)])
        wrong = [r[0] for r in rows if (k := (r[0][4:12], r[3], r[2])) in FINAL and FINAL[k] != (str(r[4]), str(r[5]))]
        if wrong:
            print("  the archive has another score:", len(wrong), wrong[:5])
        name = f"{year - 1}-{str(year)[2:]}"
        with open(os.path.join(OUT, f"{name}.json"), "w") as f:
            f.write("[\n" + ",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in rows) + "\n]\n")
        ot = sum(r[6] for r in rows if r[7] == 2)
        full = [sum(r[i] is not None for r in rows) for i in range(9, 17)]
        print(name, len(rows), "games", lined, "with moneylines", found, "ESPN ids", f"{ot} OT", full)


def PERIOD(p):
    return next(c for c in p.columns if c in ("period", "period_number", "period_descriptor_number"))


if __name__ == "__main__":
    main()

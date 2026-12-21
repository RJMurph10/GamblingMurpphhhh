#!/usr/bin/env python3
"""
College lacrosse lines from Dan Arestia's season sheets (DraftKings lines, one tab per team; the owner's
sheets, saved to props-site clax/sheets/<year>.xlsx by .github/workflows/clax-sheets.yml) matched to the
NCAA's games (props-site clax/ncaa-<year>.json) and written as the site's lines file:

  clax/lines-<year>.json  { updated, book, source, games: { ncaaGameId: [homeSpread, total, mlHome, mlAway] },
                            prices: { id: [homeSpreadPrice, awaySpreadPrice, overPrice, underPrice] },
                            places: { id: "City, ST" (a game away from the home school's town, from the tab's note) },
                            notes: [...] }

Each team's tab gives the game from that team's side ("-13.5 (-115)" is its spread and price, its
moneyline), so the home team's tab gives the home moneyline and the road team's the road one; the spread
and total are checked to agree between the two tabs (a disagreement is noted and the home tab's kept).
Sheets win over other sources (the owner's rule). The sheet's dates carry stray years (a 2026 game dated
2025) and some scores were turned into dates by the spreadsheet (12-6 → Dec 6), so a game is matched by
month and day in the season (a day either side) and the two schools, and scores are only read back to
check the match.

  python3 scripts/clax/import_sheets.py <sheets dir> <ncaa dir> <out dir> 2023 2024 2025 2026
"""
import json
import re
import sys
from datetime import date, datetime, timezone

import openpyxl

ALIASES = {
    "albany": "albany-ny",
    "ualbany": "albany-ny",
    "byrant": "bryant",
    "loyola": "loyola-maryland",
    "queens": "queens-nc",
    "stjohns": "st-johns-ny",
    "umass": "massachusetts",
    "highpoints": "high-point",
    "liu": "long-island",
    "bostonu": "boston-u",
    "stjosephs": "saint-josephs",
    "mountstmarys": "mt-st-marys",
    "mtstmarys": "mt-st-marys",
}


def norm(s):
    s = str(s).lower().replace("saint", "st").replace("state", "st").replace("mount", "mt")
    return re.sub(r"[^a-z]", "", s)


def num(text):
    """'-13.5 (-115)' → (-13.5, -115); '+100' → (100, None); 'Not Available' → (None, None)."""
    if text is None:
        return None, None
    if isinstance(text, (int, float)):
        return float(text), None
    m = re.match(r"\s*([+-]?\d+(?:\.\d+)?)\s*(?:\(\s*([+-]?\d+)\s*\)?)?", str(text))
    if not m:
        return None, None
    return float(m.group(1)), (int(m.group(2)) if m.group(2) else None)


def score(v):
    """The tab team's score first: '23-8', or a date the spreadsheet made of '12-6'."""
    if isinstance(v, (datetime, date)):
        return v.month, v.day
    m = re.match(r"\s*(\d+)\s*-\s*(\d+)", str(v or ""))
    return (int(m.group(1)), int(m.group(2))) if m else None


TOWNS = json.load(
    open(__import__("os").path.join(__import__("os").path.dirname(__file__), "../../src/data/clax/home-towns.json"))
)


def place_of(note, idx):
    """A tab's place note: "Farmingdale, NY", "In Chicago, IL", or "at Bellarmine" (that school's town)."""
    n = re.sub(r"^(in|at)\s+", "", str(note or "").strip(), flags=re.I)
    if re.fullmatch(r"[A-Z][A-Za-z .'-]+, [A-Z]{2}", n):
        return n
    seo = idx.get(norm(n))
    return TOWNS.get(seo) if seo else None


def run(sheets, ncaa_dir, out_dir, year):
    ncaa = json.load(open(f"{ncaa_dir}/ncaa-{year}.json"))
    idx = {}
    for seo, (short, full, _c) in ncaa["teams"].items():
        for k in (short, full, seo.replace("-", " ")):
            idx.setdefault(norm(k), seo)
    for k, v in ALIASES.items():
        idx.setdefault(k, v)
    by_pair = {}
    for g in ncaa["games"]:
        by_pair.setdefault(frozenset((g[3], g[6])), []).append(g)

    wb = openpyxl.load_workbook(f"{sheets}/{year}.xlsx", read_only=True, data_only=True)
    seen = {}  # game id → {"home": row, "away": row}
    places = {}
    notes = []
    skipped = 0
    # the schedule tab (2026 on): every game's start time (Eastern) and TV
    times, tv = {}, {}
    if "COMPOSITE" in wb.sheetnames:
        for r in list(wb["COMPOSITE"].iter_rows(values_only=True))[1:]:
            if len(r) < 5 or not isinstance(r[0], (datetime, date)) or not r[1] or not r[2]:
                continue
            road, home = idx.get(norm(r[1])), idx.get(norm(r[2]))
            if not road or not home:
                continue
            day = date(year, r[0].month, r[0].day)
            cands = [
                g
                for g in by_pair.get(frozenset((road, home)), [])
                if abs((date.fromisoformat(g[1][:10]) - day).days) <= 1
            ]
            if len(cands) != 1:
                continue
            t = r[3]
            if hasattr(t, "hour"):
                times[cands[0][0]] = f"{t.hour:02d}:{t.minute:02d}"
            if r[4]:
                tv[cands[0][0]] = str(r[4]).strip()
    for tab in wb.sheetnames:
        if tab.upper() == "COMPOSITE":
            continue
        rows = list(wb[tab].iter_rows(values_only=True))
        if not rows or str(rows[0][1] or "").lower() != "road team":
            continue
        team = None
        for r in rows[1:]:
            if len(r) < 8 or not isinstance(r[0], (datetime, date)) or not r[1] or not r[2]:
                continue
            if str(r[3] or "").strip().upper() == "SCRIMMAGE":
                continue
            road, home = idx.get(norm(r[1])), idx.get(norm(r[2]))
            if not road or not home:
                skipped += 1
                continue
            day = date(year, r[0].month, r[0].day)
            cands = [
                g
                for g in by_pair.get(frozenset((road, home)), [])
                if abs((date.fromisoformat(g[1][:10]) - day).days) <= 1
            ]
            if len(cands) != 1:
                notes.append(f"{tab}: {r[1]} at {r[2]} on {day} not found in the NCAA's games")
                continue
            g = cands[0]
            # this tab's team: the one named on every row of the tab (the tab is the team)
            tab_seo = idx.get(norm(tab))
            if tab_seo not in (road, home):
                tab_seo = home if team == home else road if team == road else None
            if tab_seo is None:
                notes.append(f"{tab}: can't tell which side the tab is ({r[1]} at {r[2]})")
                continue
            team = tab_seo
            side = "home" if tab_seo == g[3] else "away"
            sp, sp_price = num(r[4])
            ml, _ = num(r[5])
            ou, over_price = num(r[6])
            _, under_price = num(r[7])
            sc = score(r[3])
            where = place_of(r[8], idx) if len(r) > 8 else None
            if where and where != TOWNS.get(g[3]):
                places[g[0]] = where
            seen.setdefault(g[0], {})[side] = dict(
                sp=sp, sp_price=sp_price, ml=ml, ou=ou, over=over_price, under=under_price, score=sc, tab=tab
            )

    games, prices = {}, {}
    for gid, sides in seen.items():
        g = next(x for x in ncaa["games"] if x[0] == gid)
        h, a = sides.get("home"), sides.get("away")
        home_sp = h["sp"] if h and h["sp"] is not None else (-a["sp"] if a and a["sp"] is not None else None)
        if h and a and h["sp"] is not None and a["sp"] is not None and h["sp"] != -a["sp"]:
            notes.append(f"{gid} {g[1][:10]} {g[6]} at {g[3]}: spreads differ ({h['tab']} {h['sp']}, {a['tab']} {a['sp']}); home tab kept")
        total = (h or {}).get("ou") or (a or {}).get("ou")
        if h and a and h["ou"] and a["ou"] and h["ou"] != a["ou"]:
            notes.append(f"{gid} {g[1][:10]} {g[6]} at {g[3]}: totals differ ({h['ou']}, {a['ou']}); home tab kept")
        ml_h = h["ml"] if h else None
        ml_a = a["ml"] if a else None
        # a moneyline past ±100000 is the sheet's "no real price" marker
        ml_h = None if ml_h is not None and abs(ml_h) >= 100000 else ml_h
        ml_a = None if ml_a is not None and abs(ml_a) >= 100000 else ml_a
        # check the score against the NCAA's (the tab team's score first)
        for side, s in (("home", h), ("away", a)):
            if s and s["score"] and g[4] is not None and g[7] is not None:
                mine, theirs = (g[4], g[7]) if side == "home" else (g[7], g[4])
                if s["score"] != (mine, theirs):
                    notes.append(
                        f"{gid} {g[1][:10]} {g[6]} at {g[3]}: {s['tab']} tab score {s['score'][0]}-{s['score'][1]}, NCAA {mine}-{theirs}"
                    )
        if home_sp is None and total is None and ml_h is None and ml_a is None:
            continue
        to_int = lambda v: None if v is None else (int(v) if float(v).is_integer() else v)
        games[gid] = [to_int(home_sp), to_int(total), to_int(ml_h), to_int(ml_a)]
        prices[gid] = [
            (h or {}).get("sp_price"),
            (a or {}).get("sp_price"),
            (h or {}).get("over") or (a or {}).get("over"),
            (h or {}).get("under") or (a or {}).get("under"),
        ]
    # games the sheet doesn't have, found by hand (scripts/clax/extra-lines.json; the sheet wins)
    extra_path = __import__("os").path.join(__import__("os").path.dirname(__file__), "extra-lines.json")
    extra = json.load(open(extra_path)).get(str(year), {})
    for gid, line in extra.get("games", {}).items():
        if gid not in games:
            games[gid] = line
            prices[gid] = extra.get("prices", {}).get(gid, [None] * 4)
            notes.append(f"{gid}: line added by hand ({extra.get('source', {}).get(gid, 'no source given')})")
    out = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "book": "DraftKings",
        "source": f"Dan Arestia's {year} college lacrosse sheet (DraftKings lines, each team's tab), from the owner",
        "games": games,
        "prices": prices,
        "places": places,
        "times": times,
        "tv": tv,
        "notes": notes,
    }
    with open(f"{out_dir}/lines-{year}.json", "w") as f:
        json.dump(out, f, separators=(",", ":"))
    finals = sum(1 for g in ncaa["games"] if g[2] == "final")
    print(f"{year}: {len(games)} games with lines of {finals} final; {len(places)} away-from-home places; {len(times)} start times, {len(tv)} TV; {len(notes)} notes; {skipped} rows vs non-D-I or unknown schools")


if __name__ == "__main__":
    sheets, ncaa_dir, out_dir, *years = sys.argv[1:]
    for y in years:
        run(sheets, ncaa_dir, out_dir, int(y))

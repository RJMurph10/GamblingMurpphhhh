#!/usr/bin/env python3
"""
PLL game lines from Dan Arestia's season sheets (DraftKings; one tab per club, each game from that club's
side: "-1.5 (+110)" spread and price, its moneyline, the total's over and under prices), sent by the owner
and saved to props-site clax/sheets/pll-<year>.xlsx. Each game is matched to the site's PLL schedule
(src/data/pll-<year>-schedule.json: date and home/away) and merged into props-site lines/pll.json as the
DraftKings line. The owner's sheets win over other sources, so a game already saved from the feeds gets
the sheet's line as its open and latest line (the feeds' books stay listed under it), with a note.

  python3 scripts/lacrosse/pll-sheet-lines.py <sheets dir> <pll.json in> <pll.json out> 2024 2025 2026
"""
import json
import os
import re
import sys
from datetime import date, datetime, timezone

import openpyxl

ROOT = os.path.join(os.path.dirname(__file__), "../..")


def num(text):
    if text is None:
        return None, None
    if isinstance(text, (int, float)):
        return float(text), None
    m = re.match(r"\s*([+-]?\d+(?:\.\d+)?)\s*(?:\(\s*([+-]?\d+)\s*\)?)?", str(text))
    if not m:
        return None, None
    return float(m.group(1)), (int(m.group(2)) if m.group(2) else None)


def score(v):
    """The tab club's score first: '17-18 (OT)', or a date the spreadsheet made of '12-11'."""
    if isinstance(v, (datetime, date)):
        return v.month, v.day
    m = re.match(r"\s*(\d+)\s*-\s*(\d+)", str(v or ""))
    return (int(m.group(1)), int(m.group(2))) if m else None


def clean(v):
    return None if v is None else (int(v) if float(v).is_integer() else v)


def run(sheets, lines, year, notes):
    sched = json.load(open(os.path.join(ROOT, f"src/data/pll-{year}-schedule.json")))
    games = [g for w in sched["weeks"] for g in w["games"] if not w.get("allStar")]
    wb = openpyxl.load_workbook(f"{sheets}/pll-{year}.xlsx", read_only=True, data_only=True)
    found = {}
    for club in wb.sheetnames:
        for r in list(wb[club].iter_rows(values_only=True))[1:]:
            if len(r) < 9 or not isinstance(r[0], (datetime, date)) or not r[3]:
                continue
            opp = str(r[3]).strip()
            day = date(year, r[0].month, r[0].day)
            cands = [
                g
                for g in games
                if {g["home"], g["away"]} == {club, opp}
                and abs((date.fromisoformat(g["date"]) - day).days) <= 2
            ]
            if len(cands) != 1:
                notes.append(f"{year} {club} vs {opp} {day}: not in the schedule")
                continue
            g = cands[0]
            side = "home" if g["home"] == club else "away"
            sp, sp_price = num(r[5])
            ml, _ = num(r[6])
            ou, over = num(r[7])
            _, under = num(r[8])
            s = score(r[4])
            mine, theirs = (g["homeScore"], g["awayScore"]) if side == "home" else (g["awayScore"], g["homeScore"])
            if s and (s != (mine, theirs)):
                notes.append(f"{year} {club} vs {opp} {day}: sheet score {s[0]}-{s[1]}, schedule {mine}-{theirs}")
            found.setdefault(g["espnId"], {"g": g})[side] = dict(
                sp=sp, price=sp_price, ml=ml, ou=ou, over=over, under=under, club=club
            )
    added = merged = 0
    for eid, x in found.items():
        g, h, a = x["g"], x.get("home"), x.get("away")
        home_sp = h["sp"] if h and h["sp"] is not None else (-a["sp"] if a and a["sp"] is not None else None)
        if h and a and h["sp"] is not None and a["sp"] is not None and h["sp"] != -a["sp"]:
            notes.append(f"{year} {g['away']} at {g['home']} {g['date']}: the two tabs' spreads differ ({h['sp']}, {a['sp']}); home tab kept")
        total = (h or {}).get("ou") or (a or {}).get("ou")
        ml_h, ml_a = (h or {}).get("ml"), (a or {}).get("ml")
        line = {
            "spread": clean(home_sp),
            "total": clean(total),
            "mlHome": clean(ml_h),
            "mlAway": clean(ml_a),
            "books": 1,
            "at": None,
        }
        dk = {
            "ml": [clean(ml_h), clean(ml_a)] if ml_h is not None or ml_a is not None else None,
            "spread": [clean(home_sp), (h or {}).get("price"), (a or {}).get("price")] if home_sp is not None else None,
            "total": [clean(total), (h or {}).get("over") or (a or {}).get("over"), (h or {}).get("under") or (a or {}).get("under")]
            if total is not None
            else None,
            "at": None,
        }
        note = f"draftkings: from Dan Arestia's {year} PLL sheet (the owner's); the sheet's line wins over the feeds'"
        # an existing entry for this game (same clubs, within 36 hours)
        start = datetime.fromisoformat(f"{g['date']}T20:00:00+00:00")
        key = None
        for k, v in lines["games"].items():
            t = datetime.fromisoformat(v["commence"].replace("Z", "+00:00"))
            if abs((t - start).total_seconds()) > 36 * 3600:
                continue
            if v["home"].endswith(g["home"]) and v["away"].endswith(g["away"]):
                key = k
            elif v["home"].endswith(g["away"]) and v["away"].endswith(g["home"]):
                # saved the other way round: give the sheet's line in that entry's order
                key = k
                line = {
                    **line,
                    "spread": None if line["spread"] is None else -line["spread"],
                    "mlHome": line["mlAway"],
                    "mlAway": line["mlHome"],
                }
                dk = {
                    "ml": dk["ml"][::-1] if dk["ml"] else None,
                    "spread": [-dk["spread"][0], dk["spread"][2], dk["spread"][1]] if dk["spread"] else None,
                    "total": [dk["total"][0], dk["total"][1], dk["total"][2]] if dk["total"] else None,
                    "at": None,
                }
        if key:
            v = lines["games"][key]
            v["books"]["draftkings"] = dk
            v["open"] = {**line, "at": v["open"].get("at")}
            v["latest"] = {**line, "at": v["latest"].get("at")}
            v.setdefault("notes", []).append(note)
            merged += 1
        else:
            lines["games"][f"sheet-{g['date']}-{g['home'].lower()}-{g['away'].lower()}"] = {
                "home": g["home"],
                "away": g["away"],
                "commence": f"{g['date']}T20:00:00Z",
                "open": line,
                "latest": line,
                "books": {"draftkings": dk},
                "source": "owner-sheet",
                "espnId": eid,
                "notes": [note],
            }
            added += 1
    print(f"{year}: {len(found)} games from the sheet ({added} added, {merged} merged into saved games) of {len(games)} scheduled")


if __name__ == "__main__":
    sheets, src, out, *years = sys.argv[1:]
    lines = json.load(open(src))
    notes = []
    for y in years:
        run(sheets, lines, int(y), notes)
    lines["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    lines.setdefault("sheetNotes", [])
    lines["sheetNotes"] = notes
    json.dump(lines, open(out, "w"), separators=(",", ":"))
    print(f"{len(notes)} notes")
    for n in notes[:30]:
        print(" ", n)

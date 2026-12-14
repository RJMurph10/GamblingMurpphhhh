"""Load the owner's table-style PLL box-score sheets (2020) into src/data/pll-player-games.json.

  python3 -I scripts/lacrosse/pll-sheets-table.py <Team> <season> <dir> [src/data/pll-player-games.json]

Each xlsx (named like "7_27 vs Atlas.xlsx") has one sheet, "Individual Statistics", with a header row
  Number, Position, First Name, Last Name, 1G, 2G, A, SH, GB, CT, TO, PEN, FOW, FOL, SV, SA
and one row per player. SA is scores against (a 2-pointer counts 2), as on the PLL box score.
Stats the PLL didn't keep in the tour years (touches, passes, clean saves) are stored as None.
Goalie goals against (GA) and save % are filled by fill_ga() once the opponent's sheet is loaded:
GA is the opponent's goal count when one goalie played, or SA when the opponent scored no 2-pointers.
"""
import json, re, sys
from pathlib import Path
import openpyxl

COLS = ["Number", "Position", "First Name", "Last Name", "1G", "2G", "A", "SH", "GB", "CT", "TO", "PEN",
        "FOW", "FOL", "SV", "SA"]


# the sheet's spelling -> the spelling used in every other season (same player)
NAME_FIX = {
    "Jacob Pulver": "Jake Pulver",
    "Mike Manley": "Michael Manley",
    "Steve Denapoli": "Steven DeNapoli",
    "Kieran Mcardle": "Kieran McArdle",
    "Matt Deluca": "Matt DeLuca",
    "Cade Van Raaphorst": "Cade van Raaphorst",
    "Matt Dunn": "Matthew Dunn",
    "Joe Nardella": "Joseph Nardella",
}


def n(v):
    if v is None or v == "":
        return 0
    return int(round(float(v)))


def parse(path):
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    rows = [r for r in ws.iter_rows(values_only=True) if any(c is not None for c in r)]
    head = [str(c).strip() if c is not None else "" for c in rows[0]]
    assert head[:len(COLS)] == COLS, (path.name, head)
    out = []
    for r in rows[1:]:
        r = dict(zip(COLS, r))
        name = f"{str(r['First Name']).strip()} {str(r['Last Name']).strip()}"
        name = NAME_FIX.get(name, name)
        pos = str(r["Position"]).strip() if r["Position"] else None
        num = str(n(r["Number"])) if r["Number"] not in (None, "") else None
        g1, g2, a = n(r["1G"]), n(r["2G"]), n(r["A"])
        s = dict(P=g1 + 2 * g2 + a, G1=g1, G2=g2, A=a, Sh=n(r["SH"]), GB=n(r["GB"]), TO=n(r["TO"]),
                 PAS=None, TCH=None, CT=n(r["CT"]), Pen=n(r["PEN"]))
        fow, fol = n(r["FOW"]), n(r["FOL"])
        if fow or fol or pos == "FO":
            s.update(FOW=fow, FOT=fow + fol)
        sv, sa = n(r["SV"]), n(r["SA"])
        if pos == "G" or sv or sa:
            s.update(SA=sa, Sv=sv, SvPct=None, CSv=None, GA=None)
        out.append(dict(name=name, pos=pos, num=num, stats=s))
    return out


def fill_ga(data, season):
    """Goals against and save % for goalies, from the opponent's sheet (see module doc)."""
    games = [g for g in data["games"] if g["season"] == season]
    for g in games:
        opp = [o for o in games if o["team"] == g["opponent"] and o["date"] == g["date"] and o["opponent"] == g["team"]]
        gk = [p for p in g["players"] if "SA" in p["stats"]]
        if not gk:
            continue
        for p in gk:
            p["stats"]["GA"] = None; p["stats"]["SvPct"] = None
        if not opp:
            continue
        og = sum(p["stats"]["G1"] + p["stats"]["G2"] for p in opp[0]["players"])
        o2 = sum(p["stats"]["G2"] for p in opp[0]["players"])
        scored_on = [p for p in gk if p["stats"]["SA"]]
        for p in gk:
            s = p["stats"]
            if not s["SA"]:
                s["GA"] = 0
            elif o2 == 0:
                s["GA"] = s["SA"]
            elif len(scored_on) == 1:
                s["GA"] = og
            if s["GA"] is not None and s["Sv"] + s["GA"]:
                s["SvPct"] = round(100 * s["Sv"] / (s["Sv"] + s["GA"]), 1)


def main():
    team, season, src = sys.argv[1], int(sys.argv[2]), Path(sys.argv[3])
    out = Path(sys.argv[4] if len(sys.argv) > 4 else "src/data/pll-player-games.json")
    data = json.loads(out.read_text())
    data["games"] = [g for g in data["games"] if not (g["team"] == team and g["season"] == season)]
    for f in sorted(src.glob("*.xlsx")):
        m = re.match(r"(\d{1,2})_(\d{1,2}) vs (.+)\.xlsx$", f.name)
        if not m:
            print("skip (name):", f.name); continue
        date = f"{season}-{int(m.group(1)):02d}-{int(m.group(2)):02d}"
        players = parse(f)
        if not players:
            print("EMPTY SHEET, skipped:", f.name); continue
        data["games"].append(dict(team=team, season=season, date=date, opponent=m.group(3).strip().title(),
                                  file=f.name, players=players))
    fill_ga(data, season)
    data["games"].sort(key=lambda g: (g["team"], g["date"]))
    out.write_text(json.dumps(data, indent=0, ensure_ascii=False))
    mine = [g for g in data["games"] if g["team"] == team and g["season"] == season]
    print(f"{team} {season}: {len(mine)} games, {sum(len(g['players']) for g in mine)} player lines")


if __name__ == "__main__":
    main()

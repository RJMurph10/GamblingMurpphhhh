"""NLL lines read from preview posts on January 1, 2027 (betonlacrosse.com and sticksinlacrosse.com). Fills only games
with no line yet, in a props-site checkout:  python more_preview_lines.py <props-site> <dir with nll-history season files>

betonlacrosse: season, first day, away, home, away spread, away moneyline, home moneyline, total, book
  ("betonlacrosse" where the post's book wasn't read; x = not shown or the page contradicts itself)
sticksinlacrosse: season, first day, away, home, favorite, number, favorite's price, total (their lines are DraftKings')
"""
import datetime, json, sys

BOL = """
2025-26 2026-02-27 GA PHI -1.5 -220 170 21.5 thescore
2025-26 2026-02-27 SSK BUF -1.5 -130 100 20.5 draftkings
2025-26 2026-02-27 VAN LV -1.5 -162 132 21.5 fanduel
2025-26 2026-02-27 OSH OTT 1.5 160 -200 22.5 caesars
2025-26 2026-02-27 SSK ROC -1.5 -135 110 22.5 betmgm
2025-26 2026-04-10 LV PHI -1.5 -135 105 22.5 caesars
2025-26 2026-04-10 CGY OSH 1.5 100 -122 23.5 fanduel
2025-26 2026-04-10 ROC BUF x 190 -250 24.5 bet365
2025-26 2026-04-10 COL SSK 1.5 110 -140 22 caesars
2025-26 2026-04-10 SD GA -1.5 -142 140 19.5 betrivers
2025-26 2026-04-17 OTT HFX 1.5 105 -125 21.5 betmgm
2025-26 2026-04-17 TOR SSK 1.5 110 -134 21.5 fanduel
2025-26 2026-04-17 PHI VAN 1.5 210 -286 19.5 betrivers
2025-26 2026-03-20 SSK TOR -1.5 -145 115 21.5 betonlacrosse
2025-26 2026-03-20 HFX GA 1.5 134 -164 x betonlacrosse
2025-26 2026-03-20 OTT VAN 1.5 150 -190 x betonlacrosse
2025-26 2026-03-13 PHI OSH 1.5 100 -130 22.5 betonlacrosse
2025-26 2026-03-13 TOR HFX -1.5 x x x caesars
2025-26 2026-02-13 COL LV -1.5 -150 120 22.5 betonlacrosse
2025-26 2026-04-24 HFX VAN 1.5 152 -188 20.5 betonlacrosse
2025-26 2026-05-01 SD TOR 1.5 115 -143 20.5 betonlacrosse
2025-26 2026-05-01 HFX GA 1.5 135 -165 20.5 betonlacrosse
2025-26 2026-05-09 SD TOR 1.5 155 -200 20.5 betonlacrosse
2024-25 2025-04-04 SD HFX 1.5 100 -130 23.5 bet365
2024-25 2025-04-04 OTT ROC 1.5 115 -145 23.5 espnbet
2024-25 2025-04-04 BUF COL -1.5 -210 175 22.5 caesars
2024-25 2025-04-04 TOR LV -2.5 -260 210 22.5 bet365
2024-25 2025-04-11 HFX BUF 1.5 130 -165 23.5 espnbet
2024-25 2025-04-11 SSK COL -1.5 -150 120 22.5 bet365
2024-25 2025-04-18 HFX TOR -2.5 -245 194 22.5 betonlacrosse
2024-25 2025-04-18 PHI VAN 1.5 130 -160 22.5 betonlacrosse
2024-25 2025-04-25 SD BUF 2.5 180 -238 24.5 draftkings
2024-25 2025-04-25 CGY HFX 1.5 110 -139 23.5 betrivers
2024-25 2025-04-25 ROC VAN 1.5 -110 -120 22.5 caesars
"""
SIL = """
2024-25 2025-01-17 VAN OTT OTT 1.5 110 21.5
2024-25 2025-01-17 ROC HFX HFX 1.5 105 25.5
2024-25 2025-01-17 SSK TOR SSK 1.5 120 21.5
2024-25 2025-01-17 COL ALB ALB 1.5 124 23.5
2024-25 2025-01-17 PHI BUF BUF 2.5 -120 24.5
2024-25 2025-01-17 GA CGY GA 1.5 110 23.5
2024-25 2025-01-17 SD LV SD 2.5 -105 22.5
2024-25 2025-03-21 OTT HFX HFX 1.5 -135 22.5
2024-25 2025-03-21 LV BUF BUF 3.5 -120 25.5
2024-25 2025-03-21 PHI TOR TOR 1.5 -105 22.5
2024-25 2025-03-21 SD CGY SD 1.5 -105 23.5
2024-25 2025-03-21 GA VAN GA 1.5 110 21.5
2024-25 2025-01-04 LV ALB ALB 2.5 -120 22.5
2024-25 2025-01-04 ROC GA GA 2.5 105 22.5
2024-25 2025-01-04 OTT SD SD 1.5 -125 23.5
"""
# the one spread price each of these posts quoted: (away, home, first day) -> [away price, home price]
PRICES = {("PHI", "OSH", "2026-03-13"): [None, 115], ("TOR", "HFX", "2026-03-13"): [115, None]}
NOTES = {
    "2025-26": "Jan 1, 2027: more betonlacrosse.com previews (weeks 12, 16, 17, 20, 21, one quarterfinal, three semifinal games). Rochester @ Buffalo (Apr 11): the page lists Rochester +1.5 but Buffalo -2.5, so no spread was saved. San Diego @ Georgia (Apr 12): -142 / +140 as printed.",
    "2024-25": "Jan 1, 2027: more betonlacrosse.com previews (weeks 20, 21, three quarterfinals) and sticksinlacrosse.com primers (Jan 4, weeks 8 and 17).",
}
FULL = {"BUF": "Buffalo Bandits", "CGY": "Calgary Roughnecks", "COL": "Colorado Mammoth", "GA": "Georgia Swarm", "HFX": "Halifax Thunderbirds", "LV": "Las Vegas Desert Dogs", "PHI": "Philadelphia Wings", "ROC": "Rochester Knighthawks", "SD": "San Diego Seals", "SSK": "Saskatchewan Rush", "TOR": "Toronto Rock", "VAN": "Vancouver Warriors", "OTT": "Ottawa Black Bears", "OSH": "Oshawa FireWolves", "ALB": "Albany FireWolves"}
num = lambda s: None if s == "x" else (int(float(s)) if float(s) == int(float(s)) else float(s))
when = lambda s: datetime.datetime.fromisoformat(s.replace("Z", "+00:00"))


def rows():
    for ln in BOL.strip().splitlines():
        s, d, a, h, sp, ma, mh, t, book = ln.split()
        p = PRICES.get((a, h, d), [None, None])
        x = num(sp)
        yield s, d, a, h, x, p, num(t), (num(ma), num(mh)), book, "betonlacrosse.com preview"
    for ln in SIL.strip().splitlines():
        s, d, a, h, f, n, p, t = ln.split()
        x = -float(n) if f == a else float(n)
        yield s, d, a, h, x, [num(p), None] if f == a else [None, num(p)], num(t), (None, None), "draftkings", "sticksinlacrosse.com weekly primer"


def main(site, hist):
    for season in NOTES:
        path = f"{site}/nll/lines-{season}.json"
        raw = open(path, encoding="utf8").read()
        d = json.loads(raw)
        assert json.dumps(d, indent=1, ensure_ascii=False) == raw.rstrip("\n")
        games = json.load(open(f"{hist}/{season}.json"))["games"]
        have = [(s["game"], when(s["start"])) for s in d["snapshots"]]
        new = []
        for s, day, a, h, sp, pr, tot, (ma, mh), book, via in rows():
            if s != season:
                continue
            t0 = when(day + "T16:00:00Z")
            g = [g for g in games if (g["away"]["code"], g["home"]["code"]) == (a, h) and 0 <= (when(g["date"]) - t0).total_seconds() < 3.6 * 86400]
            assert len(g) == 1, (s, day, a, h, len(g))
            name = f"{FULL[a]} @ {FULL[h]}"
            if any(n == name and abs((w - when(g[0]["date"])).total_seconds()) < 86400 for n, w in have):
                continue
            new.append({"captured": None, "book": book, "game": name, "start": when(g[0]["date"]).strftime("%Y-%m-%dT%H:%M:%SZ"), "live": False,
                        "spread": None if sp is None else {"away": [sp, pr[0]], "home": [-sp, pr[1]]},
                        "total": None if tot is None else {"line": tot, "over": None, "under": None},
                        "moneyline": None if ma is None else {"away": ma, "home": mh}, "via": via})
        if new:
            d["snapshots"] += new
            d["notes"].append(NOTES[season])
            open(path, "w", encoding="utf8").write(json.dumps(d, indent=1, ensure_ascii=False) + ("\n" if raw.endswith("\n") else ""))
        print(season, "added", len(new), [x["game"] + " " + x["start"][:10] for x in new])


main(*sys.argv[1:])

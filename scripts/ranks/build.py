"""Writes every league's player grades to <site>/ranks/<league>/<season>.json and lists the seasons in <site>/ranks/index.json.

  python build.py --site <props-site checkout> [--leagues nfl,nba] [--all]

Without --all only the season being played (or the last one) is rebuilt. MLB comes from Retrosheet, which posts a season once a year, so it is
built by hand (RETRO=<folder> python build.py --leagues mlb --all). A league that fails keeps its last file and the run ends with an error."""
import argparse, sys, traceback
from common import *
import cfb, hoops, lax, mlb, nfl, nhl

T = datetime.date.today(); Y, M = T.year, T.month
fall = Y if M >= 8 else Y - 1; ends = Y + 1 if M >= 10 else Y  # football season, and the year a winter season ends
w = lambda y: f"{y - 1}-{str(y)[2:]}"
LG = {  # league: (seasons, how to build one)
    "nfl": (range(2018, fall + (M >= 9 or M < 8)), lambda y, n: nfl.files(y, n)),
    "cfb": (range(2018, fall + (M >= 9 or M < 8)), lambda y, n: cfb.files(y, n)),
    "nba": (range(2018, ends + 1), lambda y, n: hoops.files("nba", y, n, w(y))),
    "cbb": (range(2018, ends + 1), lambda y, n: hoops.files("cbb", y, n, w(y))),
    "wcbb": (range(2018, ends + 1), lambda y, n: hoops.files("wcbb", y, n, w(y))),
    "wnba": (range(2018, Y + (M >= 5)), lambda y, n: hoops.files("wnba", y, n, str(y))),
    "nhl": (range(2018, ends + 1), lambda y, n: nhl.files(y, n)),
    "mlb": (range(2018, Y + (M >= 11)), lambda y, n: mlb.files(y, n)),
    "pll": (range(2020, Y + (M >= 6)), lambda y, n: lax.pll(y)),
    "nll": ([w(y) for y in range(2023, (Y + 1 if M >= 11 else Y) + 1)], lambda y, n: lax.nll(y)),
    "clax": (range(2023, Y + (M >= 2)), lambda y, n: lax.clax(y)),
}

if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--site", required=True); a.add_argument("--leagues", default=",".join(k for k in LG if k != "mlb")); a.add_argument("--all", action="store_true"); a = a.parse_args(); bad = False
    ip = f"{a.site}/ranks/index.json"; ix = json.load(open(ip)) if os.path.exists(ip) else {}
    for lg in a.leagues.split(","):
        seasons, make = LG[lg]; seasons = list(seasons); os.makedirs(f"{a.site}/ranks/{lg}", exist_ok=True)
        for y in seasons if a.all else seasons[-1:]:
            try: f = make(y, seasons[-1])
            except Exception: traceback.print_exc(); bad = True; continue
            graded = sum(p[4] is not None for p in f["players"]) if f else 0
            if graded < 30: print(lg, y, "not enough games yet", graded); continue
            p = f"{a.site}/ranks/{lg}/{y}.json"; old = json.load(open(p)) if os.path.exists(p) else None
            if old and {**old, "updated": 0} == json.loads(json.dumps({**f, "updated": 0})): continue
            json.dump(f, open(p, "w"), separators=(",", ":"), ensure_ascii=False, allow_nan=False); ix[lg] = sorted({**dict(ix.get(lg, [])), str(y): f["label"]}.items(), reverse=True); print(lg, y, graded, "graded of", len(f["players"]), os.path.getsize(p) // 1024, "KB")
    json.dump(ix, open(ip, "w"), separators=(",", ":")); sys.exit(1 if bad else 0)

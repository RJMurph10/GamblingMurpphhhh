"""Rebuilds the calendar's past player props on clean closing lines (December 28, 2026). Run once from the workspace; marks calendar-past.json.

What was wrong with the lines on file (line-history, saved by ESPN):
  2022-23   books 40, 45, 52, 57 and 1005 hold in-game rebound lines (Draymond Green 14.5 with 6.5 everywhere else), and
            until December 2022 books 45 and 52 file another stat under Blocks (1.5 where everyone has 0.5)
  2023-24   book 40's closing rebounds are partly in-game
  2024-25   book 59's rebound closers are in-game and its Blocks are another stat
How it shows: a "closing" line much nearer the final stat than any real one, and every under winning at 11%+ blind.

NBA    rules run again on the last line before the game at clean books only (CLEAN, first one with the player)
NHL, WNBA, NFL weather receivers   the same bets, at the same source's last line and price; no last line on file = left as it was
  python3 -W ignore research/calendar/clean_props.py [--write]
"""
import sys, json, glob, re, unicodedata, collections
sys.path.insert(0, "/home/claude/hp")
from grade import *
from hoops import nm
W = "/home/claude/"
CLEAN = {"2021-22": ["47"], "2022-23": ["47", "41", "48"], "2023-24": ["58", "47", "45", "41", "48"], "2024-25": ["58"], "2025-26": ["58", "59"]}
KINDS = {"nba-prop", "nba-prop-strong", "nba-reb", "nba-reb-strong", "lead-b2b-blocks"}
P1 = lambda a: a / 100 if a > 0 else 100 / -a
et = lambda t: pd.Timestamp(t).tz_convert("America/New_York").strftime("%Y-%m-%d")
num = lambda x: int(x) if x == int(x) else float(x)

# ---- NBA
LN = pd.read_pickle(W + "hp/LN.pkl"); LN = LN[LN.mkt.isin(["Rebounds", "Blocks"]) & (LN.s != "2026-27")]
LN["r"] = [CLEAN[s].index(b) if b in CLEAN[s] else 99 for s, b in zip(LN.s, LN.book)]; LN = LN[LN.r < 99].sort_values("r")
WHEN = "open" if "--open" in sys.argv else "close"
CL = LN[LN.when == WHEN].drop_duplicates(["gid", "aid", "mkt"]).copy()
N = pd.read_pickle(W + "hp/N_prod.pkl"); CL["gid"] = CL.gid.astype(N.gid.dtype)
x = walk(CL, N, ["Rebounds", "Blocks"], ("2023-24", "2024-25", "2025-26")); x = x[x.side == "under"]
# minutes down: his last three games ran 4+ minutes under his expected minutes (research/props/rebound_tuning.md)
LOW = {(g, a) for g, a, l3, em in zip(N.gid, N.aid, N.l3, N.em) if l3 - em <= -4}
x = x[[(g, a) not in LOW for g, a in zip(x.gid, x.aid)]]
E = {(g, a, m): e for g, a, m, e in zip(x.gid, x.aid, x.mkt, x.e)}
picks = {}  # one bet per player, game and market; the first rule to claim it keeps it
def take(rule, s, gid, aid, mkt, line, price, act):
    picks.setdefault((str(gid), int(float(aid)), mkt), (rule, s, line, price, act))
for r in x[x.e > 0.01].itertuples(): take("nba-prop-strong" if r.e > 0.03 else "nba-prop", r.s, r.gid, r.aid, r.mkt, r.line, r.u, r.act)
ids = N[["gid", "aid", "k"]].drop_duplicates(["gid", "k"])
R = pd.read_pickle(W + "roi/REB.pkl"); R = R[R.s != "2026-27"].copy(); R["gid"] = R.gid.astype(N.gid.dtype)
R = R.merge(ids, on=["gid", "k"])[["s", "gid", "aid", "rproj", "act"]].merge(CL[CL.mkt == "Rebounds"][["gid", "aid", "line", "u"]], on=["gid", "aid"])
for r in R.itertuples():
    gap = (r.line - r.rproj) / max(1, r.line)
    if gap < 0.1 or not -160 <= r.u <= 400 or E.get((r.gid, r.aid, "Rebounds"), 0) < 0 or (r.gid, r.aid) in LOW: continue
    take("nba-reb-strong" if r.line in (4.5, 5.5) or gap >= 0.3 else "nba-reb", r.s, r.gid, r.aid, "Rebounds", r.line, r.u, r.act)
b = pd.read_pickle(W + "multi/nba.pkl"); b = b[(b.mkt == "Blocks") & (b.rest <= 1) & (b.s != "2026-27")].drop_duplicates(["gid", "pl"])
b = b.assign(k=b.pl.map(nm), gid=b.gid.astype(str).astype(N.gid.dtype))[["s", "gid", "k", "act"]].merge(ids, on=["gid", "k"]).merge(CL[CL.mkt == "Blocks"][["gid", "aid", "line", "u"]], on=["gid", "aid"])
B2B = b[((b.line >= 1.5) | (b.u >= 100)) & b.u.between(-160, 150)]
for r in B2B.itertuples(): take("lead-b2b-blocks", r.s, r.gid, r.aid, "Blocks", r.line, r.u, r.act)
box = pd.concat(pd.read_parquet(W + f"hp/p{y}.parquet") for y in range(2023, 2027))
g = "gid" if "gid" in box else "game_id"; a = "aid" if "aid" in box else "athlete_id"
box = box.dropna(subset=[a, "athlete_display_name"]); WHO = {(str(int(float(x))), int(float(y))): i for i, (x, y) in enumerate(zip(box[g], box[a]))}
cols = {c: box[c].tolist() for c in ("game_date_time", "athlete_display_name", "team_abbreviation", "opponent_team_abbreviation", "home_away", "minutes")}
new, lost = [], collections.Counter()
for (gid, aid, mkt), (rule, s, line, price, act) in picks.items():
    i = WHO.get((gid, aid))
    if i is None: lost["no box score"] += 1; continue
    c = {k: v[i] for k, v in cols.items()}
    if not c["minutes"] or c["minutes"] != c["minutes"]: lost["did not play"] += 1; continue
    home = c["home_away"] == "home"; tm, op = c["team_abbreviation"], c["opponent_team_abbreviation"]
    when = pd.Timestamp(c["game_date_time"]); when = (when.tz_localize("America/New_York") if when.tzinfo is None else when).tz_convert("UTC").strftime("%Y-%m-%dT%H:%MZ")
    v = 1 if act < line else -1 if act > line else 0
    new.append((["nba", when, gid, op if home else tm, tm if home else op, rule, mkt, "under", num(line), int(price), c["athlete_display_name"], tm, v, round(P1(price), 4) if v > 0 else v, 0], s))

# ---- the others: same bet, last line
def closed(l):
    out = {}
    for f in glob.glob(f"/tmp/nfl/{l}/closed/*.json"):
        d = json.load(open(f)); d = d[0] if isinstance(d, list) else d
        for r in d["props"]: out.setdefault((et(d["date"]) if d.get("date") else str(d["id"]), nm(r[0]), r[2]), (r[3], r[5])); out.setdefault((str(d["id"]), nm(r[0]), r[2]), (r[3], r[5]))
    return out
LAST = {"wnba": closed("wnba"), "nfl": closed("nfl")}
H = pd.read_pickle(W + "bk/nhlnamed.pkl"); H = H[(H.w == "cur") & (H.s != "2024-25")].sort_values("book")
LAST["nhl"] = {}
for r in H.itertuples(): LAST["nhl"].setdefault((str(r.gid), nm(r.pl), "Blocked shots"), (r.line, r.u))
sys.path.insert(0, W + "bk")
cal_f = "src/data/shared/calendar-past.json"; cal = json.load(open(cal_f)); assert "cleanProps" not in cal or "--again" in sys.argv, "already done"
box2 = {}
for y in (2024, 2025, 2026):
    try: w = pd.read_parquet(W + f"wn/p{y}.parquet")
    except Exception: continue
    for q in w.dropna(subset=["rebounds"]).itertuples(): box2[(str(q.game_id), nm(q.athlete_display_name))] = {"Rebounds": q.rebounds, "Reb+Ast": q.rebounds + q.assists}
nh = pd.read_pickle(W + "roi/nhl_Blocked.pkl"); 
for q in nh.itertuples(): box2[(str(q.gid), nm(q.pl))] = {"Blocked shots": q.act}
try:
    nf = pd.read_pickle(W + "nfv/y.pkl"); nfact = nf[nf.mkt == "Rec yds"].drop_duplicates(["game_id", "gsis_id"]); NF = {}
    for q in nfact.itertuples(): NF[(str(q.gameday)[:10] if hasattr(q, "gameday") else None, nm(q.pl if hasattr(q, "pl") else q.player_name))] = q.act
except Exception as e: NF = {}; print("nfl actuals", e)

T = collections.defaultdict(lambda: [0, 0, 0.0, 0, 0, 0.0])
def tally(keys, old=None, now=None):
    for k in keys:
        for r, o in ((old, 0), (now, 3)):
            if r: T[k][o] += r[12] > 0; T[k][o + 1] += r[12] < 0; T[k][o + 2] += r[13]
miss = collections.Counter(); years = {}
def sea(t): y, m = int(t[:4]), int(t[5:7]); return y if m > 7 else y - 1
for y in range(2018, 2027):
    d = json.load(open(f"public/data/past-bets/{y}.json")); keep = []
    for r in d["bets"]:
        if r[0] == "nba" and r[5] in KINDS: tally([("nba", r[5]), ("nba", r[5], sea(r[1])), ("nba",), "ALL"], old=r); continue
        if r[5] in ("wnba-reb", "nhl-blocks", "nfl-weather-wr"):
            old = list(r); L = LAST[r[0]]; c = L.get((r[2], nm(r[10]), r[6])) or L.get((et(r[1]), nm(r[10]), r[6]))
            act = (box2.get((r[2], nm(r[10]))) or {}).get(r[6]) if r[0] != "nfl" else NF.get((et(r[1]), nm(r[10])))
            if not c or c[1] is None or not 100 <= abs(c[1]) <= 400: miss[r[5], "no last line"] += 1
            elif act is None or ((r[8] > act) - (r[8] < act)) != r[12]: miss[r[5], "score not matched"] += 1
            else:
                v = (c[0] > act) - (c[0] < act); r[8], r[9], r[12], r[13] = num(c[0]), int(c[1]), v, round(P1(c[1]), 4) if v > 0 else v
            tally([(r[0], r[5]), (r[0], r[5], int(r[1][:4]) if r[0] == "wnba" else sea(r[1])), "ALL"], old=old, now=r)
        keep.append(r)
    d["bets"] = keep; years[y] = d
for r, s in new:
    if r[5] == "nba-reb" and "--other" not in sys.argv: continue  # about even alone, so it lost its star (star-tiers.ts)
    years[int(et(r[1])[:4])]["bets"].append(r); tally([("nba", r[5]), ("nba", r[5], sea(r[1])), ("nba",), "ALL"], now=r)
for k in sorted(T, key=str): v = T[k]; print(f"{str(k):40} {v[0]}-{v[1]} {v[2]:+.1f}u  ->  {v[3]}-{v[4]} {v[5]:+.1f}u ({100*v[5]/max(1,v[3]+v[4]):+.1f}%)")
print("left as they were", dict(miss)); print("skipped", dict(lost))
q = B2B.assign(p=[P1(u) if a < l else -1 for u, a, l in zip(B2B.u, B2B.act, B2B.line)]); print("b2b blocks whole rule", {s: (int((v > 0).sum()), int((v < 0).sum()), round(v.sum(), 1)) for s, v in q.groupby("s").p})
o = R[[(r.line - r.rproj) / max(1, r.line) >= .1 and -160 <= r.u <= 400 and E.get((r.gid, r.aid, "Rebounds"), 0) >= 0 and (r.gid, r.aid) not in LOW for r in R.itertuples()]].copy(); o["str"] = [r.line in (4.5, 5.5) or (r.line - r.rproj) / max(1, r.line) >= .3 for r in o.itertuples()]; o["p"] = [P1(u) if a < l else -1 if a > l else 0 for u, a, l in zip(o.u, o.act, o.line)]
print("rebound rule whole", {k: (int((v > 0).sum()), int((v < 0).sum()), round(v.sum(), 1)) for k, v in o.groupby(["str", "s"]).p})
q = x[x.e > .01].reset_index(drop=True); q = q.assign(st=q.e > .03); print("model whole", {k: (int((v > 0).sum()), int((v < 0).sum()), round(v.sum(), 1)) for k, v in q.groupby(["st", "s"]).p})
if "--write" in sys.argv:
    for y, d in years.items():
        d["bets"].sort(key=lambda r: r[1]); J = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
        open(f"public/data/past-bets/{y}.json", "w").write('{"logos":' + J(d["logos"]) + ',"bets":[\n' + ",\n".join(map(J, d["bets"])) + "\n]}\n")
    for l in ("nba", "nhl", "wnba", "nfl"):
        D = collections.defaultdict(lambda: [0, 0, 0, 0.0])
        for d in years.values():
            for r in d["bets"]:
                if r[0] == l: t = D[et(r[1])]; t[0 if r[12] > 0 else 1 if r[12] < 0 else 2] += 1; t[3] += r[13]
        cal["leagues"][l] = {k: [*v[:3], round(v[3], 2)] for k, v in sorted(D.items())}
    cal["cleanProps"] = "NBA, NHL and WNBA props at the last line before the game, from books whose saved lines check out"
    json.dump(cal, open(cal_f, "w"), ensure_ascii=False, separators=(",", ":"))
    tot = sum(v[3] for d in cal["leagues"].values() for v in d.values()); n = sum(sum(v[:3]) for d in cal["leagues"].values() for v in d.values()); print("calendar", n, "bets", round(tot, 1), "u")

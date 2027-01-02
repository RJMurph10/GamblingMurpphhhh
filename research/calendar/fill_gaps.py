"""January 1, 2027: fills three holes in the calendar where a season was on and lines exist but no bets were saved.

  NBA   2026 playoffs (and 11 January games): rebound and block unders, the live rule and weights, at DraftKings' last line
  NHL   2026 playoffs (and January 1 to March games with lines): blocked shots unders, the same way
  MLB   August 17 to September 28, 2025: the two-model unders. The opener file stops there, so these use Action Network's
        opening line (555 of 581 games; where both exist it matches DraftKings' opener 68% of the time and is within half a
        run 99% of the time). The other 26 games use ESPN BET's last line.

ESPN's playoff props had been saved without prices. The one-time job on the playoff-props branch pulled them again.
Picks come from /tmp/fill (nba.pkl, nhl.pkl, mlb.pkl). A bet already on file stays as it is. Safe to run twice."""
import collections, json, pandas as pd
R = "/home/claude/nbaprops/"
PAST = R + "src/data/shared/calendar-past.json"
et = lambda t: pd.Timestamp(t).tz_convert("America/New_York").strftime("%Y-%m-%d")
num = lambda x: int(x) if x == int(x) else float(x)
pay = lambda o: o / 100 if o > 0 else 100 / -o
new = []
def add(lg, when, gid, away, home, rule, market, line, price, player, team, act):
    v = 1 if act < line else -1 if act > line else 0
    new.append([lg, when, str(gid), away, home, rule, market, "under", num(line), int(price), player, team, v, round(pay(price), 4) if v > 0 else v, 0])
x = pd.read_pickle("/tmp/fill/nba.pkl")
for r in x[(x.w == "cur") & (x.e > 0.01) & ~x.low].itertuples():
    add("nba", r.when, r.gid, r.away, r.home, "nba-prop-strong" if r.e > 0.03 else "nba-prop", r.mkt, r.line, r.u, r.pl, r.tm, r.act)
x = pd.read_pickle("/tmp/fill/nhl.pkl")
U = lambda t: {"UTA": "UTAH"}.get(t, t)
for r in x[(x.w == "cur") & (x.e > 0.01)].itertuples():
    add("nhl", r.when, r.gid, U(r.away), U(r.home), "nhl-blocks", "Blocked shots", r.line, r.u, r.pl, U(r.tm), r.act)
G = {g["id"]: g for g in json.load(open("/tmp/fill/mlb25.json"))["games"]}
for i, r in pd.read_pickle("/tmp/fill/mlb.pkl").iterrows():
    g = G[i]
    add("mlb", g["date"], i, g["away"]["team"]["abbr"], g["home"]["team"]["abbr"], "mlb-under", "total", r.L, r.un, None, None, r["T"])
by = collections.defaultdict(list)
for b in new: by[et(b[1])[:4]].append(b)
added = collections.defaultdict(lambda: [0, 0, 0, 0.0])
cal = json.load(open(PAST))
for y, rows in by.items():
    f = f"{R}public/data/past-bets/{y}.json"
    d = json.load(open(f)); have = {(b[0], b[2], b[10], b[6], b[7]) for b in d["bets"]}
    for b in rows:
        if (b[0], b[2], b[10], b[6], b[7]) in have: continue
        d["bets"].append(b)
        for t in (added[b[0]], cal["leagues"][b[0]].setdefault(et(b[1]), [0, 0, 0, 0])):
            t[0 if b[12] > 0 else 1 if b[12] < 0 else 2] += 1; t[3] = round(t[3] + b[13], 2)
    d["bets"].sort(key=lambda b: b[1])
    open(f, "w").write('{"logos":' + json.dumps(d["logos"], separators=(",", ":"), ensure_ascii=False) + ',"bets":[\n' + ",\n".join(json.dumps(b, separators=(",", ":"), ensure_ascii=False) for b in d["bets"]) + "\n]}\n")
for l in added: cal["leagues"][l] = dict(sorted(cal["leagues"][l].items()))
cal["updated"] = "2027-01-01"
json.dump(cal, open(PAST, "w"), separators=(",", ":"))
print({k: [*v[:3], round(v[3], 1)] for k, v in added.items()})

"""Regrades the calendar's past bets that were counted at an opener we could rarely have bet (owner, December 28, 2026):
  NBA totals 8+           3 points worse than the opener (picks went out 3.4 points late on average this season)
  men's college totals    half a point worse (0.6)
  NFL quarterback overs   the last line before kickoff (props-history: ESPN BET's closing line), same price
Reads and rewrites public/data/past-bets/<year>.json and src/data/shared/calendar-past.json. Run once: a file that is already
done says so in calendar-past.json ("bettable").
  python3 research/calendar/bettable.py <scores.json>     {nba: {id: total}, cbb: {id: total}, qb: {"date|player": [line, yards]}}
"""
import json, sys, collections, datetime as D

S = json.load(open(sys.argv[1]))
C = "src/data/shared/calendar-past.json"
cal = json.load(open(C))
assert "bettable" not in cal, "already done"
SLIP = {"nba-total": ("nba", 3), "cbb-total-strong": ("cbb", 0.5)}
pay = lambda p: 0.9091 if p is None else round(100 / -p if p < 0 else p / 100, 4)


def eastern(t):
    from zoneinfo import ZoneInfo
    return D.datetime.fromisoformat(t.replace("Z", "+00:00")).astimezone(ZoneInfo("America/New_York")).strftime("%Y-%m-%d")


diff = collections.defaultdict(lambda: [[0, 0, 0, 0.0], [0, 0, 0, 0.0]])
missing = collections.Counter()
for y in range(2018, 2027):
    f = f"public/data/past-bets/{y}.json"
    d = json.load(open(f))
    for r in d["bets"]:
        league, when, gid, away, home, rule, market, side, line, price, player = r[:11]
        if rule in SLIP:
            lg, k = SLIP[rule]
            got = S[lg].get(gid)
            new = line + (k if side == "over" else -k)
        elif rule == "nfl-qb-over":
            q = S["qb"].get(f"{when[:10]}|{player}")
            got, new = (q[1], q[0]) if q else (None, None)
        else:
            continue
        if got is None:
            missing[(rule, y)] += 1
            continue
        old = 1 if got > line else -1 if got < line else 0
        old = old if side == "over" else -old
        if old != r[12]:  # the score on file must reproduce the result on file
            missing[(rule, y, "score disagrees")] += 1
            continue
        v = 1 if got > new else -1 if got < new else 0
        v = v if side == "over" else -v
        u = pay(price) if v > 0 else float(v)
        day = cal["leagues"][league][eastern(when)]
        for i, (vv, uu, sg) in enumerate(((r[12], r[13], -1), (v, u, 1))):
            day[0 if vv > 0 else 1 if vv < 0 else 2] += sg
            day[3] = round(day[3] + sg * uu, 2)
            t = diff[(rule, y)][i]
            t[0 if vv > 0 else 1 if vv < 0 else 2] += 1
            t[3] += uu
        r[8] = int(new) if new == int(new) else new
        r[12], r[13] = v, u
    json.dump(d, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
cal["bettable"] = "NBA totals 3 points and men's college totals half a point worse than the opener, NFL QB overs at the last line"
json.dump(cal, open(C, "w"), ensure_ascii=False, separators=(",", ":"))
tot = collections.defaultdict(lambda: [0, 0, 0.0, 0, 0, 0.0])
f = lambda a: f"{a[0]}-{a[1]} {a[3]:+.1f}u"
for (rule, y), (a, b) in sorted(diff.items()):
    print(rule, y, f(a), "->", f(b), f"{b[3] - a[3]:+.1f}")
    for k in (rule, y):
        t = tot[k]
        t[0] += a[0]; t[1] += a[1]; t[2] += a[3]; t[3] += b[0]; t[4] += b[1]; t[5] += b[3]
for k, t in tot.items():
    print("TOTAL", k, f"{t[0]}-{t[1]} {t[2]:+.1f}u -> {t[3]}-{t[4]} {t[5]:+.1f}u  difference {t[5] - t[2]:+.1f}u")
print("left as they were:", dict(missing))

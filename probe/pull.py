"""One-time test: how far back Action Network's MLB game lines go, the missing weeks of 2025, and Kalshi's settled MLB series markets."""
import json, time, gzip, urllib.request, urllib.error, datetime as D
H = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}
def get(u):
    for i in range(3):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=30))
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404): return {"error": e.code}
            time.sleep(4 * (i + 1))
        except Exception as e: err = str(e); time.sleep(3)
    return {"error": "failed"}
days = [f"{y}0715" if y != 2020 else "20200815" for y in range(2015, 2027) ] + [f"{y}1006" for y in range(2017, 2027)]
d = D.date(2025, 8, 10)
while d <= D.date(2025, 11, 2): days.append(d.strftime("%Y%m%d")); d += D.timedelta(1)
out = {}
for x in days:
    out[x] = get(f"https://api.actionnetwork.com/web/v2/scoreboard/mlb?bookIds=15,30,68,69,71,75,79,123&date={x}&periods=event"); time.sleep(1)
gzip.open("probe/action.json.gz", "wt").write(json.dumps(out))
K = "https://api.elections.kalshi.com/trade-api/v2"
s = get(f"{K}/series?category=Sports"); S = [(a["ticker"], a["title"]) for a in s.get("series") or [] if "MLB" in a["ticker"].upper() or "baseball" in a["title"].lower()]
ev = {}
for t, n in S:
    if "SERIES" in t.upper() or "series" in n.lower() and "world series" not in n.lower():
        r = get(f"{K}/events?series_ticker={t}&limit=200&with_nested_markets=true"); ev[t] = r; time.sleep(.5)
gzip.open("probe/kalshi.json.gz", "wt").write(json.dumps(dict(series=S, events=ev)))

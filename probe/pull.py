"""One-time: Kalshi's past prices for MLB series markets (research only; can't be shown on the site without permission)."""
import json, time, gzip, urllib.request, urllib.error
K = "https://api.elections.kalshi.com/trade-api/v2"
def get(u):
    for i in range(3):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"Accept": "application/json"}), timeout=30))
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404): return {"error": e.code}
            time.sleep(3 * (i + 1))
        except Exception: time.sleep(3)
    return {"error": "failed"}
import datetime as D, collections
S = json.load(open("probe/series.json")); ts = lambda x: int(D.datetime.fromisoformat(x.replace("Z", "+00:00")).timestamp())
def cents(z):
    for k in ("close_dollars", "close"):
        v = (z or {}).get(k)
        if v is not None: return float(v) * (100 if "." in str(v) else 1)
rows, why = [], collections.Counter()
for e in get(f"{K}/events?series_ticker=KXMLBSERIES&limit=200").get("events") or []:
    t, title = e["event_ticker"], e["title"].lower()
    ms = (get(f"{K}/markets?event_ticker={t}&limit=100").get("markets") or []) or (get(f"{K}/historical/markets?event_ticker={t}&limit=100").get("markets") or [])
    hit = [s for s in S if all(x in title for x in s["teams"])]
    yr = {2025: "25", 2026: "26"}; hit = [s for s in hit if len(hit) == 1 or yr[s["season"]] in t]
    if len(hit) != 1 or not ms: why["no match" if ms else "no markets"] += 1; print(title, t, len(hit), len(ms)); continue
    s = hit[0]; m = next((m for m in ms if s["g1w"] in (m.get("yes_sub_title") or m.get("title") or "").lower()), None)
    if not m: why["no side"] += 1; print([x.get("yes_sub_title") for x in ms]); continue
    at = ts(s["g2"] + "T15:00:00Z"); q = f"start_ts={at - 12 * 3600}&end_ts={at}&period_interval=60"
    c = get(f"{K}/historical/markets/{m['ticker']}/candlesticks?{q}")
    if not c.get("candlesticks"): c = get(f"{K}/series/KXMLBSERIES/markets/{m['ticker']}/candlesticks?{q}")
    k = [cents(x.get("yes_ask")) for x in c.get("candlesticks") or []]; k = [x for x in k if x and 1 < x < 99.5]
    if not k: why["no price"] += 1; print(str(c)[:300]); continue
    rows.append((s["season"], s["rd"], k[-1], s["sw"] == s["g1w"])); time.sleep(.3)
print(dict(why))
def show(n, r):
    if not r: return
    fee = lambda p: .07 * p * (1 - p)
    u = sum((1 / (p / 100 + fee(p / 100)) - 1) if w else -1 for _, _, p, w in r); print("RESULT", n, len(r), "won", sum(w for *_, w in r), "average price implied", round(sum(p for _, _, p, _ in r) / 100, 1), "units", round(u, 1))
show("all", rows); [show(d, [r for r in rows if r[1] == d]) for d in ("WC3", "DS", "LCS", "WS")]; [show(y, [r for r in rows if r[0] == y]) for y in (2025, 2026)]

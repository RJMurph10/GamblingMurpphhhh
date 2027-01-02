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
out = dict(cutoff=get(f"{K}/historical/cutoff"), events=[])
for s in ("KXMLBSERIES", "KXMLBSERIESGAMES", "KXMLBSERIESSCORE"):
    for e in get(f"{K}/events?series_ticker={s}&limit=200").get("events") or []:
        t = e["event_ticker"]; ms = (get(f"{K}/markets?event_ticker={t}&limit=100").get("markets") or []) or (get(f"{K}/historical/markets?event_ticker={t}&limit=100").get("markets") or [])
        r = dict(series=s, event=e, markets=ms, candles={})
        for m in ms:
            import datetime as D
            f = lambda x: int(D.datetime.fromisoformat(x.replace("Z", "+00:00")).timestamp())
            a, b = f(m["open_time"]), f(m["close_time"]); q = f"start_ts={a}&end_ts={b}&period_interval=60"
            c = get(f"{K}/historical/markets/{m['ticker']}/candlesticks?{q}")
            if "error" in c: c = get(f"{K}/series/{s}/markets/{m['ticker']}/candlesticks?{q}")
            r["candles"][m["ticker"]] = c; time.sleep(.15)
        out["events"].append(r)
gzip.open("probe/kalshi-series.json.gz", "wt").write(json.dumps(out)); print(len(out["events"]))

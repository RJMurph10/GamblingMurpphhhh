"""Latency probe: Polymarket sports WebSocket vs ESPN scoreboards (and Kalshi as a baseline) for basketball.
Polymarket pushes updates; ESPN and Kalshi are polled every ~1.5 s. Every score change is logged with its arrival time."""
import asyncio, json, sys, time, urllib.request
from datetime import datetime, timezone, timedelta
import websockets

MINUTES = float(sys.argv[1]) if len(sys.argv) > 1 else 45
K = "https://api.elections.kalshi.com/trade-api/v2"
ESPN = {
    "nba": "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard",
    "mcbb": "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?groups=50&limit=400",
    "wcbb": "https://site.api.espn.com/apis/site/v2/sports/basketball/womens-college-basketball/scoreboard?groups=50&limit=400",
}
log = open("probe/poly-log.jsonl", "w")
raw = open("probe/poly-raw.jsonl", "w")
end = time.time() + MINUTES * 60


def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0", "Cache-Control": "no-cache"}), timeout=15)
    return json.loads(r.read())


def write(rec):
    log.write(json.dumps(rec) + "\n")


async def poly():
    last = {}
    n = 0
    while time.time() < end:
        try:
            async with websockets.connect("wss://sports-api.polymarket.com/ws", ping_interval=None, max_size=None) as ws:
                print("polymarket connected")
                while time.time() < end:
                    try:
                        msg = await asyncio.wait_for(ws.recv(), timeout=5)
                    except asyncio.TimeoutError:
                        continue
                    t = time.time()
                    if msg == "ping":
                        await ws.send("pong")
                        continue
                    n += 1
                    if n <= 400:
                        raw.write(json.dumps({"t": t, "m": msg}) + "\n")
                    try:
                        d = json.loads(msg)
                    except Exception:
                        continue
                    for x in d if isinstance(d, list) else [d]:
                        if not isinstance(x, dict):
                            continue
                        key = x.get("slug") or x.get("gameId") or x.get("game_id")
                        sig = (x.get("score"), x.get("period"), x.get("live"), x.get("ended"))
                        if key and last.get(key) != sig:
                            last[key] = sig
                            write({"src": "poly", "t": t, "id": key, "d": x})
        except Exception as e:
            print("polymarket error", e)
            await asyncio.sleep(2)
    print("polymarket messages", n)


async def pollers():
    now = datetime.now(timezone.utc)
    ids, title = [], {}
    try:
        d = await asyncio.to_thread(get, f"{K}/milestones?limit=500&type=basketball_game&minimum_start_date={(now - timedelta(hours=4)).strftime('%Y-%m-%dT%H:%M:%SZ')}")
        ms = [m for m in d.get("milestones", []) if datetime.fromisoformat(m["start_date"].replace("Z", "+00:00")) < now + timedelta(minutes=60)]
        ids = [m["id"] for m in ms]
        title = {m["id"]: m.get("title") for m in ms}
    except Exception as e:
        print("kalshi milestones error", e)
    print("kalshi basketball games", len(ids))
    lastk, laste = {}, {}
    while time.time() < end:
        t0 = time.time()
        jobs = [("k", f"{K}/live_data/batch?" + "&".join(f"milestone_ids={i}" for i in ids[j:j + 100])) for j in range(0, len(ids), 100)]
        jobs += [(lg, u + ("&" if "?" in u else "?") + f"_={int(t0)}") for lg, u in ESPN.items()]

        async def one(job):
            try:
                return job[0], await asyncio.to_thread(get, job[1]), time.time()
            except Exception as e:
                return job[0], e, time.time()

        for lg, d, t in await asyncio.gather(*(one(j) for j in jobs)):
            if isinstance(d, Exception):
                print("err", lg, d)
                continue
            if lg == "k":
                for x in d.get("live_datas", []):
                    det = x.get("details", {})
                    sig = (det.get("away_points"), det.get("home_points"))
                    mid = x.get("milestone_id")
                    if lastk.get(mid) != sig:
                        lastk[mid] = sig
                        write({"src": "kalshi", "t": t, "id": mid, "title": title.get(mid), "prov": det.get("provider"), "sc": sig})
                continue
            for ev in d.get("events", []):
                if ev["status"]["type"]["state"] != "in":
                    continue
                c = ev["competitions"][0]
                sc = {x["homeAway"]: (x["team"]["abbreviation"], x.get("score")) for x in c["competitors"]}
                sig = json.dumps(sc, sort_keys=True)
                if laste.get(ev["id"]) != sig:
                    laste[ev["id"]] = sig
                    write({"src": "espn", "lg": lg, "t": t, "id": ev["id"], "name": ev["name"], "sc": sc, "clock": ev["status"].get("displayClock"), "period": ev["status"].get("period")})
        log.flush()
        raw.flush()
        await asyncio.sleep(max(0, 1.5 - (time.time() - t0)))


async def main():
    await asyncio.gather(poly(), pollers())
    print("done")


asyncio.run(main())

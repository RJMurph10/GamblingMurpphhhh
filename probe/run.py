"""What The Rundown's free key returns: past dates, more books, other markets, openers, changes only. Prints counts, never prices or the key."""
import json, os, time, urllib.request, urllib.error, collections as C
H = {"X-TheRundown-Key": os.environ["RUNDOWN_API_KEY"], "User-Agent": "gamblingnfl"}; B = "https://therundown.io/api/v2"
def get(p):
    time.sleep(1.3)
    try:
        r = urllib.request.urlopen(urllib.request.Request(B + p, headers=H), timeout=40); h = {k.lower(): v for k, v in r.headers.items() if "datapoint" in k.lower()}
        return r.status, json.load(r), h
    except urllib.error.HTTPError as e: return e.code, e.read()[:200].decode(errors="replace"), {}
def look(n, p):
    s, j, h = get(p); ev = j.get("events") if isinstance(j, dict) else None
    if ev is None: print(n, "|", s, "|", str(j)[:220], h); return j
    bk, mk, per = C.Counter(), C.Counter(), C.Counter()
    for e in ev:
        seen = set()
        for m in e.get("markets") or []:
            mk[m.get("market_id"), m.get("name")] += 1; per[m.get("period_id")] += 1
            for a in m.get("participants") or []:
                for l in a.get("lines") or []: seen |= set(l.get("prices") or {})
        for b in seen: bk[b] += 1
    print(n, "|", s, "games", len(ev), "books", dict(bk.most_common(30)), "markets", dict(mk.most_common(12)), h); return j
s, j, h = get("/sports"); print("sports", s, [(x.get("sport_id"), x.get("sport_name")) for x in j.get("sports", [])] if isinstance(j, dict) else j, h)
s, j, h = get("/affiliates"); print("books", s, [(x.get("affiliate_id"), x.get("affiliate_name")) for x in j.get("affiliates", [])] if isinstance(j, dict) else j)
t = "2027-01-02"
look("NBA today, every book", f"/sports/4/events/{t}?offset=300&market_ids=1,2,3&main_line=true")
look("NBA yesterday (finished)", "/sports/4/events/2027-01-01?offset=300&market_ids=1,2,3&affiliate_ids=19&main_line=true")
look("NBA Dec 1", "/sports/4/events/2026-12-01?offset=300&market_ids=1,2,3&affiliate_ids=19&main_line=true")
look("MLB Jul 1 2026", "/sports/3/events/2026-07-01?offset=300&market_ids=1,2,3&affiliate_ids=19&main_line=true")
look("MLB Jul 3 2023", "/sports/3/events/2023-07-03?offset=300&market_ids=1,2,3&affiliate_ids=19&main_line=true")
look("NBA openers today", f"/sports/4/openers/{t}?offset=300&market_ids=1,2,3&affiliate_ids=19")
look("NBA markets on offer", f"/sports/4/markets/{t}?offset=300")
look("NBA team totals, halves, quarters", f"/sports/4/events/{t}?offset=300&market_ids=94,4,5,6,7,8,9&affiliate_ids=19")
look("markets list", "/markets")
look("changes only", "/markets/delta?last_id=0&sport_id=4&market_ids=1,2,3&affiliate_ids=19")

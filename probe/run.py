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
for n, i, days in (("WCBB", 46, ("2027-01-02", "2027-01-03", "2027-01-04")), ("CBB", 5, ("2027-01-02",)), ("NFL playoffs", 26, ("2027-01-09", "2027-01-10", "2027-01-16")), ("NFL", 2, ("2027-01-03", "2027-01-09", "2027-01-10")), ("CFB", 1, ("2027-01-08", "2027-01-18")), ("NHL", 6, ("2027-01-02",))):
    for d in days:
        j = look(f"{n} {d}", f"/sports/{i}/events/{d}?offset=300&market_ids=1,2,3&affiliate_ids=19,23,22,35,24,28&main_line=true")
        if i in (46, 26) and isinstance(j, dict):
            for e in (j.get("events") or [])[:3]: print("NBA-ish sample", [(t.get("name"), t.get("mascot"), t.get("abbreviation")) for t in e.get("teams") or []], [m.get("name") for m in e.get("markets") or []])

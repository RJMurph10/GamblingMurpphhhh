"""Match Polymarket, Kalshi and ESPN games by their score sequences; for each score both saw, ESPN time minus the other's time."""
import json, collections, statistics as st

L = [json.loads(l) for l in open("probe/poly-log.jsonl")]
P = collections.defaultdict(dict); K = collections.defaultdict(dict); E = collections.defaultdict(dict)
ename, elg, kprov, ktitle, pleague = {}, {}, {}, {}, {}


def pair(s):
    try:
        a, b = str(s).split("-")[:2]
        return int(a), int(b)
    except Exception:
        return None


for r in L:
    if r["src"] == "poly":
        s = pair(r["d"].get("score"))
        if s:
            P[r["id"]].setdefault(s, r["t"])
            pleague[r["id"]] = r["d"].get("leagueAbbreviation") or r["id"].split("-")[0]
    elif r["src"] == "kalshi":
        s = tuple(r["sc"])
        if None not in s:
            K[r["id"]].setdefault(s, r["t"]); kprov[r["id"]] = r.get("prov"); ktitle[r["id"]] = r.get("title")
    else:
        try:
            s = (int(r["sc"]["away"][1]), int(r["sc"]["home"][1]))
        except Exception:
            continue
        E[r["id"]].setdefault(s, r["t"]); ename[r["id"]] = r["name"]; elg[r["id"]] = r["lg"]

print("polymarket games with score changes", len(P), "| kalshi", len(K), "| espn live", len(E))


def match(src, flip_ok):
    out = []
    for k, ks in src.items():
        best = None
        for flip in ((False, True) if flip_ok else (False,)):
            kk = {(b, a) if flip else (a, b): t for (a, b), t in ks.items()}
            for e, es in E.items():
                ov = len((set(kk) & set(es)) - {(0, 0)})
                if ov >= 4 and (best is None or ov > best[1]):
                    best = (e, ov, kk)
        if best:
            out.append((k, best[0], best[2]))
    return out


def summ(lbl, d):
    if not d:
        return
    q = st.quantiles(d, n=4) if len(d) > 3 else [0, 0, 0]
    print(f"{lbl:34s} n={len(d):4d} median {st.median(d):+6.1f}s  p25 {q[0]:+6.1f}  p75 {q[2]:+6.1f}  "
          f"other first {100*sum(x>1.5 for x in d)/len(d):3.0f}%  ESPN first {100*sum(x<-1.5 for x in d)/len(d):3.0f}%")


for name, src, flip, tag in (("POLYMARKET", P, True, lambda k: pleague.get(k)), ("KALSHI", K, False, lambda k: kprov.get(k))):
    pairs = match(src, flip)
    print(f"\n=== {name}: matched {len(pairs)} games (positive = ESPN later)")
    by = collections.defaultdict(list)
    for k, e, ks in pairs:
        es = E[e]; k0, e0 = min(ks.values()), min(es.values())
        d = [es[s] - ks[s] for s in set(ks) & set(es) if ks[s] > k0 + 1 and es[s] > e0 + 1]
        if len(d) < 3:
            continue
        by[(elg[e], tag(k))] += d
        print(f"  {ename[e][:44]:44s} {elg[e]:5s} {str(tag(k))[:12]:12s} n={len(d):3d} median {st.median(d):+6.1f}s")
    for g, d in sorted(by.items(), key=lambda x: str(x[0])):
        summ(f"{g[0]} {g[1]}", d)
    summ("ALL", [x for v in by.values() for x in v])

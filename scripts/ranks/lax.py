"""Lacrosse grades: PLL (the owner's box score sheets in src/data), NLL (nll-history player files) and men's college (NCAA box scores and
play-by-play saved on props-site). LAX_DATA is a checkout of props-site; NLL_DATA a folder with players-<label>.json."""
import glob, re, sys, unicodedata
from common import *
ROOT = os.path.abspath(f"{os.path.dirname(os.path.abspath(__file__))}/../.."); DATA = os.environ.get("LAX_DATA", "/tmp/lx"); NLL = os.environ.get("NLL_DATA", "/tmp/nll")
slug = lambda s: re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", s.lower())).strip("-")
OFF = ["G", "A", "PTS", "SH", "SH%", "GB", "TO"]; DEF = ["CT", "GB", "TO", "PTS"]; FO = ["FOW", "FOT", "FO%", "GB", "PTS"]; GK = ["SV", "GA", "SV%", "SV/G"]
PLL_POS = [["A", "Attack"], ["M", "Midfield"], ["SSDM", "Short-stick defensive mids"], ["LSM", "Long-stick mids"], ["D", "Defense"], ["FO", "Faceoff"], ["G", "Goalies"]]
i0 = lambda x: "—" if x is None or x != x else f"{int(x)}"

def put(rows, q, g, R, show, p, v, pos=None):
    for i, x in q[show].iterrows(): rows.append(dict(id=x.id if "id" in q else str(i), n=x.n, t=str(x.t), p=pos[i] if pos is not None else p, g=float(g[i]) if R[i] and g[i] == g[i] else None, o=float(x.o), gp=x.gp, v=v(x)))

def offense(q, R, T, sos=0, k=5):
    """Points first, then what they cost (shots and turnovers) and the ground balls and caused turnovers they add. Per team game and per game played."""
    sh = shrink(q.g / q.sh, q.sh, 30, R); lg = q.g[R].sum() / max(q.sh[R].sum(), 1)
    val = q.g + q.g2 + .75 * q.a - .25 * (q.sh - q.g) * lg / .28 - .35 * q.to.fillna(0) + .2 * q.gb + .5 * q.ct.fillna(0)
    return grade(q, R, [(.45, shrink(val / q.gp, q.gp, k, R) + sos), (.43, val / T + sos), (.12, sh)])

def defense(q, R, T, ga, sos=0, k=5):
    val = 1.0 * q.ct.fillna(0) + .45 * q.gb - .3 * q.to.fillna(0) + .5 * (q.g + q.a) - .15 * q.pen.fillna(0)
    return grade(q, R, [(.45, shrink(val / q.gp, q.gp, k, R) + .5 * sos), (.30, val / T + .5 * sos), (.25, -ga)], 23)

def faceoff(q, R, T, sos=0):
    pc = shrink(q.fow / q.fot, q.fot, 60, R); base = q.fow[R].sum() / q.fot[R].sum()
    return grade(q, R, [(.55, pc + .012 * sos), (.30, (q.fow - base * q.fot) / T + .1 * sos), (.10, q.gb / T), (.05, (q.g + q.a) / T)])

def goalie(q, R, T, sos=0):
    pc = shrink(q.sv / (q.sv + q.ga), q.sv + q.ga, 120, R); base = q.sv[R].sum() / (q.sv + q.ga)[R].sum()
    return grade(q, R, [(.55, pc + .006 * sos), (.35, (q.sv - base * (q.sv + q.ga)) / T + .12 * sos), (.10, (q.sv + q.ga) / T)])

def pll(y):
    G = [g for g in json.load(open(f"{ROOT}/src/data/pll-player-games.json"))["games"] if g["season"] == y]
    if len(G) < 30: return None
    L = [dict(id=slug(p["name"]), n=p["name"], t=g["team"], p=p["pos"], date=g["date"], **(p["stats"] or {})) for g in G for p in g["players"]]; d = pd.DataFrame(L).sort_values("date"); d = d[d.p.notna()]
    for c in ("P", "G1", "G2", "A", "Sh", "GB", "TO", "CT", "Pen", "FOW", "FOT", "Sv", "GA"): d[c] = num(d[c]) if c in d else np.nan
    a = d.groupby("id").agg(n=("n", "last"), t=("t", "last"), p=("p", lambda s: s.mode().iloc[0]), gp=("date", "nunique"), o=("P", "sum"), g1=("G1", "sum"), g2=("G2", "sum"), a=("A", "sum"), sh=("Sh", "sum"), gb=("GB", "sum"), to=("TO", "sum"), ct=("CT", "sum"), pen=("Pen", "sum"), fow=("FOW", "sum"), fot=("FOT", "sum"), sv=("Sv", "sum"), ga=("GA", "sum")); a["id"] = a.index; a["g"] = a.g1 + a.g2
    tg = d.groupby("t").date.nunique(); T = a.t.map(tg); tga = d[d.p == "G"].groupby("t").GA.sum() / tg; rows = []
    a.loc[(a.fot >= 4 * a.gp) & (a.p != "FO"), "p"] = "FO"
    for p, _ in PLL_POS:
        q = a[a.p == p].copy(); t = T[q.index]; R = q.gp >= .45 * t; show = q.gp >= 1
        if p in ("A", "M"): R &= q.sh >= 1.5 * q.gp; put(rows, q, offense(q, R, t), R, show, p, lambda x: [i0(x.g), i0(x.a), i0(x.o), i0(x.sh), pct(x.g / x.sh) if x.sh else "—", i0(x.gb), i0(x.to)])
        elif p in ("SSDM", "LSM", "D"): put(rows, q, defense(q, R, t, q.t.map(tga).fillna(tga.mean())), R, show, p, lambda x: [i0(x.ct), i0(x.gb), i0(x.to), i0(x.o)])
        elif p == "FO": R &= q.fot >= 6 * t; put(rows, q, faceoff(q, R, t), R, show, p, lambda x: [i0(x.fow), i0(x.fot), pct(x.fow / x.fot) if x.fot else "—", i0(x.gb), i0(x.o)])
        else: q["o"] = q.sv; R = (q.sv + q.ga) >= 8 * t; put(rows, q, goalie(q, R, t), R, q.sv + q.ga > 0, p, lambda x: [i0(x.sv), i0(x.ga), pct(x.sv / (x.sv + x.ga)), f1(x.sv / x.gp)])
    return out("pll", str(y), str(y), PLL_POS, dict(A=OFF, M=OFF, SSDM=DEF, LSM=DEF, D=DEF, FO=FO, G=GK), rows, "Every game, playoffs included. Defenders on caused turnovers, ground balls and goals their team allows, so treat those as rougher.")

def nll(label):
    P = json.load(open(f"{NLL}/players-{label}.json"))["players"]; a = pd.DataFrame([{**p, **{f"k_{k}": v for k, v in (p.get("gk") or {}).items()}} for p in P if p["pos"]]); a = a[a.gp > 0].copy(); a.index = a.id.astype(str); a["id"] = a.index
    a["p"] = a.pos; tg = a.groupby("t").gp.max(); T = a.t.map(tg); a["g2"] = 0; a["sh"] = a.sog; a["gb"] = a.lb; a["pen"] = a.pim / 2; a["o"] = a.pts; rows = []; pos = [["F", "Forwards"], ["T", "Transition"], ["D", "Defense"], ["G", "Goalies"]]
    for c in ("k_sv", "k_ga", "k_secs", "k_w", "k_l"):
        if c not in a: a[c] = np.nan
    ga = a.groupby("t").k_ga.sum() / tg
    for p, _ in pos:
        q = a[a.p == p].copy(); t = T[q.index]; R = q.gp >= np.maximum(.45 * t, 2)
        if p == "F": put(rows, q, offense(q, R, t, k=4), R, q.gp > 0, p, lambda x: [i0(x.g), i0(x.a), i0(x.pts), i0(x.sog), pct(x.g / x.sog) if x.sog else "—", i0(x.lb), i0(x.to)])
        elif p == "G":
            q["sv"], q["ga"] = q.k_sv.fillna(0), q.k_ga.fillna(0); q["o"] = q.sv; mn = q.k_secs.fillna(0) / 60; R = mn >= 20 * t; q["gp"] = q.k_gp.fillna(0); q["gaa"] = 60 * q.ga / mn.clip(lower=1); put(rows, q, goalie(q, R, t), R, mn > 0, p, lambda x: [f"{i0(x.k_w)}-{i0(x.k_l)}", i0(x.sv), pct(x.sv / max(x.sv + x.ga, 1)), f"{x.gaa:.2f}"])
        else:
            val = q.ct + .8 * q.blk + .3 * q.lb - .35 * q.to + (.6 if p == "D" else .75) * q.pts - .06 * q.pim; g = grade(q, R, [(.5, shrink(val / q.gp, q.gp, 4, R)), (.3, val / t), (.2, -q.t.map(ga))], 23); put(rows, q, g, R, q.gp > 0, p, lambda x: [i0(x.ct), i0(x.blk), i0(x.lb), i0(x.g), i0(x.a), i0(x.to)])
    D = ["CT", "BLK", "LB", "G", "A", "TO"]; O = ["G", "A", "PTS", "SOG", "SH%", "LB", "TO"]
    return out("nll", label, label, pos, dict(F=O, T=D, D=D, G=["W-L", "SV", "SV%", "GAA"]), rows, "Defenders on caused turnovers, blocks, loose balls and goals their team allows, so treat those as rougher.")

norm = lambda s: re.sub(r"[^a-z]", "", s.lower())
def first_last(s): return " ".join(reversed([x.strip() for x in s.split(",", 1)])) if "," in s else s.strip()

def neat(n):
    """The NCAA's "Cj Kirst" and "Logan Mcnaney" as people write them."""
    n = re.sub(r"\b(Mc|O['’])([a-z])", lambda m: m[1] + m[2].upper(), n); return re.sub(r"^([B-DF-HJ-NP-TV-Z][b-df-hj-np-tv-z])(?= )", lambda m: m[1].upper(), n)

def clax(y):
    s = json.load(open(f"{DATA}/clax/ncaa-{y}.json")); S = [g for g in s["games"] if g[2] == "final" and g[4] is not None]; tm = s["teams"]; L = []
    t = {x: i for i, x in enumerate(sorted({g[3] for g in S} | {g[6] for g in S}))}
    if len(S) < 100: return None
    # home side is index 3, away side index 6
    A = np.eye(len(t)) * 1.0; b = np.zeros(len(t)); op = {k: [] for k in t}; tg = {k: 0 for k in t}; ga = {k: 0 for k in t}
    for g in S:
        i, j = t[g[3]], t[g[6]]; m = float(np.clip(g[4] - g[7], -12, 12)) - .6; A[i, i] += 1; A[j, j] += 1; A[i, j] -= 1; A[j, i] -= 1; b[i] += m; b[j] -= m; op[g[3]].append(g[6]); op[g[6]].append(g[3])
    r = np.linalg.solve(A, b); sos = {k: float(np.mean([r[t[o]] for o in v])) for k, v in op.items()}
    for g in S:
        try: f = json.load(open(f"{DATA}/clax/pbp/{y}/{g[0]}.json"))
        except FileNotFoundError: continue
        if not f.get("box"): continue
        fo = {}; side = {0: g[6], 1: g[3]}; ros = {0: {norm(p[1]) for p in f["box"]["away"]["players"]}, 1: {norm(p[1]) for p in f["box"]["home"]["players"]}}
        for pl in f.get("plays") or []:
            m = re.match(r"^Faceoff (.+?) vs (.+?) won by", pl[3] or "", re.I)
            if m and pl[2] in (0, 1):
                n = [norm(first_last(x)) for x in m.groups()]; w = next((x for x in n if x in ros[pl[2]]), None)
                if w: l = n[1] if n[0] == w else n[0]; fo.setdefault((pl[2], w), [0, 0])[0] += 1; fo.setdefault((1 - pl[2], l), [0, 0])[1] += 1
        for k, sd in ((0, "away"), (1, "home")):
            tg[side[k]] += 1; ga[side[k]] += g[4] if k == 0 else g[7]; gk = {norm(x[1]): x for x in f["box"][sd]["goalies"]}
            for p in f["box"][sd]["players"]:
                w, lo = fo.get((k, norm(p[1])), (0, 0)); z_ = gk.pop(norm(p[1]), None); q = [num(x) if x is not None else 0 for x in p[2:11]]
                L.append((side[k], slug(p[1]), p[1], g[1], q[0], q[1], q[2], q[4], q[5], q[6], q[7], w, w + lo, (z_[2] or 0) if z_ else 0, (z_[4] or 0) if z_ else 0, (z_[3] or 0) if z_ else 0, 1 if len(p) > 13 and p[13] else 0))
            for x in gk.values(): L.append((side[k], slug(x[1]), x[1], g[1], 0, 0, 0, 0, 0, 0, 0, 0, 0, x[2] or 0, x[4] or 0, x[3] or 0, 1))
    d = pd.DataFrame(L, columns="t sl n date g a sh gb to ct pen fow fot min sv ga st".split())
    for c in d.columns[4:]: d[c] = num(d[c]).fillna(0)
    d = d[(d.sl != "team") & (d.sl != "")]
    a = d.groupby(["t", "sl"]).agg(n=("n", "last"), gp=("date", "nunique"), st=("st", "sum"), **{c: (c, "sum") for c in "g a sh gb to ct pen fow fot min sv ga".split()}).reset_index(); a["id"] = a.t + "/" + a.sl; a["n"] = a.n.map(neat); a["g2"] = 0; a["o"] = a.g + a.a
    T = a.t.map(tg).clip(lower=1); so = a.t.map(sos); tga = a.t.map(ga) / T; off = (a.sh + a.a) / a.gp
    # no positions in the box scores: read the job from what he did
    a["p"] = np.where((a.sv + a.ga >= 5) | (a["min"] >= 30), "G", np.where((a.fot >= 3 * T) | ((a.fot >= 3 * a.gp) & (a.fot >= 12)), "FO", np.where(off >= 1.6, "O", "D"))); rows = []
    # someone who took shots without playing defense, but few of them, is an offensive reserve
    a.loc[(a.p == "D") & (off >= .8) & (a.ct + .3 * a.gb < .5 * off * a.gp), "p"] = "O"
    for p in ("O", "D", "FO", "G"):
        q = a[a.p == p].copy(); t_, z_ = T[q.index], so[q.index]
        if p == "O": R = (q.gp >= .5 * t_) & (q.sh + q.a >= 2.5 * t_); g = offense(q, R, t_, .18 * z_); sw = R | (q.gp >= .3 * t_); v = lambda x: [i0(x.g), i0(x.a), i0(x.o), i0(x.sh), pct(x.g / x.sh) if x.sh else "—", i0(x.gb), i0(x.to)]
        elif p == "D": R = (q.gp >= .6 * t_) & (q.ct + q.gb >= 1.1 * t_); g = defense(q, R, t_, tga[q.index] - .5 * z_, .15 * z_); sw = R | ((q.gp >= .5 * t_) & (q.ct + q.gb >= .7 * t_)); v = lambda x: [i0(x.ct), i0(x.gb), i0(x.to), i0(x.o)]
        elif p == "FO": R = q.fot >= 6 * t_; g = faceoff(q, R, t_, z_); sw = q.fot >= 10; v = lambda x: [i0(x.fow), i0(x.fot), pct(x.fow / x.fot), i0(x.gb), i0(x.o)]
        else: q["o"] = q.sv; R = q.sv + q.ga >= 9 * t_; g = goalie(q, R, t_, z_); sw = q.sv + q.ga >= 10; v = lambda x: [i0(x.sv), i0(x.ga), pct(x.sv / (x.sv + x.ga)), f1(x.sv / x.gp)]
        put(rows, q, g, R, sw, p, v)
    o = out("clax", str(y), str(y), [["O", "Attack and midfield"], ["D", "Defense"], ["FO", "Faceoff"], ["G", "Goalies"]], dict(O=OFF, D=DEF, FO=FO, G=GK), rows, "Adjusted for schedule. NCAA box scores don't list positions, so each player is placed by what he did."); es = json.load(open(f"{ROOT}/src/data/clax/espn-teams.json")); o["teams"] = {k: (es[k][2] if len(es.get(k, [])) > 2 else v[0]) for k, v in tm.items() if k in t}; return o

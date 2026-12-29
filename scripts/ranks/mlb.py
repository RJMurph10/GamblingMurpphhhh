"""MLB grades from Retrosheet play-by-play (regular season). Run by hand once Retrosheet posts a season; RETRO is the folder of season folders.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties may contact Retrosheet at www.retrosheet.org.

Hitters: runs above average from every trip to the plate and every steal, fixed for the ballpark, plus the usual credit for playing a harder position. Fielding skill is not measured.
Pitchers: strikeouts, walks and homers first, runs allowed second, and how much they pitched. Starters and relievers are graded apart."""
import collections, glob, re, sys
from common import *
RETRO = os.environ.get("RETRO", "/home/claude/mb/retrosheet/seasons")
POS = [["C", "Catchers"], ["1B", "First basemen"], ["2B", "Second basemen"], ["3B", "Third basemen"], ["SS", "Shortstops"], ["OF", "Outfielders"], ["DH", "Designated hitters"], ["SP", "Starters"], ["RP", "Relievers"]]
FP = {2: "C", 3: "1B", 4: "2B", 5: "3B", 6: "SS", 7: "OF", 8: "OF", 9: "OF", 10: "DH"}
ADJ = {2: 12.5, 3: -12.5, 4: 2.5, 5: 2.5, 6: 7.5, 7: -7.5, 8: 2.5, 9: -7.5, 10: -17.5}  # runs per 162 games, the standard scale
W = {"BB": .69, "IBB": .55, "HBP": .72, "1B": .88, "2B": 1.25, "3B": 1.58, "HR": 2.03}
BAT = ["AVG", "HR", "RBI", "SB", "OPS", "wOBA"]; PIT = ["W-L", "ERA", "IP", "K", "BB", "WHIP"]; REL = ["ERA", "SV", "IP", "K", "BB", "WHIP"]
ESPN = dict(ANA="LAA", CHA="CHW", CHN="CHC", KCA="KC", LAN="LAD", NYA="NYY", NYN="NYM", SDN="SD", SFN="SF", SLN="STL", TBA="TB", WAS="WSH")
NON = re.compile(r"^(SB|CS|PO|POCS|WP|PB|BK|DI|OA|NP|FLE|OBS)")

def outcome(ev):
    e = ev.split("/")[0].split(".")[0]
    if NON.match(e): return None
    if e[0] == "K": return "K"
    if e == "I" or e.startswith(("I+", "IW")): return "IBB"
    if e[0] == "W": return "BB"
    if e.startswith("HP"): return "HBP"
    if e[0] in "HDTS": return {"H": "HR", "D": "2B", "T": "3B", "S": "1B"}[e[0]]
    return {"E": "ROE", "C": "CI"}.get(e[0], "FC" if e.startswith("FC") else "OUT")

def play(ev, base, bat):
    """One play: moves the runners, returns (outs, runs in, who stole, who was caught)."""
    ev = re.sub(r"[!#?]", "", ev); b, _, adv = ev.partition("."); main = b.split("/")[0]; o = outcome(ev); new = dict(base); gone = set(); outs = runs = 0; sb, cs = [], []
    ex = {a[0]: a for a in adv.split(";") if a}  # B, 1, 2, 3
    def safe(a): return bool(re.search(r"\(\d*E\d", a))
    for e in re.findall(r"SB([23H])", main):
        fr = {"2": 1, "3": 2, "H": 3}[e]; q = base.get(fr)
        if q: sb.append(q)
        if str(fr) not in ex and q:
            new.pop(fr, None)
            if e == "H": runs += 1
            else: gone.add((int(e), q))
    for k, e, t in re.findall(r"(POCS|CS)([23H])(\([^)]*\))?", main):
        fr = {"2": 1, "3": 2, "H": 3}[e]; q = base.get(fr); err = "E" in (t or "")
        if q: cs.append(q)
        if err:
            if str(fr) not in ex and q: new.pop(fr, None); (gone.add((int(e), q)) if e != "H" else None)
        else: outs += 1; new.pop(fr, None)
    for e, t in re.findall(r"PO([123])(\([^)]*\))?", main):
        if "E" not in (t or ""): outs += 1; new.pop(int(e), None)
    dest = {"BB": 1, "IBB": 1, "HBP": 1, "1B": 1, "ROE": 1, "CI": 1, "FC": 1, "2B": 2, "3B": 3, "HR": 4}.get(o)
    if o == "K" and "B" not in ex: outs += 1
    if o == "K" and "B" in ex and "X" in ex["B"][:3] and not safe(ex["B"]): pass  # counted below
    if o == "OUT":
        par = re.findall(r"\(([B123])\)", main); br = "B" in par
        for x in par:
            outs += 1
            if x != "B": new.pop(int(x), None)
        last = not main.endswith(")")
        if (last and "E" not in main) and not br and "B" not in ex: outs += 1
        elif (not last and not br) or "E" in main: dest = 1
    for f, a in ex.items():
        q = bat if f == "B" else base.get(int(f)); t = a[2:3]
        if f != "B": new.pop(int(f), None)
        if a[1:2] == "X" and not safe(a): outs += 1; dest = None if f == "B" else dest
        elif t == "H": runs += 1; dest = None if f == "B" else dest
        elif t in "123" and q:
            gone.add((int(t), q)); dest = None if f == "B" else dest
    if dest == 4: runs += 1
    elif dest and "B" not in ex: gone.add((dest, bat))
    for t, q in gone: new[t] = q
    base.clear(); base.update(new); return outs, runs, sb, cs

def season(y):
    H = collections.defaultdict(collections.Counter); P = collections.defaultdict(collections.Counter); nm = {}; tm = {}; pk = collections.defaultdict(lambda: [0, 0.0]); games = collections.Counter(); order = []; chk = collections.Counter()
    fs = glob.glob(f"{RETRO}/{y}/{y}???.EV[AN]"); cur = None
    for f in sorted(fs):
        G = []; g = None
        for line in open(f, encoding="latin-1"):
            p = line.rstrip("\n").split(",")
            if p[0] == "id": g = []; G.append(g)
            g.append(p)
        order += G
    def date(g): return next((p[2] for p in g if p[0] == "info" and p[1] == "date"), "")
    for g in sorted(order, key=date):
        inf = {p[1]: p[2] for p in g if p[0] == "info"}
        if inf.get("gametype", "regular") != "regular": continue
        T = {0: inf["visteam"], 1: inf["hometeam"]}; games[T[0]] += 1; games[T[1]] += 1; pit = {}; at = {}; base = {}; half = None; o3 = 0; seen = set()
        for p in g:
            if p[0] in ("start", "sub"):
                s = int(p[3]); nm[p[1]] = p[2].strip('"'); tm[p[1]] = T[s]; pos = int(p[5])
                if pos == 1:
                    pit[s] = p[1]; q = P[p[1]]; q["g"] += 1; q["gs"] += p[0] == "start"
                if pos <= 10 and pos != 1:
                    at[p[1]] = pos
                    if p[0] == "start": H[p[1]][f"p{pos}"] += 1
                elif p[1] not in at: at[p[1]] = pos
                if p[1] not in seen and int(p[4]) > 0: seen.add(p[1]); H[p[1]]["g"] += 1
            elif p[0] == "radj": base[int(p[2])] = p[1]
            elif p[0] == "play":
                s = int(p[2]); h = (p[1], s)
                if h != half: base = {k: v for k, v in base.items() if half and p[1] != half[0] and int(p[1]) > 9 and False}; half = h; o3 = 0
                if p[6].startswith("NP"): continue
                q = P[pit[1 - s]]; b = H[p[3]]; o = outcome(p[6]); outs, runs, sb, cs = play(p[6], base, p[3]); q["o"] += outs; q["r"] += runs; o3 += outs; chk["runs"] += runs
                for x in sb: H[x]["sb"] += 1
                for x in cs: H[x]["cs"] += 1
                if o:
                    b["pa"] += 1; q["bf"] += 1; b[o] += 1; q[o] += 1; mods = p[6].split(".")[0].split("/")[1:]; sf = any(m.startswith("SF") for m in mods); sh = any(m.startswith("SH") for m in mods); b["sf"] += sf; b["sh"] += sh
                    rb = runs - len(re.findall(r"-H(?:\([^)]*\))*\((?:NR|NORBI)\)", p[6])); rb = 0 if any("GDP" in m for m in mods) else rb
                    if o == "ROE" : rb = len(re.findall(r"-H[^;]*\(RBI\)", p[6]))
                    b["rbi"] += max(rb, 0); v = W.get(o, .9 if o == "ROE" and False else 0); pk[(T[1], 1)][0] += 1; pk[(T[1], 1)][1] += v; 
                    for t in (T[0],): pk[(t, 0)][0] += 1; pk[(t, 0)][1] += v
            elif p[0] == "data" and p[1] == "er": P[p[2]]["er"] += int(p[3])
        for k, c in (("wp", "w"), ("lp", "l"), ("save", "sv")):
            if inf.get(k): P[inf[k]][c] += 1
    return H, P, nm, tm, pk, games, chk

def build(y, now=None):
    H, P, nm, tm, pk, games, chk = season(y)
    if not H: return []
    # ballpark: trips to the plate in his home park against the same club's road games, pulled 60% toward neutral
    pf = {t: 1 + .4 * (pk[(t, 1)][1] / pk[(t, 1)][0] / (pk[(t, 0)][1] / pk[(t, 0)][0]) - 1) for t in games}
    h = pd.DataFrame.from_dict(H, orient="index").fillna(0)
    for c in ("sb", "cs", "sf", "sh", "rbi", "K", "HR", "3B", "2B", "1B", "BB", "IBB", "HBP", "CI", "pa", "g", *[f"p{i}" for i in FP]):
        if c not in h: h[c] = 0
    h = h[h.pa > 0].copy(); h["t"] = h.index.map(tm); h["tg"] = h.t.map(games); h["n"] = h.index.map(nm)
    st = h[[f"p{i}" for i in FP]]; grp = pd.DataFrame({k: sum(st[f"p{i}"] for i in FP if FP[i] == k) for k in dict.fromkeys(FP.values())}); h["p"] = np.where(grp.max(axis=1) > 0, grp.idxmax(axis=1), "OF")
    fld = grp.drop(columns="DH"); two = (h.p == "DH") & (fld.max(axis=1) >= .3 * h.tg); h.loc[two, "p"] = fld.idxmax(axis=1)[two]
    h["ab"] = h.pa - h.BB - h.IBB - h.HBP - h.sf - h.sh - h.CI; h["h"] = h["1B"] + h["2B"] + h["3B"] + h.HR; h["tb"] = h["1B"] + 2 * h["2B"] + 3 * h["3B"] + 4 * h.HR
    den = (h.ab + h.BB + h.sf + h.HBP).clip(lower=1); h["woba"] = sum(w * h[k] for k, w in W.items() if k != "IBB") / den; h["obp"] = (h.h + h.BB + h.IBB + h.HBP) / (den + h.IBB); h["slg"] = h.tb / h.ab.clip(lower=1)
    pit = h.index.isin([k for k, v in P.items() if v["bf"] > 0]) & (h.pa < 100); h = h[~pit]; R = h.pa >= 2.0 * h.tg; lg = np.average(h.woba[R], weights=h.pa[R])
    adj = sum(h[f"p{i}"] * ADJ[i] for i in FP) / 162; ef = shrink(h.woba / h.t.map(pf), h.pa, 220, R); h["runs"] = (ef - lg) / 1.2 * h.pa + .2 * h.sb - .42 * h.cs
    Rh = R; rows = []; both = {}
    a = pd.DataFrame.from_dict(P, orient="index").fillna(0)
    for c in ("w", "l", "sv", "er", "HBP", "IBB", "BB", "K", "HR", "1B", "2B", "3B"):
        if c not in a: a[c] = 0
    a["pos"] = [1 if (H[i]["pa"] >= 100) else 0 for i in a.index]; a["ip"] = a.o / 3; a = a[(a.ip > 0) & ~((a.pos == 0) & (a.ip < 5))].copy(); a["t"] = a.index.map(tm); a["tg"] = a.t.map(games); a["n"] = a.index.map(nm); a["bb"] = a.BB + a.IBB; a["sp"] = a.gs >= .5 * a.g; a["pf"] = a.t.map(pf)
    for p in ("SP", "RP"):
        q = a[a.sp == (p == "SP")].copy(); R = q.ip >= (.55 if p == "SP" else .24) * q.tg; k = 60 if p == "SP" else 35
        fip = shrink((13 * q.HR / q.pf + 3 * (q.bb + q.HBP) - 2 * q.K) / q.ip, q.ip, k, R); ra = shrink(9 * q.r / q.ip / q.pf ** 2, q.ip, k * 1.6, R); L = np.average(9 * q.r[R] / q.ip[R], weights=q.ip[R]); F = np.average(fip[R], weights=q.ip[R])
        blend = .6 * (fip - F) + .4 * (ra - L); val = (1.1 - blend) * q.ip / 9 / q.tg
        both.update(((1.1 - blend) * q.ip / 9)[q.ip >= 20].clip(lower=0).to_dict())  # over a fill-in starter, as in the pitchers' own grade
        g = grade(q, R, [(.5, -blend), (.5, val)], 27 if p == "SP" else 22); whip = (q.bb + q["1B"] + q["2B"] + q["3B"] + q.HR) / q.ip; ip = [f"{int(o // 3)}.{int(o % 3)}" for o in q.o]
        for (i, x), wh, inn in zip(q.iterrows(), whip, ip):
            if not (R[i] or x.ip >= 15): continue
            e = f"{9 * x.er / x.ip:.2f}"; rows.append(dict(id=i, n=x.n, t=ESPN.get(x.t, x.t), p=p, g=g[i] if R[i] else None, o=x.ip, gp=x.g, v=[f"{x.w:.0f}-{x.l:.0f}", e, inn, f0(x.K), f0(x.bb), f"{wh:.2f}"] if p == "SP" else [e, f0(x.sv), inn, f0(x.K), f0(x.bb), f"{wh:.2f}"]))
    # a two-way player's hitting row counts the runs he saved on the mound too
    R = Rh; h["runs"] += pd.Series({i: both.get(i, 0) if R[i] else 0 for i in h.index})
    ef = ef + 1.2 * pd.Series({i: both.get(i, 0) if R[i] else 0 for i in h.index}) / h.pa.clip(lower=1)
    g = grade(h, R, [(.60, (h.runs + adj) / h.tg), (.40, ef + (adj / h.pa.clip(lower=1)) * 1.2)]); show = R | (h.pa >= 60)
    dec = lambda v: f"{v:.3f}".lstrip("0") if v < 1 else f"{v:.3f}"
    for i, q in h[show].iterrows(): rows.append(dict(id=i, n=q.n, t=ESPN.get(q.t, q.t), p=q.p, g=g[i] if R[i] else None, o=q.pa, gp=q.g, v=[dec(q.h / max(q.ab, 1)), f0(q.HR), f0(q.rbi), f0(q.sb), dec(q.obp + q.slg), dec(q.woba)]))
    return rows

def files(y, now=None):
    r = build(y); return out("mlb", str(y), str(y), POS, {**{p: BAT for p, _ in POS[:7]}, "SP": PIT, "RP": REL}, r, "Regular season. Hitters on runs created, adjusted for ballpark and position (fielding skill isn't measured), and a two-way player's hitting row counts his pitching; pitchers on strikeouts, walks, homers, runs and innings.") if r else None

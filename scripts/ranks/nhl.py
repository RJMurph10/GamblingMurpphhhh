"""NHL grades from box scores (sportsdataverse/fastRhockey, CC BY 4.0). Forwards are split into centers and wings; goalies on saves above expected by game strength."""
from common import *
S = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
POS = [["C", "Centers"], ["W", "Wings"], ["D", "Defensemen"], ["G", "Goalies"]]
SK = ["G", "A", "PTS", "+/-", "SOG", "BLK", "TOI"]; GK = ["W", "SV%", "GAA", "GSAA", "SV", "GS"]

def load(y, now):
    p = fetch(f"{S}/nhl_player_boxscores/player_box_{y}.parquet", f"nhl_{y}.pq", y == now)
    if not p: return None, None
    d = pd.read_parquet(p); d = d[d.game_id.astype(str).str[4:6] == "02"].drop_duplicates(["game_id", "player_id"]).copy()
    t = d.toi.fillna("0:00").astype(str).str.split(":", expand=True); d["min"] = num(t[0]) + num(t[1]) / 60
    r = fetch(f"{S}/nhl_rosters/rosters_{y}.parquet", f"nhlr_{y}.pq", y == now); nm = {}
    if r: q = pd.read_parquet(r); nm = dict(zip(q.player_id.astype(int), q.full_name))
    d["pid"] = d.player_id.astype(int); d["name"] = [nm.get(i, n) for i, n in zip(d.pid, d.player_name)]
    return d, nm

def build(y, now):
    d, _ = load(y, now)
    if d is None or d.empty: return []
    tg = d.groupby("team_abbrev").game_id.nunique(); rows = []; d = d.sort_values("game_date")
    s = d[d.position.isin(["C", "L", "R", "D"]) & (d["min"] > 0)]
    # goals for minus against while on the ice, next to his team's
    a = s.groupby("pid").agg(n=("name", "last"), t=("team_abbrev", "last"), pos=("position", lambda q: q.mode().iloc[0]), gp=("game_id", "nunique"), m=("min", "sum"), g=("goals", "sum"), a=("assists", "sum"), pm=("plus_minus", "sum"), sh=("shots_on_goal", "sum"), bl=("blocked_shots", "sum"), tk=("takeaways", "sum"), gv=("giveaways", "sum"), ht=("hits", "sum"), pen=("pim", "sum"))
    tp = s.groupby("team_abbrev").agg(pm=("plus_minus", "sum"), m=("min", "sum")); a["rel"] = a.pm - .7 * a.m * a.t.map(tp.pm / tp.m)
    a["tg"] = a.t.map(tg); a["p"] = a.pos.replace({"L": "W", "R": "W"}); reg = (a.gp >= .4 * a.tg) & (a.m / a.gp >= np.where(a.p == "D", 14, 11.5)); a["pts"] = a.g + .7 * a.a; g = pd.Series(np.nan, a.index)
    for ps in (["C", "W"], ["D"]):
        m = a.p.isin(ps); q, R = a[m], reg[m]
        if R.sum() < 20: continue
        r = lambda c, k: shrink(60 * q[c] / q.m, q.m, k, R)
        pt = q.pts / q.tg; sh = r("sh", 200); toi = shrink(q.m / q.gp, q.gp, 5, R); rel = r("rel", 900); poss = shrink(60 * (q.tk - .5 * q.gv) / q.m, q.m, 400, R); bl = r("bl", 300)
        g[m] = grade(q, R, [(.26, r("pts", 350)), (.30, pt), (.12, sh), (.15, toi), (.12, rel), (.05, poss)] if ps[0] == "C" else [(.20, r("pts", 500)), (.22, pt), (.06, sh), (.27, toi), (.17, rel), (.04, poss), (.04, bl)])
    show = reg | (a.gp >= .15 * a.tg)
    for i, q in a[show].iterrows(): rows.append(dict(id=str(i), n=q.n, t=q.t, p=q.p, g=g[i] if reg[i] and g[i] == g[i] else None, o=q.pts, gp=q.gp, v=[f0(q.g), f0(q.a), f0(q.g + q.a), sgn(q.pm, 0), f0(q.sh), f0(q.bl), f1(q.m / q.gp)]))
    k = d[(d.shots_against > 0) & (d["min"] > 0)].copy()
    ex = 0
    for c in ("even_strength", "power_play", "shorthanded"):
        n = num(k[f"{c}_shots_against"].astype(str).str.split("/").str[1]).fillna(0); ga = num(k[f"{c}_goals_against"]).fillna(0); ex = ex + n * ga.sum() / max(n.sum(), 1)
    k["ex"] = ex; k["st"] = k["min"] >= 30; k["w"] = k.decision == "W"
    b = k.groupby("pid").agg(n=("name", "last"), t=("team_abbrev", "last"), gp=("game_id", "nunique"), gs=("st", "sum"), m=("min", "sum"), sa=("shots_against", "sum"), ga=("goals_against", "sum"), ex=("ex", "sum"), w=("w", "sum")); b["tg"] = b.t.map(tg); b["gsaa"] = b.ex - b.ga
    R = b.gs >= .25 * b.tg
    if R.sum() >= 15:
        b["g"] = grade(b, R, [(.45, shrink(b.gsaa / b.sa, b.sa, 600, R)), (.40, b.gsaa / b.tg), (.15, b.gs / b.tg)])
    else: b["g"] = np.nan
    for i, q in b.iterrows(): rows.append(dict(id=str(i), n=q.n, t=q.t, p="G", g=q.g if R[i] and q.g == q.g else None, o=q.gs, gp=q.gp, v=[f0(q.w), f"{1 - q.ga / q.sa:.3f}".lstrip("0"), f"{60 * q.ga / q.m:.2f}", sgn(q.gsaa), f0(q.sa - q.ga), f0(q.gs)]))
    return rows

def files(y, now):
    r = build(y, now)
    return out("nhl", str(y), f"{y - 1}-{str(y)[2:]}", POS, {"C": SK, "W": SK, "D": SK, "G": GK}, r, "Regular season. Skaters on scoring, shots, ice time and plus-minus next to their team's; goalies on goals saved above average.") if r else None

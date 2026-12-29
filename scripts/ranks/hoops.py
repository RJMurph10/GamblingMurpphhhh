"""Basketball grades (NBA, WNBA, men's and women's college) from ESPN box scores (sportsdataverse).

Impact: what each box score stat was worth to the scoreboard while a player was on the court, fitted once on NBA and WNBA plus-minus
(`fit_hoops.py` -> hoops_weights.json) and used everywhere. A team's players are then scaled to add up to how good the team was against its
schedule, which is what lets a mid-major star be compared with one in the Big 12. The grade is
impact per minute, impact per team game, and some credit for carrying the offense."""
from common import *
S = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
REL = {"nba": "espn_nba_player_boxscores", "wnba": "espn_wnba_player_boxscores", "cbb": "espn_mens_college_basketball_player_boxscores", "wcbb": "espn_womens_college_basketball_player_boxscores"}
MIN = {"nba": 48, "wnba": 40, "cbb": 40, "wcbb": 40}
POS = [["G", "Guards"], ["F", "Forwards"], ["C", "Centers"]]
PM = {"PG": "G", "SG": "G", "SF": "F", "PF": "F"}
COLS = ["PTS", "REB", "AST", "STL", "BLK", "TS%", "MIN"]
FE = ["pts", "fgx", "ftx", "x3", "orb", "drb", "ast", "stl", "blk", "tov", "pf"]
W = f"{os.path.dirname(os.path.abspath(__file__))}/hoops_weights.json"

def load(lg, y, now):
    p = fetch(f"{S}/{REL[lg]}/player_box_{y}.parquet", f"{lg}_{y}.pq", y == now)
    if not p: return None
    d = pd.read_parquet(p); d = d[(num(d.season_type) == 2) | ((num(d.season_type) == 3) & (lg in ("cbb", "wcbb")))].copy()
    ren = dict(points="pts", three_point_field_goals_made="x3", offensive_rebounds="orb", defensive_rebounds="drb", rebounds="reb", assists="ast", steals="stl", blocks="blk", turnovers="tov", fouls="pf", minutes="min", field_goals_made="fgm", field_goals_attempted="fga", free_throws_made="ftm", free_throws_attempted="fta", plus_minus="pm")
    d = d.rename(columns=ren)
    for c in ren.values(): d[c] = num(d[c].astype(str).str.replace("+", "")) if c in d else np.nan
    d["ts_"], d["os_"] = num(d.team_score), num(d.opponent_team_score); d = d[d.athlete_id.notna()]
    d["aid"] = num(d.athlete_id).astype("int64").astype(str); d = d.sort_values("game_date").drop_duplicates(["game_id", "aid"])
    d["fgx"], d["ftx"] = d.fga - d.fgm, d.fta - d.ftm
    # leave out all-star and exhibition teams, and the lower-division schools college teams play once or twice
    n = d.groupby("team_id").game_id.nunique(); ok = n[n >= max(3, n.median() * .4)].index; d = d[d.team_id.isin(ok) & d.opponent_team_id.isin(ok)]
    return d

def srs(d):
    """Average margin adjusted for who they played (ridge-solved), points per game."""
    g = d.groupby(["game_id", "team_id"]).agg(o=("opponent_team_id", "first"), ts=("ts_", "first"), os=("os_", "first"), h=("home_away", "first")).reset_index(); g = g[g.ts.notna() & g.os.notna() & ((g.ts + g.os) > 0)]
    t = {x: i for i, x in enumerate(sorted(set(g.team_id) | set(g.o)))}; n = len(t); A = np.eye(n) * 1.5; b = np.zeros(n)
    m = (g.ts - g.os).clip(-30, 30) - np.where(g.h == "home", 3.0, -3.0) * .9
    for i, j, v in zip(g.team_id.map(t), g.o.map(t), m): A[i, i] += 1; A[i, j] -= 1; b[i] += v
    r = np.linalg.solve(A, b); r -= r.mean(); return {k: r[i] for k, i in t.items()}

def season(lg, y, now, w=None):
    d = load(lg, y, now)
    if d is None or not len(d): return None
    P = d[d["min"].fillna(0) > 0]; tg = P.groupby("team_id").game_id.nunique(); L = MIN[lg]
    a = P.groupby("aid").agg(n=("athlete_display_name", "last"), pos=("athlete_position_abbreviation", "last"), tid=("team_id", "last"), t=("team_abbreviation", "last"), school=("team_location", "last"), full=("team_display_name", "last"), gp=("game_id", "nunique"), **{c: (c, "sum") for c in [*FE, "min", "reb", "fga", "fta", "pm"]})
    a["pos"] = a.pos.replace(PM); a.loc[~a.pos.isin(["G", "F", "C"]), "pos"] = np.where((a.reb + 2 * a.blk)[~a.pos.isin(["G", "F", "C"])] > 2.2 * a.ast[~a.pos.isin(["G", "F", "C"])] + 2 * a.gp[~a.pos.isin(["G", "F", "C"])], "F", "G")
    a["tg"] = a.tid.map(tg); a["mpg"] = a["min"] / a.gp
    # pace: use each team's possessions so fast teams don't inflate their players
    po = P.groupby("team_id").agg(f=("fga", "sum"), ft=("fta", "sum"), tv=("tov", "sum"), o=("orb", "sum"), m=("min", "sum")); po = (po.f + .44 * po.ft + po.tv - po.o) / (po.m / 5)
    a["poss"] = a["min"] * a.tid.map(po)
    a["net"] = a.tid.map(srs(d)); a["tid"] = a.tid.astype(str)
    if w:
        k = 250 * L / 48
        rate = {c: shrink(100 * a[c] / a.poss.clip(lower=1), a["min"], k, a["min"] > 5 * a.tg) for c in FE}
        raw = sum(w[c] * rate[c] for c in FE)
        if lg in ("nba", "wnba"):  # what happened with him on the floor, lightly, and pulled hard toward zero
            rel = 100 * a.pm / a.poss.clip(lower=1) - a.net; raw = raw + .20 * (rel * a["min"] / (a["min"] + 900 * L / 48)).fillna(0)
        a["raw"] = raw; sh = a["min"] / (a.tg * L); tot = (raw * sh).groupby(a.tid).sum(); s5 = sh.groupby(a.tid).sum()
        net = a.net * 100 / (a.tid.map({str(k_): v for k_, v in po.items()}) * L)
        # in college a great team lifts everyone on it, so only 70% of that goes to its players
        a["imp"] = raw + (.7 if lg in ("cbb", "wcbb") else 1.0) * (net - a.tid.map(tot)) / a.tid.map(s5).clip(lower=1)
        a["val"] = (a.imp + 2.0) * sh
    return a

def files(lg, y, now, label):
    a = season(lg, y, now, json.load(open(W)))
    if a is None: return None
    T = a.tg; R = (a["min"] >= .30 * MIN[lg] * T) & (a.gp >= .4 * T)
    if R.sum() < 40: return None
    college = lg in ("cbb", "wcbb"); cap = 6 if college else 3.5
    load = shrink(100 * (a.pts + 1.5 * a.ast) / a.poss.clip(lower=1), a["min"], 250 * MIN[lg] / 48, R)  # carrying the offense
    x = .42 * z(a.imp, R, cap) + .42 * z(a.val, R, cap) + .25 * z(load, R, cap)
    # bigs pile up rebounds and blocks: take away half of what a whole position is ahead by
    for p in ("G", "F", "C"): m = R & (a.pos == p); x[a.pos == p] -= .5 * (x[m].mean() if m.any() else 0)
    # one national pool for college, so the grades spread over more players
    a["g"] = to_grade(z(x, R, cap), scale=3.2 if college else 2.6); a["o"] = x
    ts = a.pts / (2 * (a.fga + .44 * a.fta)).clip(lower=1); show = R | ((a.mpg >= 8) & (a.gp >= 3) if lg in ("nba", "wnba") else (a.mpg >= 15) & (a.gp >= .3 * T))
    rows = [dict(id=i, n=q.n, t=q.tid if lg in ("cbb", "wcbb") else q.t, p=q.pos, g=q.g if R[i] else None, o=q.o, gp=q.gp, v=[f1(q.pts / q.gp), f1(q.reb / q.gp), f1(q.ast / q.gp), f1(q.stl / q.gp), f1(q.blk / q.gp), pct(ts[i]), f1(q.mpg)]) for i, q in a[show].iterrows()]
    note = "Graded on how much each stat helps win, per minute and per game" + (", adjusted for the team's schedule." if lg in ("cbb", "wcbb") else ".")
    o = out(lg, str(y), label, POS, {p: COLS for p, _ in POS}, rows, ("Regular season. " if lg in ("nba", "wnba") else "") + note)
    if lg in ("cbb", "wcbb"): o["teams"] = dict(zip(a.tid, a.school))
    else: o["teams"] = dict(zip(a.t, a.full))
    return o

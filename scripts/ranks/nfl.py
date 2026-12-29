"""NFL grades: nflverse season stats and snap counts, Pro-Football-Reference's advanced defense, rushing and receiving."""
import re
from common import *
N = "https://github.com/nflverse/nflverse-data/releases/download"
POS = [["QB", "Quarterbacks"], ["RB", "Running backs"], ["WR", "Wide receivers"], ["TE", "Tight ends"], ["EDGE", "Edge rushers"], ["DT", "Defensive tackles"], ["LB", "Linebackers"], ["CB", "Cornerbacks"], ["S", "Safeties"], ["K", "Kickers"], ["P", "Punters"]]
COLS = {"QB": ["Pass yds", "TD", "INT", "Clutch", "EPA/play", "Cmp vs exp"], "RB": ["Rush yds", "Yds/att", "Rec yds", "TD", "Yds after contact"], "WR": ["Rec", "Yds", "TD", "Yds/tgt", "Tgt share"], "TE": ["Rec", "Yds", "TD", "Yds/tgt", "Tgt share"],
        "EDGE": ["Sacks", "Pressures", "TFL", "Tackles", "Snaps"], "DT": ["Sacks", "Pressures", "TFL", "Tackles", "Snaps"], "LB": ["Tackles", "TFL", "Sacks", "PD + INT", "Miss %"], "CB": ["Yds/snap allowed", "Rating allowed", "PD", "INT", "Tackles"],
        "S": ["Tackles", "PD", "INT", "Rating allowed", "Miss %"], "K": ["FG", "FG%", "50+", "vs expected", "XP"], "P": ["Punts", "Avg", "Net", "In 20", "TB"]}
MAP = {"FB": "RB", "HB": "RB", "OLB": "EDGE", "DE": "EDGE", "NT": "DT", "DL": "DT", "ILB": "LB", "MLB": "LB", "FS": "S", "SS": "S", "DB": "CB", "PK": "K"}
# league-wide make rates by distance (2018 to 2026), for field goals over expected
FGP = {"0_19": .995, "20_29": .98, "30_39": .94, "40_49": .80, "50_59": .69, "60_": .42}


# Tested on 2018 to 2026 (fit on eight seasons, scored on the ninth): what best tells how a quarterback does in his other games and next year.
# Interceptions and fumbles barely repeat, so they count through EPA only. Clutch gets more than the test alone would give it, on purpose.
QBW = dict(epa=.22, win=.22, success=.18, sacks=.10, run=.10, accuracy=.08, clutch=.10)

def clutch(y, now):
    """From play-by-play: how much each player's dropbacks and runs moved his team's chance to win (all game, and in the fourth quarter and
    overtime of a one-score game), and how good the pass defenses he faced were (EPA a play against average)."""
    p = fetch(f"{N}/pbp/play_by_play_{y}.parquet", f"pbp_{y}.pq", y == now)
    if not p: raise RuntimeError(f"no play-by-play for {y}")
    d = pd.read_parquet(p, columns=["season_type", "game_id", "defteam", "qtr", "qb_kneel", "qb_spike", "passer_player_id", "rusher_player_id", "qb_scramble", "success", "sack", "epa", "wpa", "score_differential", "pass", "rush"])
    d = d[(d.season_type == "REG") & ((d["pass"] == 1) | (d.rush == 1)) & d.wpa.notna() & d.epa.notna() & (d.qb_kneel != 1) & (d.qb_spike != 1)].copy()
    a = d[d["pass"] == 1].groupby("defteam").epa.mean(); d["faced"] = d.defteam.map(a - a.mean()); d["late"] = d.wpa.where((d.qtr >= 4) & (d.score_differential.abs() <= 8), 0.0)
    run = (d["pass"] != 1) | (d.qb_scramble == 1); d["e"] = d.epa - d.faced; d["run"] = d.e.where(run, 0.0); d["one"] = 1; d["db"] = d["pass"]
    return d.assign(q=d.passer_player_id.fillna(d.rusher_player_id)).groupby("q").agg(**{k: (k, "sum") for k in ("one", "db", "e", "wpa", "late", "success", "sack", "run")})

def receiver_help(y, now):
    """How much a quarterback's receivers gave him, in points a play next to the average quarterback. Every throw of this season and the three
    before it is split between the passer (that season), the receiver (whoever threw to him) and the defense, small samples pulled to zero;
    receivers are compared with their own position. On games left out, counting the receiver explains throws better (.077 against .054)."""
    q = []
    for k in range(max(2018, y - 3), y + 1):
        p = fetch(f"{N}/pbp/play_by_play_{k}.parquet", f"pbp_{k}.pq", False)  # clutch() has just refreshed this season's
        d = pd.read_parquet(p, columns=["season_type", "defteam", "passer_player_id", "receiver_player_id", "epa", "pass"]); r = pd.read_csv(fetch(f"{N}/stats_player/stats_player_reg_{k}.csv", f"nfl_{k}.csv", False), usecols=["player_id", "position"]).drop_duplicates("player_id").set_index("player_id").position
        d = d[(d.season_type == "REG") & (d["pass"] == 1) & d.receiver_player_id.notna() & d.passer_player_id.notna() & d.epa.notna()]; pos = d.receiver_player_id.map(r); pos = pos.where(pos.isin(["TE", "RB"]), "WR").mask(pos == "FB", "RB")
        q.append(pd.DataFrame(dict(y=k, Q=d.passer_player_id + f"_{k}", R=d.receiver_player_id, D=d.defteam + str(k), pos=pos, e=d.epa.clip(-4.5, 4.5))))
    q = pd.concat(q, ignore_index=True); q["e"] -= q.groupby("pos").e.transform("mean"); keys = dict(Q=150, R=150, D=300); ix = {k: pd.factorize(q[k]) for k in keys}; fx = {k: np.zeros(len(ix[k][1])) for k in keys}; n = {k: np.bincount(ix[k][0]) for k in keys}
    for _ in range(60):
        for k, lam in keys.items():
            rest = q.e.to_numpy() - sum(fx[j][ix[j][0]] for j in keys if j != k); fx[k] = np.bincount(ix[k][0], rest) / (n[k] + lam)
    t = q[q.y == y].index; got = pd.Series(fx["R"][ix["R"][0][t]]); g = got.groupby(q.Q[t].str[:-5].to_numpy()).agg(["sum", "size"]); lg = g[g["size"] >= 150]; return g["sum"] - g["size"] * lg["sum"].sum() / lg["size"].sum()

def load(y, now):
    F = y == now
    s = pd.read_csv(fetch(f"{N}/stats_player/stats_player_reg_{y}.csv", f"nfl_{y}.csv", F), low_memory=False)
    r = pd.read_csv(fetch(f"{N}/rosters/roster_{y}.csv", f"ros_{y}.csv", F), low_memory=False).dropna(subset=["gsis_id"]).drop_duplicates("gsis_id", keep="last")
    c = pd.read_csv(fetch(f"{N}/snap_counts/snap_counts_{y}.csv", f"snap_{y}.csv", F), low_memory=False); c = c[c.game_type == "REG"]
    tg = c.groupby(["game_id", "team"]).agg(o=("offense_snaps", "max"), d=("defense_snaps", "max"))
    who = c.drop_duplicates(["pfr_player_id", "team"])[["pfr_player_id", "player", "team", "position"]]
    c = c.merge(tg, on=["game_id", "team"]); c = c.groupby("pfr_player_id").agg(osn=("offense_snaps", "sum"), dsn=("defense_snaps", "sum"), oT=("o", "sum"), dT=("d", "sum"), sg=("game_id", "nunique")).reset_index()
    ids = pd.read_csv(fetch(f"{N}/players/players.csv", "players.csv", False), low_memory=False)[["gsis_id", "pfr_id", "espn_id"]].dropna(subset=["gsis_id"]).drop_duplicates("gsis_id")
    r = r[["gsis_id", "depth_chart_position", "team", "espn_id", "full_name"]].merge(ids, on="gsis_id", how="left", suffixes=("", "_p")); r["espn_id"] = r.espn_id.fillna(r.espn_id_p)
    # two players with one name (two Byron Murphys, two Byron Youngs) come without a snap-count id: match on name, team and position
    nk = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$", "", str(n).lower())); ps = lambda q: {"EDGE": "DL", "DT": "DL", "LB": "DL", "CB": "DB", "S": "DB"}.get(MAP.get(q, q), MAP.get(q, q))
    has = set(who.pfr_player_id); taken = set(r.pfr_id.dropna()) & has; look = {}
    for i, n, t, q in who[~who.pfr_player_id.isin(taken)].itertuples(index=False): look.setdefault((nk(n), t, ps(q)), []).append(i)
    every = {(nk(n), t, ps(q)): i for i, n, t, q in who.itertuples(index=False)}
    fix = [None if p in has else look.get((nk(n), t, ps(q)), []) for p, n, t, q in zip(r.pfr_id, r.full_name, r.team, r.depth_chart_position)]
    r["pfr_id"] = [f[0] if f and len(f) == 1 else p for p, f in zip(r.pfr_id, fix)]
    d = s.merge(r, left_on="player_id", right_on="gsis_id", how="left").merge(c, left_on="pfr_id", right_on="pfr_player_id", how="left")
    want = {"def": {"tgt": "x_tgt", "yds": "x_yds", "rat": "x_rat", "prss": "x_prss", "comb": "x_comb", "m_tkl": "x_m_tkl"}, "rush": {"yac_att": "rush_yac_att", "brk_tkl": "rush_brk_tkl"}, "rec": {"drop": "rec_drop"}}
    for k, w in want.items():
        p = pd.read_csv(fetch(f"{N}/pfr_advstats/advstats_season_{k}.csv", f"pfr_{k}.csv", F), low_memory=False); p = p[p.season == y].copy()
        tc = "tm" if "tm" in p else "team"; pc = "pos" if "pos" in p else "position"
        if tc in p and pc in p: p["pfr_id"] = [i if isinstance(i, str) else (every.get((nk(n), t, ps(str(q)))) or i) for i, n, t, q in zip(p.pfr_id, p.player, p[tc], p[pc])]
        p = p.dropna(subset=["pfr_id"]).sort_values("g").drop_duplicates("pfr_id", keep="last")
        d = d.merge(p[["pfr_id", *w]].rename(columns=w), on="pfr_id", how="left")
    d = d.copy(); d["pos"] = d.depth_chart_position.fillna(d.position).replace(MAP)
    return d.drop_duplicates("player_id").copy()

def build(y, now):
    d = load(y, now); T = int(d.games.max()); G = num(d.games).clip(lower=1)
    nums = d.select_dtypes("number").columns; d[nums] = d[nums].astype(float)
    n0 = lambda c: d[c].fillna(0) if c in d else pd.Series(0.0, d.index)
    rows = []
    # a 3-4 outside linebacker who mostly covers belongs with the linebackers, and the reverse
    pr = n0("x_prss") / n0("dsn").clip(lower=1)
    d.loc[(d.pos == "EDGE") & (n0("dsn") >= 150) & (pr < .02) & (n0("x_tgt") >= 15), "pos"] = "LB"
    d.loc[(d.pos == "LB") & (n0("dsn") >= 150) & (pr > .055), "pos"] = "EDGE"
    fit = {}
    def do(p, ref, parts, vals, spread=27, show=None):
        m = d.pos == p; g = grade(d[m], ref[m], [(w, v[m]) for w, v in parts], spread); fit[p] = g
        for i in d.index[m & (show if show is not None else ref)]:
            q = d.loc[i]; rows.append(dict(id=str(int(q.espn_id)) if q.espn_id == q.espn_id else "", n=q.player_display_name, t=q.recent_team, p=p, g=g[i] if ref[i] else None, gp=q.games, v=vals(q), gsis=q.player_id))
    is_ = lambda p: d.pos == p
    # quarterbacks
    db = n0("attempts") + n0("sacks_suffered"); pl = db + n0("carries"); epa = n0("passing_epa") + n0("rushing_epa"); R = is_("QB") & (pl >= 12 * T)
    c = clutch(y, now).reindex(d.player_id).fillna(0).set_axis(d.index); late, one = c.late, c.one.clip(lower=1)
    # what better or worse receivers were worth a play, taken out of everything they touch (the rates: how each stat moves with points a play)
    h = receiver_help(y, now).reindex(d.player_id).fillna(0).set_axis(d.index) / one; sh = lambda t: shrink(t / one, c.one, 150, R)
    v = dict(epa=sh(c.e) - h, win=sh(c.wpa) - .029 * h, success=sh(c.success) - .38 * h, sacks=-shrink(c.sack / c.db.clip(lower=1), c.db, 150, R), run=sh(c.run), accuracy=shrink(d.passing_cpoe, n0("attempts"), 150, R), clutch=late / G - .27 * h)
    do("QB", R, [(w, v[k]) for k, w in QBW.items()],
       lambda q: [f0(q.passing_yards), f0(q.passing_tds), f0(q.passing_interceptions), sgn(late[q.name], 2), sgn((q.passing_epa + (q.rushing_epa if q.rushing_epa == q.rushing_epa else 0)) / max(q.attempts + q.sacks_suffered + q.carries, 1), 2), sgn(q.passing_cpoe)], show=is_("QB") & (pl >= 20))
    # running backs
    car, tch = n0("carries"), n0("carries") + n0("targets"); R = is_("RB") & (tch >= 7 * T * .5); scr = n0("rushing_yards") + n0("receiving_yards")
    do("RB", R, [(.28, scr / G), (.15, shrink(n0("rushing_epa") / car.clip(lower=1), car, 60, R)), (.17, shrink(d.rush_yac_att, car, 60, R)), (.08, shrink(n0("rush_brk_tkl") / car.clip(lower=1), car, 60, R)), (.12, n0("receiving_epa") / G), (.10, shrink((n0("rushing_first_downs") + n0("receiving_first_downs")) / tch.clip(lower=1), tch, 60, R)), (.10, (n0("rushing_tds") + n0("receiving_tds")) / G)],
       lambda q: [f0(q.rushing_yards), f1(q.rushing_yards / q.carries if q.carries else None), f0(q.receiving_yards), f0(q.rushing_tds + q.receiving_tds), f1(q.rush_yac_att)], show=is_("RB") & (tch >= 10))
    # receivers and tight ends
    tgt = n0("targets")
    for p, need in (("WR", 4), ("TE", 2.5)):
        R = is_(p) & (tgt >= need * T * .5); os_ = n0("osn") / n0("sg").clip(lower=1)
        do(p, R, [(.28, n0("receiving_yards") / G), (.20, n0("receiving_epa") / G), (.14, n0("target_share")), (.14, shrink(n0("receiving_yards") / tgt.clip(lower=1), tgt, 40, R)), (.10, n0("receiving_first_downs") / G), (.08, n0("receiving_tds") / G), (-.06, shrink(n0("rec_drop") / tgt.clip(lower=1), tgt, 40, R))],
           lambda q: [f0(q.receptions), f0(q.receiving_yards), f0(q.receiving_tds), f1(q.receiving_yards / q.targets if q.targets else None), pct(q.target_share)], show=is_(p) & (tgt >= 8))
    # defense: half production per snap, half production per team game, so a part-timer can't outrank a star who never leaves the field
    sn = n0("dsn"); per = lambda x, R: z(shrink(x / sn.clip(lower=1), sn, 250, R), R) + z(x / T, R); share = sn / n0("dT").clip(lower=1); Dq = lambda p, a: is_(p) & (sn >= a * 65 * T * .5)
    tk = n0("def_tackles_solo") + .5 * n0("def_tackle_assists") + .5 * n0("def_tackles_with_assist"); allt = n0("def_tackles_solo") + n0("def_tackles_with_assist") + n0("def_tackle_assists"); hav = n0("def_interceptions") * 2 + n0("def_pass_defended")
    miss = shrink(n0("x_m_tkl") / (n0("x_comb") + n0("x_m_tkl")).clip(lower=1), n0("x_comb") + n0("x_m_tkl"), 25, sn > 200)
    vis = lambda p: is_(p) & (sn >= 60)
    for p, a in (("EDGE", .4), ("DT", .35)):
        R = Dq(p, a)
        W = dict(prss=.36, sack=.22, hit=.10, tfl=.12, tk=.06, ff=.06, share=.08) if p == "EDGE" else dict(prss=.32, sack=.18, hit=.10, tfl=.17, tk=.11, ff=.02, share=.10)
        do(p, R, [(W["prss"], per(n0("x_prss"), R)), (W["sack"], per(n0("def_sacks"), R)), (W["hit"], per(n0("def_qb_hits"), R)), (W["tfl"], per(n0("def_tackles_for_loss"), R)), (W["tk"], per(tk, R)), (W["ff"], per(n0("def_fumbles_forced"), R)), (W["share"], share)],
           lambda q: [f1(q.def_sacks), f0(q.x_prss), f0(q.def_tackles_for_loss), f0(allt[q.name]), f0(q.dsn)], show=vis(p))
    cov = shrink(n0("x_yds") / sn.clip(lower=1), sn, 200, sn > 250); rat = shrink(d.x_rat, n0("x_tgt"), 25, n0("x_tgt") > 20)
    ms = lambda q: pct(q.x_m_tkl / (q.x_comb + q.x_m_tkl)) if (q.x_comb or 0) + (q.x_m_tkl or 0) > 0 else "—"
    R = Dq("LB", .4)
    do("LB", R, [(.22, per(tk, R)), (.13, per(n0("def_tackles_for_loss"), R)), (.13, per(n0("x_prss") + 2 * n0("def_sacks"), R)), (.17, per(hav, R)), (-.13, rat), (-.12, miss), (.10, share)],
       lambda q: [f0(allt[q.name]), f0(q.def_tackles_for_loss), f1(q.def_sacks), f0(q.def_pass_defended + q.def_interceptions), ms(q)], show=vis("LB"))
    R = Dq("CB", .45)
    do("CB", R, [(-.27, cov), (-.20, rat), (.20, per(n0("def_pass_defended"), R)), (.13, per(n0("def_interceptions"), R)), (.05, per(tk, R)), (-.05, miss), (.10, share)],
       lambda q: [f"{q.x_yds / q.dsn:.2f}" if q.dsn and q.x_yds == q.x_yds else "—", f1(q.x_rat), f0(q.def_pass_defended), f0(q.def_interceptions), f0(allt[q.name])], show=vis("CB"))
    R = Dq("S", .5)
    do("S", R, [(-.15, cov), (-.15, rat), (.15, per(n0("def_pass_defended"), R)), (.15, per(n0("def_interceptions"), R)), (.14, per(tk, R)), (.08, per(n0("def_tackles_for_loss") + n0("def_sacks") + n0("def_fumbles_forced"), R)), (-.10, miss), (.08, share)],
       lambda q: [f0(allt[q.name]), f0(q.def_pass_defended), f0(q.def_interceptions), f1(q.x_rat), ms(q)], show=vis("S"))
    # specialists: less spread, since one kicker is worth less over another than one quarterback is
    att = n0("fg_att"); ex = sum((n0(f"fg_made_{b}") + n0(f"fg_missed_{b}")) * p for b, p in FGP.items()); foe = 3 * (n0("fg_made") - ex) + (n0("pat_made") - .95 * n0("pat_att")); R = is_("K") & (att >= T * .8)
    long_ = n0("fg_made_50_59") + n0("fg_made_60_"); d["_foe"] = foe; d["_l"] = long_
    do("K", R, [(.75, shrink(foe / att.clip(lower=1), att, 12, R)), (.25, long_ / G)], lambda q: [f"{q.fg_made:.0f}-{q.fg_att:.0f}", pct(q.fg_made / q.fg_att if q.fg_att else None), f0(q._l), sgn(q._foe) + " pts", f"{q.pat_made:.0f}-{q.pat_att:.0f}"], spread=20, show=is_("K") & (att >= 1))
    pa = n0("pt_att"); R = is_("P") & (pa >= 1.6 * T)
    do("P", R, [(.60, shrink(n0("pt_net_yards") / pa.clip(lower=1), pa, 20, R)), (.15, shrink(n0("pt_yards") / pa.clip(lower=1), pa, 20, R)), (.25, shrink((n0("pt_inside_20") - n0("pt_touchback")) / pa.clip(lower=1), pa, 20, R))],
       lambda q: [f0(q.pt_att), f1(q.pt_yards / q.pt_att if q.pt_att else None), f1(q.pt_net_yards / q.pt_att if q.pt_att else None), f0(q.pt_inside_20), f0(q.pt_touchback)], spread=20, show=is_("P") & (pa >= 3))
    d["g"] = pd.concat(fit.values()).reindex(d.index)
    return rows, d

def files(y, now):
    rows, _ = build(y, now)
    return out("nfl", str(y), str(y), POS, COLS, rows, "Regular season. Graded against the regulars at his position. Clutch is the wins a quarterback's plays added in the fourth quarter and overtime of one-score games, and quarterbacks are graded next to how good their receivers are. Offensive linemen aren't graded: there's no public stat for blocking.")

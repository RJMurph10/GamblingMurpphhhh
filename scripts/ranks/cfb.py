"""College football grades (FBS) from ESPN box scores (sportsdataverse). No snap counts or pressures exist, so defenders are graded on what box scores have.
Every total is per team game, and players get credit for the schedule their team played. Defensive box scores are only complete from 2024."""
from common import *
S = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
POS = [["QB", "Quarterbacks"], ["RB", "Running backs"], ["WR", "Receivers"], ["TE", "Tight ends"], ["DL", "Defensive line"], ["LB", "Linebackers"], ["DB", "Defensive backs"], ["K", "Kickers"], ["P", "Punters"]]
PM = {"FB": "RB", "DE": "DL", "DT": "DL", "NT": "DL", "EDGE": "DL", "S": "DB", "CB": "DB", "PK": "K"}
DF = ["TKL", "TFL", "SACK", "QBH", "PD", "INT"]
COLS = dict(QB=["CMP%", "YDS", "TD", "INT", "Y/A", "RUSH"], RB=["CAR", "YDS", "Y/C", "TD", "REC", "REC YDS"], WR=["REC", "YDS", "Y/R", "TD", "YDS/G"], TE=["REC", "YDS", "Y/R", "TD", "YDS/G"], DL=DF, LB=DF, DB=DF, K=["FG", "FGA", "FG%", "LONG", "XP"], P=["PUNTS", "AVG", "IN20", "TB", "LONG"])
DEF_FROM = 2024

def strength(y, now):
    p = fetch(f"{S}/espn_cfb_schedules/cfb_schedule_{y}.parquet", f"cfbs_{y}.pq", y == now); g = pd.read_parquet(p); g = g[(g.status == "STATUS_FINAL") & g.home_score.notna()]
    t = {x: i for i, x in enumerate(sorted(set(g.home_id) | set(g.away_id)))}; n = len(t); A = np.eye(n) * .8; b = np.zeros(n)
    m = (num(g.home_score) - num(g.away_score)).clip(-35, 35) - np.where(g.neutral_site, 0, 2.5); opp = {k: [] for k in t}
    for h, a, v in zip(g.home_id, g.away_id, m):
        i, j = t[h], t[a]; A[i, i] += 1; A[j, j] += 1; A[i, j] -= 1; A[j, i] -= 1; b[i] += v; b[j] -= v; opp[h].append(a); opp[a].append(h)
    r = np.linalg.solve(A, b); r = dict(zip(t, r)); return {int(k): np.mean([r[o] for o in v]) if v else 0 for k, v in opp.items()}, {int(k): len(v) for k, v in opp.items()}

def build(y, now):
    p = fetch(f"{S}/espn_cfb_player_box/player_box_{y}.parquet", f"cfb_{y}.pq", y == now); r = fetch(f"{S}/espn_cfb_rosters/cfb_rosters_{y}.parquet", f"cfbr_{y}.pq", y == now)
    if not p or not r: return []
    r = pd.read_parquet(r); r = r[r.division == "fbs"].drop_duplicates("athlete_id", keep="last"); r["aid"] = r.athlete_id.astype(int)
    d = pd.read_parquet(p); d["aid"] = num(d.athlete_id); d = d[d.aid > 0].copy(); d["aid"] = d.aid.astype(int); d = d[d.aid.isin(set(r.aid))]
    r = r.set_index("aid"); sos, tg = strength(y, now)
    def cat(c, cols):
        q = d[d.category == c].drop_duplicates(["game_id", "aid"]); o = pd.DataFrame(index=q.index); o["aid"] = q.aid
        for k, src in cols.items():
            if "/" in src and src.endswith(("#0", "#1")): s = q[src[:-2]].astype(str).str.split("/"); o[k] = num(s.str[int(src[-1])])
            else: o[k] = num(q[src])
        return o.groupby("aid").agg({k: "max" if k in ("fgl", "pl") else "sum" for k in cols})
    CA, FG, XP = "completions/passingAttempts", "fieldGoalsMade/fieldGoalAttempts", "extraPointsMade/extraPointAttempts"
    a = pd.concat([cat("passing", dict(cmp=CA + "#0", att=CA + "#1", py="passingYards", ptd="passingTouchdowns", pin="interceptions")), cat("rushing", dict(car="rushingAttempts", ry="rushingYards", rtd="rushingTouchdowns")),
        cat("receiving", dict(rec="receptions", cy="receivingYards", ctd="receivingTouchdowns")), cat("defensive", dict(tkl="totalTackles", solo="soloTackles", sck="sacks", tfl="tacklesForLoss", pd="passesDefended", qh="hurries")), cat("interceptions", dict(it="interceptions")),
        cat("kicking", dict(fgm=FG + "#0", fga=FG + "#1", fgl="longFieldGoalMade", xpm=XP + "#0", xpa=XP + "#1")), cat("punting", dict(pn="punts", pyd="puntYards", tb="touchbacks", i20="puntsInside20", pl="longPunt")), cat("fumbles", dict(fl="fumblesLost"))], axis=1).fillna(0)
    a["gp"] = d.groupby("aid").game_id.nunique(); a["n"] = r.athlete_display_name.reindex(a.index).str.replace(" ESPN ", " "); a["t"] = r.team_id.reindex(a.index).astype(int); a["pos"] = r.position_abbreviation.reindex(a.index); a["pos"] = a.pos.replace(PM)
    a["tg"] = a.t.map(tg).fillna(1).clip(lower=1); a["sos"] = a.t.map(sos).fillna(0)
    # what he did beats what the roster says
    a.loc[(a.att >= 8 * a.tg) & (a.pos != "QB"), "pos"] = "QB"; a.loc[~a.pos.isin([x for x, _ in POS]) & (a.car >= 4 * a.tg), "pos"] = "RB"; a.loc[~a.pos.isin([x for x, _ in POS]) & (a.rec >= 1.5 * a.tg), "pos"] = "WR"
    a.loc[(a.pos == "P") & (a.fga >= 5) & (a.pn < 15), "pos"] = "K"; a.loc[(a.pos == "K") & (a.pn >= 15) & (a.fga < 5), "pos"] = "P"
    # value over an average play: yards, 20 a touchdown, minus 45 an interception; the schedule moves each yard per play
    a["pe"] = a.py + 20 * a.ptd - 45 * a.pin; a["re"] = a.ry + 20 * a.rtd - 25 * a.fl; a["ce"] = a.cy + 20 * a.ctd; rows = []
    adj = lambda q, k: k * q.sos  # yards per play for each point of schedule
    def put(p, R, g, show, v):
        for i, q in g[0][show].iterrows(): rows.append(dict(id=str(i), n=q.n, t=str(q.t), p=p, g=float(g[1][i]) if R[i] and g[1][i] == g[1][i] else None, o=float(q.get("o", 0) or 0), gp=q.gp, v=v(q)))
    for p, _ in POS:
        q = a[a.pos == p].copy(); T = q.tg
        if not len(q): continue
        if p == "QB":
            R = q.att >= 14 * T; e = shrink(q.pe / q.att, q.att, 90, R) + adj(q, .09); ru = shrink(q.re / q.car, q.car, 60, R); lv = np.average(q.pe[R] / q.att[R], weights=q.att[R])
            tot = (q.att * (q.pe / q.att.clip(lower=1) + adj(q, .09) - .72 * lv) + .8 * (q.re - 3.2 * q.car)) / T; q["o"] = q.py; g = grade(q, R, [(.42, e), (.43, tot), (.05, ru), (.10, shrink(q.cmp / q.att, q.att, 120, R))])
            put(p, R, (q, g), R | (q.att >= 3 * T), lambda x: [pct(x.cmp / x.att), f0(x.py), f0(x.ptd), f0(x.pin), f1(x.py / x.att), f0(x.ry)])
        elif p == "RB":
            R = (q.car + q.rec) >= 6 * T; e = shrink(q.re / q.car, q.car, 90, R) + adj(q, .05); tot = (q.re + q.ce - 3.6 * q.car - 3 * q.rec + (q.car + q.rec) * adj(q, .05)) / T; vol = (q.ry + q.cy + 12 * (q.rtd + q.ctd)) / T + 1.0 * q.sos; q["o"] = q.ry
            g = grade(q, R, [(.30, e), (.32, tot), (.33, vol), (.05, q.cy / T)]); put(p, R, (q, g), R | ((q.car + q.rec) >= 1.5 * T), lambda x: [f0(x.car), f0(x.ry), f1(x.ry / x.car) if x.car else "—", f0(x.rtd + x.ctd), f0(x.rec), f0(x.cy)])
        elif p in ("WR", "TE"):
            R = q.rec >= (1.8 if p == "WR" else 1.2) * T; ty = q.t.map(a.groupby("t").py.sum()).clip(lower=1); q["o"] = q.cy
            g = grade(q, R, [(.50, (q.cy + 20 * q.ctd) / T + .9 * q.sos), (.20, shrink(q.ce / q.rec, q.rec, 25, R)), (.18, q.cy / ty), (.12, q.rec / T)]); put(p, R, (q, g), R | (q.rec >= .5 * T), lambda x: [f0(x.rec), f0(x.cy), f1(x.cy / x.rec), f0(x.ctd), f1(x.cy / x.gp)])
        elif p in ("DL", "LB", "DB"):
            if y < DEF_FROM: continue
            s = 1 + .012 * q.sos; R = (q.tkl + 2 * q.pd >= {"DL": 1.6, "LB": 3.0, "DB": 2.4}[p] * T) & (q.gp >= .5 * T); w = dict(DL=(.25, .75, 1.9, .55, .6, 2), LB=(.45, .9, 1.5, .45, .9, 2.6), DB=(.38, .7, 1.0, .3, 1.35, 3.0))[p]
            pl = w[0] * q.solo + .5 * w[0] * (q.tkl - q.solo) + w[1] * q.tfl + w[2] * q.sck + w[3] * q.qh + w[4] * q.pd + w[5] * q.it; q["o"] = pl
            g = grade(q, R, [(.75, pl / T * s), (.25, shrink(pl / q.gp, q.gp, 4, R) * s)], 25); put(p, R, (q, g), R | ((q.tkl >= 1.0 * T) & (q.gp >= 3)), lambda x: [f0(x.tkl), f1(x.tfl), f1(x.sck), f0(x.qh), f0(x.pd), f0(x.it)])
        elif p == "K":
            R = q.fga >= 1.0 * T; q["o"] = q.fgm; m = q.fgm[R].sum() / max(q.fga[R].sum(), 1)
            g = grade(q, R, [(.45, (3 * (q.fgm - m * q.fga) - 1.0 * (q.xpa - q.xpm)) / T), (.30, shrink(q.fgm / q.fga, q.fga, 20, R)), (.10, q.fgl.astype(float)), (.15, q.fgm / T)], 20); put(p, R, (q, g), R | (q.fga >= 3), lambda x: [f0(x.fgm), f0(x.fga), pct(x.fgm / x.fga), f0(x.fgl), f0(x.xpm)])
        else:
            R = q.pn >= 2.5 * T; q["o"] = q.pn; g = grade(q, R, [(.6, shrink(q.pyd / q.pn, q.pn, 30, R)), (.4, shrink((q.i20 - q.tb) / q.pn, q.pn, 40, R))], 20); put(p, R, (q, g), R | (q.pn >= 5), lambda x: [f0(x.pn), f1(x.pyd / x.pn), f0(x.i20), f0(x.tb), f0(x.pl)])
    build.teams = {str(k): v for k, v in zip(r.team_id.astype(int), r.team_location)}
    return rows

def files(y, now):
    r = build(y, now); D = y >= DEF_FROM
    if not r: return None
    o = out("cfb", str(y), str(y), [x for x in POS if D or x[0] not in ("DL", "LB", "DB")], COLS, r, "FBS only, adjusted for schedule." + ("" if D else " Defensive box scores are only complete from 2024.")); o["teams"] = build.teams; return o

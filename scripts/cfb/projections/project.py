"""College football player projections from the evidence on a game (claude/college-projection-v2-dec-30.md).

For each player with a game coming up: his recent and season form, his share of the team's throws, carries or catches, how
efficient he is, earlier seasons, the team's pass and run volume, what the defense allows (also to his position), the
expected score, teammates missing last game and rest. Boosted trees fit on earlier seasons only turn that into a projection;
what happened to players with a similar projection gives the spread around it, so any line gets a chance of going under.

  python project.py --site props-site            writes cfb/projections.json for the games on cfb/upcoming.json
  python project.py --site props-site --backtest replays 2024 on against the graded lines on props-site

Box scores: sportsdataverse (updated weekly, on Sunday mornings in season). No odds requests."""
import argparse, collections, datetime, glob, json, os, re, sys, unicodedata, urllib.request
from concurrent.futures import ProcessPoolExecutor
os.environ.setdefault("OMP_NUM_THREADS", "1")
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

SRC = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
FILES = {"box": "espn_cfb_player_box/player_box_{y}.parquet", "games": "espn_cfb_schedules/cfb_schedule_{y}.parquet", "rosters": "espn_cfb_rosters/cfb_rosters_{y}.parquet"}
CACHE = os.environ.get("CFB_CACHE", "/tmp/cfb-cache")
FIRST = 2018
# market: (stat, what it's a share of, smallest season average that gets a line)
MARKETS = {"Pass yds": ("y", "a", 100.0), "Pass att": ("a", "a", 15.0), "Completions": ("c", "a", 9.0), "Pass TDs": ("td", "a", 0.6),
           "Rush yds": ("ry", "car", 13.0), "Carries": ("car", "car", 4.5), "Rec yds": ("wy", "rec", 12.0), "Receptions": ("rec", "rec", 1.2)}
# quarterbacks learn from smaller averages too: a backup getting a start has a line but not much of an average
LEARN = {"Pass yds": 60.0, "Pass att": 11.0, "Completions": 7.0, "Pass TDs": 0.4}
COUNTS = {"Pass att", "Completions", "Pass TDs", "Carries", "Receptions"}  # never below zero: Poisson loss
SMALL = {"Pass TDs", "Receptions"}  # few enough to keep the chance of each number
STATS = ["a", "c", "y", "td", "car", "ry", "rec", "wy"]
FORM = "avg rq vq l3 eff med sd ng sl s3 sm big old nold mx".split()
GAME = "hm exp eo marg ptot rest gn ta ty tc tr oda ody odc odr owRB owWR owTE orQB orRB opl".split()
WHO = "isQB isRB isWR isTE ms_rec ms_car odpos".split()
X = FORM + GAME + WHO
QS = [2, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 98]
START = dict(off=0., de=0., a=31., y=7.3, c=37., r=4.6, da=31., dy=7.3, dc=37., dr=4.6, dwRB=40., dwWR=150., dwTE=35., drQB=25., drRB=130., n=0)
NEAR = .12  # how close a projection has to be to count: 12% away counts 60% as much
BANDS = [1.5, 2.5, 4.0]  # season average as a multiple of the smallest one that gets a line
HOUR = pd.Timedelta("1h")

num = lambda s: pd.to_numeric(s, errors="coerce").fillna(0.0)
key = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$", "", unicodedata.normalize("NFKD", str(n).lower())))

def fetch(kind, y, now):
    os.makedirs(CACHE, exist_ok=True); p = f"{CACHE}/{kind}_{y}.parquet"
    if y == now or not os.path.exists(p):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"{SRC}/{FILES[kind].format(y=y)}", headers={"User-Agent": "Mozilla/5.0"}), timeout=180) as r: b = r.read()
            with open(p, "wb") as f: f.write(b)
        except Exception as e:
            if not os.path.exists(p): raise
            print("kept the last", kind, y, e)
    return pd.read_parquet(p)

def load(season):
    """Every player's box line and every game since FIRST, plus each player's position."""
    boxes, games, pos = [], [], {}
    k = ["game_id", "athlete_id", "team_id", "athlete_name"]
    for y in range(FIRST, season + 1):
        d, g, r = (fetch(x, y, season) for x in ("box", "games", "rosters"))
        pos.update({(y, str(a)): p for a, p in zip(r.athlete_id, r.position_abbreviation)})
        games.append(g.assign(t=pd.to_datetime(g.game_date, utc=True, format="mixed"), yr=y).drop_duplicates("game_id"))
        cat = lambda c: d[d.category == c].drop_duplicates(k)
        q = cat("passing"); ca = q["completions/passingAttempts"].astype(str).str.split("/")
        q = q[k].assign(c=num(ca.str[0]), a=num(ca.str[1]), y=num(q.passingYards), td=num(q.passingTouchdowns))
        r = cat("rushing"); r = r[k].assign(car=num(r.rushingAttempts), ry=num(r.rushingYards))
        w = cat("receiving"); w = w[k].assign(rec=num(w.receptions), wy=num(w.receivingYards))
        boxes.append(q.merge(r, on=k, how="outer").merge(w, on=k, how="outer").assign(yr=y))
    P, G = pd.concat(boxes, ignore_index=True), pd.concat(games, ignore_index=True)
    G = G.dropna(subset=["home_score", "away_score"])
    for c in ("game_id", "home_id", "away_id"): G[c] = G[c].astype(int)
    P[STATS] = P[STATS].fillna(0.0); P["game_id"] = P.game_id.astype(int); P["team_id"] = P.team_id.astype(int); P["athlete_id"] = P.athlete_id.astype(str)
    P = P[P.game_id.isin(G.game_id)].copy()
    same = {"QB": "QB", "RB": "RB", "FB": "RB", "WR": "WR", "TE": "TE"}
    tot = P.groupby("athlete_id")[["a", "car", "rec"]].sum()
    guess = dict(zip(tot.index, np.where(tot.a > tot.car + tot.rec, "QB", np.where(tot.car > tot.rec, "RB", "WR"))))
    P["pos"] = [same.get(pos.get((y, a))) or guess[a] for y, a in zip(P.yr, P.athlete_id)]
    P["k"] = P.athlete_name.map(key); P["next"] = False
    return P, G

def lines(site, years):
    """Graded lines: [season, date, player key, player, market, line, over, under, result]."""
    rows = []
    for y in years:
        for f in sorted(glob.glob(f"{site}/cfb/{y}/*.json")):
            j = json.load(open(f)); j = j if isinstance(j, list) else j.get("games", [])
            rows += [(y, g["date"], g["id"], key(r[0]), r[0], r[2], r[3], r[4], r[5], r[6]) for g in j for r in g.get("props", []) if r[2] in MARKETS and r[6] is not None and r[3] is not None]
    D = pd.DataFrame(rows, columns="yr d gid k n m line o u act".split()).drop_duplicates(["d", "k", "m"])
    D["tl"] = pd.to_datetime(D.d, utc=True, format="mixed"); return D

def teams(P, G):
    """Each team before each game: scoring, volume, efficiency and what its defense allows, moved a little by every result."""
    T = P[~P.next].groupby(["game_id", "team_id"])[["a", "y", "car", "ry", "rec"]].sum().reset_index()
    for p in ("RB", "WR", "TE", "QB"):
        z = P[(P.pos == p) & ~P.next].groupby(["game_id", "team_id"])[["wy", "ry"]].sum().rename(columns={"wy": "w" + p, "ry": "r" + p}).reset_index()
        T = T.merge(z, on=["game_id", "team_id"], how="left")
    T = T.fillna(0.0); home = np.where(G.neutral_site.astype(bool), 0, 1)
    side = lambda a, b, h: G.assign(team_id=G[a + "_id"], opp=G[b + "_id"], pf=G[a + "_score"], pa=G[b + "_score"], hm=h)
    A = pd.concat([side("home", "away", home), side("away", "home", -home)])[["game_id", "t", "yr", "team_id", "opp", "pf", "pa", "hm"]]
    A = A.merge(T, on=["game_id", "team_id"], how="left").merge(T.rename(columns=lambda c: c if c == "game_id" else "opp" if c == "team_id" else "o_" + c), on=["game_id", "opp"], how="left").sort_values(["t", "game_id"])
    state, last, rows = {}, {}, []
    for gid, q in A.groupby("game_id", sort=False):
        pre = {}
        for r in q.itertuples():
            s = state.setdefault(r.team_id, dict(START, yr=0))
            if s["yr"] != r.yr:
                for k, v in START.items(): s[k] = v + .55 * (s[k] - v) if k != "n" else 0
                s["yr"] = r.yr
            pre[r.team_id] = dict(s)
        for r in q.itertuples():
            u, o = pre[r.team_id], pre.get(r.opp) or START
            e, eo = 27 + u["off"] + o["de"] + 1.3 * r.hm, 27 + o["off"] + u["de"] - 1.3 * r.hm
            rest = min(30, (r.t - last[r.team_id]).days) if r.team_id in last else 30; last[r.team_id] = r.t
            rows.append((gid, r.team_id, r.opp, r.t, r.hm, e, eo, e - eo, e + eo, rest, u["n"], u["a"], u["y"], u["c"], u["r"], o["da"], o["dy"], o["dc"], o["dr"], o["dwRB"], o["dwWR"], o["dwTE"], o["drQB"], o["drRB"], o["a"] + o["c"]))
            if r.pf != r.pf: continue  # still to play
            s = state[r.team_id]; s["n"] += 1; s["off"] += .12 * (r.pf - e); s["de"] += .12 * (r.pa - eo)
            def move(k, v, w=.12): s[k] += w * (v - s[k])
            if r.a > 0 and r.car > 0: move("a", r.a, .15); move("y", r.y / r.a); move("c", r.car, .15); move("r", r.ry / r.car)
            if r.o_a > 0 and r.o_car > 0:
                move("da", r.o_a); move("dy", r.o_y / r.o_a, .1); move("dc", r.o_car); move("dr", r.o_ry / r.o_car, .1)
                for k, v in (("dwRB", r.o_wRB), ("dwWR", r.o_wWR), ("dwTE", r.o_wTE), ("drQB", r.o_rQB), ("drRB", r.o_rRB)): move(k, v)
    return pd.DataFrame(rows, columns=["game_id", "team_id", "opp", "t"] + GAME), T

def missing(P, F, v):
    """Share of the team's catches or carries that belongs to players who weren't in its previous game."""
    out = {}; when = dict(zip(F.game_id, F.t)); played = P.groupby(["team_id", "yr"]).game_id.unique()
    for (tm, y), g in P[P[v] > 0].groupby(["team_id", "yr"]):
        by = {a: b for a, b in g.groupby("game_id")}; seen, total, prev = collections.Counter(), 0.0, None
        for gid in sorted(played[(tm, y)], key=when.get):
            out[(tm, gid)] = sum(c for a, c in seen.items() if prev is not None and a not in prev) / total if total else 0.0
            if gid in by:
                b = by[gid]; prev = set(b.athlete_id); total += b[v].sum()
                for a, c in zip(b.athlete_id, b[v]): seen[a] += c
    return [out.get(x, 0.0) for x in zip(P.team_id, P.game_id)]

def history(P, T, v, stats):
    """Each player's form before each game he played (or is about to), for the stats that share a volume."""
    q = P[(P[v] > 0) | P.next | P["zero_" + v]]
    tot = dict(zip(zip(T.game_id, T.team_id), T[v])); share = [x / max(1.0, tot.get(z, 0.0)) for x, z in zip(q[v], zip(q.game_id, q.team_id))]
    out = {s: [] for s in stats}; at = []
    q = q.assign(share=share).reset_index()
    for _, g in q.groupby("athlete_id", sort=False):
        yr, V, S, idx, nxt = g.yr.values, g[v].values, g.share.values, g["index"].values, g.next.values; vals = {s: g[s].values for s in stats}
        for i in range(2, len(g)):
            a = np.searchsorted(yr, yr[i])
            b = i - nxt[a:i].sum()  # a game still to play is no history
            if b - a < 2: continue
            w = .5 ** (np.arange(b - a)[::-1] / 4.0); W = w.sum(); vv, sh = V[a:b], S[a:b]; wv = (w * vv).sum(); full = sh >= .6 * sh.max(); at.append(idx[i])
            for s in stats:
                x, old = vals[s][a:b], vals[s][max(0, a - 12):a]; wx = (w * x).sum()
                out[s].append((x.mean(), wx / W, wv / W, x[-3:].mean(), wx / max(1.0, wv), np.median(x), x.std(), b - a, sh[-1], sh[-3:].mean(), sh.mean(), x[full].mean(), old.mean() if len(old) else np.nan, a, x.max()))
    return {s: pd.DataFrame(r, columns=FORM, index=at) for s, r in out.items()}

def prepare(P, G, D):
    """The table every market is fit on: one row per player per game."""
    P = P.copy(); F, T = teams(P, G); by_team = {t: g for t, g in F.groupby("team_id")}
    # a lined player who finished with nothing isn't in the box score: put his zero back
    for v in ("a", "car", "rec"): P["zero_" + v] = False
    who = {k: g.sort_values("t") for k, g in P[~P.next].merge(F[["game_id", "team_id", "t"]], on=["game_id", "team_id"]).groupby("k")}
    have, add, zero = set(zip(P.athlete_id, P.game_id)), {}, collections.defaultdict(set)
    for r in D.assign(v=[MARKETS[m][1] for m in D.m]).drop_duplicates(["k", "d", "v"]).itertuples():
        g = who.get(r.k)
        if g is None: continue
        g = g[(g.t < r.tl + 16 * HOUR) & (g.yr == r.yr)]
        if not len(g): continue
        me = g.iloc[-1]; e = by_team[me.team_id]; e = e[(e.t - r.tl).abs() < 16 * HOUR]
        if not len(e): continue
        z = (me.athlete_id, int(e.iloc[0].game_id)); zero[r.v].add(z)
        if z not in have: add[z] = dict(game_id=z[1], athlete_id=z[0], team_id=me.team_id, athlete_name=me.athlete_name, k=r.k, pos=me.pos, yr=r.yr, next=False, **{s: 0.0 for s in STATS})
    P = pd.concat([P, pd.DataFrame(add.values())], ignore_index=True) if add else P
    for v in ("car", "rec", "a"): P["zero_" + v] = [x in zero[v] for x in zip(P.athlete_id, P.game_id)]
    P = P.merge(F, on=["game_id", "team_id"]).sort_values(["t", "game_id"], kind="stable").reset_index(drop=True); P["next"] = P.next.astype(bool)
    for p in ("QB", "RB", "WR", "TE"): P["is" + p] = (P.pos == p).astype(int)
    for v in ("rec", "car"): P["ms_" + v] = missing(P, F, v)
    P["odpos"] = np.select([P.pos == "RB", P.pos == "WR", P.pos == "TE"], [P.owRB / 40, P.owWR / 150, P.owTE / 35], 1.0)
    form = {}
    for v in ("a", "car", "rec"): form.update(history(P, T, v, sorted({x[0] for x in MARKETS.values() if x[1] == v})))
    return {m: P.join(form[s], how="inner").assign(Y=lambda d, s=s: d[s]) for m, (s, _, _) in MARKETS.items()}

def boost(m, x, y, new, n=8):
    kw = dict(loss="poisson" if m in COUNTS else "squared_error", max_iter=150, learning_rate=.05, max_leaf_nodes=12, min_samples_leaf=60, l2_regularization=5, max_features=.6)
    return sum(HistGradientBoostingRegressor(**kw, random_state=s).fit(x, y).predict(new) for s in range(n)) / n

def project(m, tab, season, new, none):
    """Projection for each row of `new`, and what players projected about the same in earlier seasons did, closest counting most."""
    _, v, low = MARKETS[m]
    tr = tab[(tab.yr < season) & (tab.avg >= LEARN.get(m, low)) & ~tab.next]; tr = tr[tr[v] >= 8] if v == "a" else tr
    y = tr.Y.clip(lower=0) if m in COUNTS else tr.Y; seen = np.zeros(len(tr)); fold = tr.yr.values % 3
    for f in range(3):
        i = fold == f
        if i.any() and not i.all(): seen[i] = boost(m, tr[X][~i], y[~i], tr[X][i])
    mu = boost(m, tr[X], y, new[X]); o = np.argsort(seen, kind="stable"); s, did = np.maximum(seen[o], .1), tr.Y.values[o]; near = []
    for i, p in enumerate(np.maximum(mu, .1)):
        w = slice(np.searchsorted(s, p * np.exp(-3 * NEAR)), np.searchsorted(s, p * np.exp(3 * NEAR))); z = did[w] if m in SMALL else did[w] * p / s[w]
        g = np.exp(-.5 * (np.log(s[w] / p) / NEAR) ** 2)
        if v == "rec":  # box scores skip receivers without a catch, so add the chance of that
            q = blank(none, m, new.avg.values[i] / low); z, g = np.append(z, 0.0), np.append(g, g.sum() * q / (1 - q)); mu[i] *= 1 - q
        k = np.argsort(z, kind="stable"); near.append((z[k], np.cumsum(g[k]) / g.sum()))
    return mu, near

def blank(none, m, r): return none[m][int(np.searchsorted(BANDS, r))] if m in none else 0.0

def blanks(D, tabs, years):
    """How often receivers with a line finished without a catch, by how big their role is."""
    out = {}
    for m in ("Rec yds", "Receptions"):
        d = D[(D.m == m) & D.yr.isin(years)].drop(columns=["yr", "gid"]).merge(tabs["Receptions"][["k", "t", "avg", "rec"]].assign(big=tabs[m].avg), on="k"); d = d[(d.t - d.tl).abs() < 16 * HOUR]
        b = np.searchsorted(BANDS, d.big / MARKETS[m][2]); z = (d.rec == 0).values
        out[m] = [float((z[b == i].sum() + .5) / ((b == i).sum() + 10)) for i in range(len(BANDS) + 1)]
    return out

def shape(m, near):
    """Small counts: the chance of k or fewer, for k = 0, 1, 2... Everything else: percentiles (QS)."""
    z, c = near
    if m in SMALL:
        return [round(float(c[i - 1]) if (i := np.searchsorted(z, k + .5)) else 0.0, 3) for k in range(int(z[min(len(z) - 1, np.searchsorted(c, .995))]) + 1)]
    return [round(float(z[min(len(z) - 1, np.searchsorted(c, q / 100))]), 1) for q in QS]

def under(m, dist, line):
    """Chance of finishing under the line, pushes left out. The site has the same sum in src/lib/cfb/projection.ts."""
    if m in SMALL:
        at = lambda k: 0.0 if k < 0 else dist[k] if k < len(dist) else 1.0
        lo, hi = at(int(np.ceil(line)) - 1), 1 - at(int(np.floor(line)))
        return lo / (lo + hi) if lo + hi else 0.5
    return float(np.interp(line, dist, np.array(QS) / 100, left=.01, right=.99))

def one(job):
    m, tab, season, new, none = job
    mu, near = project(m, tab, season, new, none); return m, season, mu, [shape(m, z) for z in near]

def backtest(site, season):
    P, G = load(season); D = lines(site, range(2024, season + 1)); tabs = prepare(P, G, D); jobs = []; out = []
    for m in MARKETS:
        d = D[D.m == m].drop(columns=["yr", "gid"]).merge(tabs[m].drop(columns=["c", "a", "y"], errors="ignore"), on="k"); d = d[(d.t - d.tl).abs() < 16 * HOUR].drop_duplicates(["d", "k"])
        jobs += [(m, tabs[m], y, d[d.yr == y], blanks(D, tabs, [z for z in range(2024, season + 1) if z != y])) for y in range(2024, season + 1) if (d.yr == y).sum() >= 20]
    with ProcessPoolExecutor() as ex:
        for (m, _, y, d, _), (_, _, mu, dist) in zip(jobs, ex.map(one, jobs)):
            out.append(d[["yr", "d", "t", "n", "k", "m", "pos", "line", "o", "u", "act", "avg", "ng"]].assign(mu=mu, pu=[under(m, z, l) for z, l in zip(dist, d.line)], lo=[None if m in SMALL else z[QS.index(10)] for z in dist], hi=[None if m in SMALL else z[QS.index(90)] for z in dist]))
    return pd.concat(out)

def upcoming(board, P, G, season):
    """The games on the boards, as rows still to play: every player on both teams with a history this season."""
    now = G[G.yr == season]; ids = dict(zip(now.home_abbreviation, now.home_id)) | dict(zip(now.away_abbreviation, now.away_id))
    today = pd.Timestamp.now("UTC"); games, taken = [], set()
    for g in sorted(board, key=lambda g: g["date"]):
        h, a, t = ids.get(g["home"]["abbr"]), ids.get(g["away"]["abbr"]), pd.Timestamp(g["date"])
        if h is None or a is None or t < today - 6 * HOUR or {h, a} & taken or int(g["id"]) in set(now.game_id): continue
        taken |= {h, a}; games.append(dict(game_id=int(g["id"]), yr=season, t=t, home_id=h, away_id=a, home_score=np.nan, away_score=np.nan, neutral_site=" VS " in g["name"].upper(), home_abbreviation=g["home"]["abbr"], away_abbreviation=g["away"]["abbr"], name=g["name"], date=g["date"]))
    if not games: return P, G, []
    last = P[P.yr == season].drop_duplicates("athlete_id", keep="last")
    rows = [dict(game_id=g["game_id"], athlete_id=r.athlete_id, team_id=r.team_id, athlete_name=r.athlete_name, k=r.k, pos=r.pos, yr=season, next=True, **{s: 0.0 for s in STATS}) for g in games for r in last[last.team_id.isin([g["home_id"], g["away_id"]])].itertuples()]
    return pd.concat([P, pd.DataFrame(rows)], ignore_index=True), pd.concat([G, pd.DataFrame(games)], ignore_index=True), games

def main():
    a = argparse.ArgumentParser(); a.add_argument("--site", required=True); a.add_argument("--backtest", action="store_true"); a.add_argument("--out"); a = a.parse_args()
    day = datetime.datetime.now(datetime.timezone.utc); season = day.year - (day.month < 7)
    if a.backtest: backtest(a.site, season).to_pickle(a.out or "backtest.pkl"); return
    P, G = load(season); P = P.merge(G[["game_id", "t"]], on="game_id").sort_values("t", kind="stable").drop(columns="t")
    f = f"{a.site}/cfb/upcoming.json"; board = json.load(open(f)) if os.path.exists(f) else []
    P, G, games = upcoming(board, P, G, season); out = a.out or f"{a.site}/cfb/projections.json"
    players = {}
    if games:
        D = lines(a.site, range(2024, season + 1)); tabs = prepare(P, G, D); none = blanks(D, tabs, range(2024, season + 1)); up = {(g["id"], key(r[0]), r[2]) for g in board for r in g["props"]}
        starter = tabs["Pass yds"].avg >= MARKETS["Pass yds"][2]
        # a regular in that stat, or anyone a sportsbook has a line on
        def wanted(m, t):
            ok = t.avg >= MARKETS[m][2]
            if MARKETS[m][1] == "a": ok &= starter.reindex(t.index, fill_value=False)
            return t[t.next & (ok | pd.Series([(str(g), k, m) in up for g, k in zip(t.game_id, t.k)], index=t.index))]
        jobs = [(m, t, season, wanted(m, t), none) for m, t in tabs.items()]; jobs = [j for j in jobs if len(j[3])]
        abbr = {g[s + "_id"]: g[s + "_abbreviation"] for g in games for s in ("home", "away")}
        with ProcessPoolExecutor() as ex:
            for (m, _, _, new, _), (_, _, mu, dist) in zip(jobs, ex.map(one, jobs)):
                if MARKETS[m][1] == "a": keep = new.isQB.values == 1
                else: keep = np.ones(len(new), bool)
                for r, p, z, ok in zip(new.itertuples(), mu, dist, keep):
                    if ok: players.setdefault((r.athlete_id, r.game_id), dict(id=r.athlete_id, n=r.athlete_name, t=abbr[r.team_id], pos=r.pos, g=str(r.game_id), m={}))["m"][m] = [round(float(p), 1), int(r.ng), round(float(r.avg), 1), z]
    body = dict(season=season, updated=day.strftime("%Y-%m-%dT%H:%M:%SZ"), through=G.dropna(subset=["home_score"]).t.max().strftime("%Y-%m-%dT%H:%MZ"), qs=QS, small=sorted(SMALL),
                games=[dict(id=str(g["game_id"]), date=g["date"], name=g["name"]) for g in games], players=sorted(players.values(), key=lambda p: (p["g"], p["t"], p["n"])))
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True); json.dump(body, open(out, "w"), separators=(",", ":")); print(f"{len(games)} games, {len(players)} players, box scores through {body['through']}")

if __name__ == "__main__": main()

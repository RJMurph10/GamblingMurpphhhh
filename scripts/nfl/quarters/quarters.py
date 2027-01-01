"""NFL player yards by quarter and half: what we expect, and where a sportsbook's price looks off.

  python3 scripts/nfl/quarters/quarters.py --site SITE --cache DIR

SITE is a checkout of props-site (nfl/<year>/, nfl/upcoming.json, markets/nfl.json); writes SITE/nfl/quarters-<season>.json.

The model starts from the player's full-game line (it already knows injuries, role and matchup), and learns how such
players' yards really fall by quarter from every game since 2014: the spread and total, home or road, position, his own
split by quarter, and what the defense allows by quarter. Older seasons have no saved lines, so a player's recent
average stands in for one and those games count about a third. For any number it gives the chance of going over.

A pick needs our chance averaged with the sportsbook's (vig out) to beat the price by 2%, at DraftKings, FanDuel,
theScore Bet or Caesars; the best one per player per game at +120 or shorter, kept at the first price it showed. Backtest of
this code at first prices: 2025 198-136 (+11.7%), and 2026 from November 14, which the model hadn't seen, 105-58
(+21.4%). At the last price before kickoff: +3.1% and +26.1%. One bet a player and the +120 limit were chosen after
seeing both, so expect less. Two seasons, so it's tracked, not a star.
"""
import argparse, collections, datetime, glob, json, os, re, urllib.request
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier

PER = ["1", "2", "3", "4", "h1", "h2"]
SHOWN = ["1", "2", "3", "4", "h1"]
KIND = dict(py="pass", pr="pass", ry="rush", rr="rush", cy="rec", rc="rec", pc="pass")
STATS = list(KIND)
PRICED = ["py", "ry", "cy", "rr", "pr"]  # the ones with prices on both sides, which is what was tested
MARKET = {"Pass yds": "py", "Rush yds": "ry", "Rec yds": "cy", "Rush+Rec yds": "rr", "Pass+Rush yds": "pr", "Receptions": "rc", "Completions": "pc"}
LABEL = {v: k for k, v in MARKET.items()}
PART = {"1q": "1", "2q": "2", "3q": "3", "4q": "4", "1h": "h1", "2h": "h2"}
BOOKS = ("draftkings", "fanduel", "espnbet", "caesars")
EDGE = 0.02
LONGEST = 120  # longer prices only broke even
FIRST = 2014
FEATURES = ["lr", "m", "L", "psh", "own", "ownn", "oppr", "sp", "tot", "team", "home", "rb", "te", "qb", "old", "per"]
NFLVERSE = "https://github.com/nflverse/nflverse-data/releases/download"
ALIAS = {"WSH": "WAS", "LAR": "LA", "JAC": "JAX"}

key = lambda s: re.sub(r"(jr|sr|ii|iii|iv)$", "", re.sub(r"[^a-z ]", "", s.lower()).strip()).replace(" ", "")
decimal = lambda p: 1 + (p / 100 if p > 0 else 100 / -p)
logit = lambda p: np.log(p / (1 - p))


def get(url, cache, fresh=False):
    path = os.path.join(cache, url.split("/")[-1])
    if fresh or not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    return path


def quarters(year, cache, season):
    """Every player's stats by quarter, from play-by-play."""
    cols = ["game_id", "qtr", "posteam", "defteam", "rusher_player_id", "receiver_player_id", "passer_player_id", "rushing_yards", "receiving_yards", "passing_yards", "complete_pass", "pass_attempt", "sack", "two_point_attempt"]
    p = pd.read_parquet(get(f"{NFLVERSE}/pbp/play_by_play_{year}.parquet", cache, year >= season), columns=cols)
    p = p[(p.two_point_attempt != 1) & p.qtr.notna()].copy()
    p["qtr"] = p.qtr.clip(upper=5).astype(int)
    k = ["game_id", "posteam", "defteam", "qtr"]
    part = lambda q, who, **a: q.groupby(k + [who]).agg(**a).reset_index().rename(columns={who: "id"})
    a = part(p[p.passer_player_id.notna() & (p.sack != 1) & (p.pass_attempt == 1)], "passer_player_id", py=("passing_yards", "sum"), pc=("complete_pass", "sum"))
    b = part(p[p.rusher_player_id.notna()], "rusher_player_id", ry=("rushing_yards", "sum"))
    c = part(p[p.receiver_player_id.notna()], "receiver_player_id", cy=("receiving_yards", "sum"), rc=("complete_pass", "sum"))
    x = a.merge(b, on=k + ["id"], how="outer").merge(c, on=k + ["id"], how="outer").fillna(0)
    x["rr"], x["pr"], x["season"] = x.ry + x.cy, x.py + x.ry, year
    return x


class Data:
    def __init__(self, site, cache, season):
        self.season = season
        games = pd.read_csv(get("https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv", cache, True)).set_index("game_id")
        players = pd.read_parquet(get(f"{NFLVERSE}/players/players.parquet", cache, True))
        self.name, pos = dict(zip(players.gsis_id, players.display_name)), dict(zip(players.gsis_id, players.position))
        pfr = dict(zip(players.pfr_id, players.gsis_id))
        s = pd.concat([quarters(y, cache, season) for y in range(FIRST, season + 1)])
        W = s.pivot_table(index=["season", "game_id", "posteam", "defteam", "id"], columns="qtr", values=STATS, aggfunc="sum", fill_value=0)
        W.columns = [f"{a}_{b}" for a, b in W.columns]
        W = W.reset_index()
        self.finished = set(W.game_id)
        years = range(2024, season + 1)
        self.who, played = {}, {}
        for y in years:
            r = pd.read_parquet(get(f"{NFLVERSE}/weekly_rosters/roster_weekly_{y}.parquet", cache, y >= season))
            for t in r[["team", "full_name", "gsis_id"]].drop_duplicates().itertuples():
                self.who[(y, t.team, key(t.full_name))] = t.gsis_id
            n = pd.read_parquet(get(f"{NFLVERSE}/snap_counts/snap_counts_{y}.parquet", cache, y >= season))
            for t in n[n.offense_snaps > 0].itertuples():
                played[(t.game_id, pfr.get(t.pfr_player_id))] = t.team
        espn = {str(int(e)): g for e, g in zip(games.espn, games.index) if e == e}
        # full-game lines: the saved seasons, then the games still to come
        lines, self.next = {}, {}
        files = [(y, json.load(open(f))) for y in years for f in glob.glob(f"{site}/nfl/{y}/*.json")]
        up = f"{site}/nfl/upcoming.json"
        if os.path.exists(up):
            files.append((season, json.load(open(up))))
        extra = []
        for y, day in files:
            for g in day:
                gid = espn.get(str(g["id"]))
                if not gid:
                    continue
                for who, team, market, line, over, under, *_ in g["props"]:
                    stat = MARKET.get(market)
                    i = self.who.get((y, ALIAS.get(team, team), key(who)))
                    if not stat or line is None or not i:
                        continue
                    p = 0.5
                    if over and under:
                        a, b = 1 / decimal(over), 1 / decimal(under)
                        p = a / (a + b)
                    lines[(gid, i, stat)] = (line, p)
                    t = played.get((gid, i)) or (ALIAS.get(team, team) if gid not in self.finished else None)
                    if t:
                        extra.append((gid, i, t))
        L = pd.DataFrame([(*k, *v) for k, v in lines.items()], columns=["game_id", "id", "s", "l", "p"]).pivot(index=["game_id", "id"], columns="s", values=["l", "p"])
        L.columns = [f"{a}_{b}" for a, b in L.columns]
        have, add = set(zip(W.game_id, W.id)), []
        for gid, i, t in dict.fromkeys(extra):
            if (gid, i) not in have:
                g = games.loc[gid]
                add.append(dict(season=int(gid[:4]), game_id=gid, posteam=t, defteam=g.away_team if t == g.home_team else g.home_team, id=i))
        W = pd.concat([W, pd.DataFrame(add)], ignore_index=True)
        cols = [c for c in W if re.match(r"[a-z]+_\d$", c)]
        W[cols] = W[cols].fillna(0)
        for x in STATS:
            W[x + "_h1"], W[x + "_h2"] = W[x + "_1"] + W[x + "_2"], W[x + "_3"] + W[x + "_4"]
            W[x + "_g"] = W[x + "_h1"] + W[x + "_h2"] + W[x + "_5"]
        g = lambda c: W.game_id.map(games[c])
        W["home"] = W.posteam.values == g("home_team").values
        W["sp"] = np.where(W.home, g("spread_line"), -g("spread_line"))
        W["tot"], W["day"], W["pos"] = g("total_line"), pd.to_datetime(g("gameday")), W.id.map(pos)
        W = W.dropna(subset=["sp", "tot"]).merge(L.reset_index(), on=["game_id", "id"], how="left")
        self.W = W.sort_values(["day", "game_id"]).reset_index(drop=True)
        self.games, self.tables = games, {}

    def table(self, s):
        """One row per player and game for one stat: only what was known before kickoff."""
        if s in self.tables:
            return self.tables[s]
        W = self.W
        by = W.groupby("id", sort=False)
        ew = lambda c, h: by[c].transform(lambda v: v.shift().ewm(halflife=h, min_periods=3).mean())
        X = W[["season", "day", "game_id", "id", "posteam", "defteam", "home", "sp", "tot", "pos", s + "_g"] + [f"{s}_{p}" for p in PER]].copy()
        X["avg"], X["n"] = ew(s + "_g", 6), by.cumcount()
        for p in PER:
            X["r" + p] = ew(f"{s}_{p}", 10)
        line = W["l_" + s]
        X["m"] = line + (W["p_" + s].fillna(0.5) - 0.5) * line.clip(lower=1) * 1.3
        pos = {"pass": ["QB"], "rush": ["RB", "FB"], "rec": ["WR", "TE", "RB"]}[KIND[s]]
        a = W[W.pos.isin(pos)].groupby(["defteam", "day", "game_id"])[[f"{s}_{p}" for p in PER]].sum().sort_index(level=1)
        o = a.groupby(level=0).transform(lambda v: v.shift().ewm(halflife=8, min_periods=3).mean()).reset_index().drop(columns="day").set_index(["game_id", "defteam"])
        o.columns = ["o" + p for p in PER]
        X = X.join(o, on=["game_id", "defteam"])
        has = X.m.notna()
        known = X[has & X.avg.notna()]
        old = X[~has & X.avg.notna() & (X.n >= 6) & (X.season < 2024)].copy()
        old = old[old.avg >= max(known.avg.quantile(0.03), 0.3)]
        old["m"], old["old"] = old.avg * known.m.sum() / known.avg.sum(), 1
        X = pd.concat([old, X[has].assign(old=0)])
        X["team"] = (X.tot + X.sp) / 2
        for c, q in (("rb", "RB"), ("te", "TE"), ("qb", "QB")):
            X[c] = (X.pos == q) * 1.0
        self.tables[s] = X
        return X


def rows(X, p, share, L):
    e = np.maximum(X.m.values * share, 0.05)
    total = sum(np.nan_to_num(X["r" + q].values) for q in "1234")
    n = np.minimum(X.n.values, 20)
    own = (np.nan_to_num(X["r" + p].values) / np.maximum(total, 0.3) * n + share * 12) / (n + 12) / share
    return pd.DataFrame(dict(lr=np.log((L + 0.5) / (e + 0.5)), m=X.m.values, L=L, psh=share, own=own, ownn=n, oppr=X["o" + p].values / np.nanmean(X["o" + p].values), sp=X.sp.values, tot=X.tot.values, team=X.team.values, home=X.home.astype(float).values, rb=X.rb.values, te=X.te.values, qb=X.qb.values, old=X.old.values, per=PER.index(p)))[FEATURES]


class Model:
    def __init__(self, data, s, before):
        X = data.table(s)
        X = X[(X.day < pd.Timestamp(before)) & X.game_id.isin(data.finished)]
        self.data, self.s, self.fits = data, s, []
        self.share = {p: X[f"{s}_{p}"].sum() / X[s + "_g"].sum() for p in PER}
        # few quarterbacks to learn from, so one fit wobbles: average more of them
        for seed in range(10 if KIND[s] == "pass" else 4):
            rng, Z, y = np.random.default_rng(seed), [], []
            for p in PER:
                e = X.m.values * self.share[p]
                if s in ("rc", "pc"):
                    L = np.maximum(0.5, np.floor(e[:, None] + rng.normal(size=(len(X), 6)) * np.sqrt(np.maximum(e, 0.3))[:, None]) + 0.5)
                else:
                    L = np.floor(e[:, None] * np.exp(rng.normal(-0.12, 0.55, (len(X), 6)))) + 0.5
                for j in range(6):
                    Z.append(rows(X, p, self.share[p], L[:, j]))
                    y.append(X[f"{s}_{p}"].values > L[:, j])
            Z, y = pd.concat(Z, ignore_index=True), np.concatenate(y)
            m = HistGradientBoostingClassifier(max_iter=260, learning_rate=0.05, max_leaf_nodes=16, min_samples_leaf=400, l2_regularization=5, monotonic_cst=[-1 if f in ("lr", "L") else 0 for f in FEATURES], random_state=seed)
            self.fits.append(m.fit(Z, y, sample_weight=np.where(Z.old == 1, 0.35, 1.0)))

    def over(self, X, p, L):
        """Chance of going over L in part p, for each row of the table."""
        z = rows(X, p, self.share[p], np.asarray(L, float))
        # the league average the defense is compared with comes from the whole table, not just these games
        z["oppr"] = X["o" + p].values / np.nanmean(self.data.table(self.s)["o" + p].values)
        return np.mean([m.predict_proba(z)[:, 1] for m in self.fits], axis=0)

    def middle(self, X, p):
        """The number he goes over half the time."""
        top = np.maximum(X.m.values * self.share[p] * 2.2, 2)
        grid = np.linspace(0, 1, 24)
        P = np.array([self.over(X, p, np.floor(top * g) + 0.5) for g in grid])
        out = []
        for i in range(len(X)):
            c = np.maximum.accumulate(P[::-1, i])[::-1]
            below = np.where(c < 0.5)[0]
            if not len(below):
                out.append(top[i])
            elif below[0] == 0:
                out.append(0.0)
            else:
                j = below[0]
                a, b = (np.floor(top[i] * grid[j - 1]) + 0.5, np.floor(top[i] * grid[j]) + 0.5)
                out.append(a + (b - a) * (c[j - 1] - 0.5) / max(c[j - 1] - c[j], 1e-6))
        return np.array(out)


TEAMS = {"Arizona Cardinals": "ARI", "Atlanta Falcons": "ATL", "Baltimore Ravens": "BAL", "Buffalo Bills": "BUF", "Carolina Panthers": "CAR", "Chicago Bears": "CHI", "Cincinnati Bengals": "CIN", "Cleveland Browns": "CLE", "Dallas Cowboys": "DAL", "Denver Broncos": "DEN", "Detroit Lions": "DET", "Green Bay Packers": "GB", "Houston Texans": "HOU", "Indianapolis Colts": "IND", "Jacksonville Jaguars": "JAX", "Kansas City Chiefs": "KC", "Las Vegas Raiders": "LV", "Los Angeles Chargers": "LAC", "Los Angeles Rams": "LA", "Miami Dolphins": "MIA", "Minnesota Vikings": "MIN", "New England Patriots": "NE", "New Orleans Saints": "NO", "New York Giants": "NYG", "New York Jets": "NYJ", "Philadelphia Eagles": "PHI", "Pittsburgh Steelers": "PIT", "San Francisco 49ers": "SF", "Seattle Seahawks": "SEA", "Tampa Bay Buccaneers": "TB", "Tennessee Titans": "TEN", "Washington Commanders": "WAS"}


def grade(picks, data):
    W = data.W.set_index(["game_id", "id"])
    for p in picks:
        if p.get("result") or p["game"] not in data.finished:
            continue
        k = (p["game"], p["id"])
        if k not in W.index:
            # no touches: a zero if he played, no bet if he didn't
            p["result"], p["units"] = "void", 0
            continue
        got = float(W.loc[k, f"{p['stat']}_{p['part']}"])
        d = got - p["line"]
        win = d > 0 if p["side"] == "over" else d < 0
        p["got"], p["result"] = got, "push" if d == 0 else "win" if win else "loss"
        p["units"] = 0 if d == 0 else round(decimal(p["price"]) - 1, 3) if win else -1


def run(site, cache, season, now):
    os.makedirs(cache, exist_ok=True)
    data = Data(site, cache, season)
    path = f"{site}/nfl/quarters-{season}.json"
    old = json.load(open(path)) if os.path.exists(path) else {}
    picks = old.get("picks", [])
    grade(picks, data)
    ids = {}
    for gid, g in data.games[data.games.season == season].iterrows():
        ids.setdefault((g.away_team, g.home_team), []).append((g.gameday, gid))
    markets = json.load(open(f"{site}/markets/nfl.json"))
    offers, meta = [], {}
    # week 18: a resting team's players don't split their yards the usual way (starters leave early), so no picks on them
    final = f"{site}/nfl/final-week-{season}.json"
    resting = {ALIAS.get(t, t) for t, x in json.load(open(final))["teams"].items() if x.get("resting")} if os.path.exists(final) else set()
    for g in markets["games"]:
        if g["commence"] <= now or not g.get("pp"):
            continue
        a, h = TEAMS[g["away"]], TEAMS[g["home"]]
        gid = next((i for d, i in ids.get((a, h), []) if abs((pd.Timestamp(d) - pd.Timestamp(g["commence"][:10])).days) <= 2), None)
        if not gid or gid in data.finished:
            continue
        meta[gid] = dict(id=gid, away=g["away"], home=g["home"], commence=g["commence"], priced=g.get("at") or markets["at"])
        for who, part, market, books in g["pp"]:
            s, p = MARKET.get(market), PART.get(part)
            i = data.who.get((season, a, key(who))) or data.who.get((season, h, key(who)))
            if data.games.week[gid] == 18 and next((t for t in (a, h) if data.who.get((season, t, key(who)))), None) in resting:
                continue
            if s in PRICED and p and i:
                offers += [(gid, i, s, p, b, float(v[0]), v[1], v[2]) for b, v in books.items() if b in BOOKS and v[0] is not None and v[1] and v[2]]
    offers = pd.DataFrame(offers, columns=["game", "id", "stat", "part", "book", "line", "over", "under"])
    est, found = {}, []
    for s in STATS:
        X = data.table(s)
        X = X[X.game_id.isin(meta) & (X.old == 0)]
        if not len(X):
            continue
        model = Model(data, s, now[:10])
        mid = {p: model.middle(X, p) for p in SHOWN}
        for n, r in enumerate(X.itertuples()):
            e = est.setdefault(r.game_id, {}).setdefault(r.id, dict(id=r.id, name=data.name.get(r.id, ""), team=r.posteam, pos=r.pos, stats={}))
            e["stats"][s] = [round(float(data.W.loc[r.Index, "l_" + s]), 1)] + [round(float(mid[p][n]), 1) for p in SHOWN]
        O = offers[offers.stat == s]
        at = X.set_index(["game_id", "id"])
        for p, z in O.groupby("part"):
            z = z[[k in at.index for k in zip(z.game, z.id)]]
            if len(z):
                x = at.loc[list(zip(z.game, z.id))].reset_index()
                found.append(z.assign(p=model.over(x, p, z.line.values)))
    new = 0
    if found:
        z = pd.concat(found)
        a, b = z.over.map(lambda v: 1 / decimal(v)), z.under.map(lambda v: 1 / decimal(v))
        book = a / (a + b)
        mix = 1 / (1 + np.exp(-(logit(z.p.clip(0.01, 0.99)) + logit(book)) / 2))
        eo, eu = mix * z.over.map(decimal) - 1, (1 - mix) * z.under.map(decimal) - 1
        z = z.assign(edge=np.maximum(eo, eu), side=np.where(eo > eu, "over", "under"), price=np.where(eo > eu, z.over, z.under), chance=np.where(eo > eu, mix, 1 - mix), ours=np.where(eo > eu, z.p, 1 - z.p))
        z = z[(z.edge > EDGE) & (z.price <= LONGEST)].sort_values("edge", ascending=False).drop_duplicates(["game", "id"])
        taken = {(p["game"], p["id"]) for p in picks}
        for r in z.itertuples():
            if (r.game, r.id) in taken:
                continue
            g, t = meta[r.game], est[r.game][r.id]
            picks.append(dict(game=r.game, commence=g["commence"], away=g["away"], home=g["home"], id=r.id, name=t["name"], team=t["team"], stat=r.stat, part=r.part, side=r.side, line=r.line, price=int(r.price), book=r.book, chance=round(float(r.chance), 3), edge=round(float(r.edge), 3), at=now))
            new += 1
    done = [p for p in picks if p.get("result") in ("win", "loss", "push")]
    count = lambda q: [sum(p["result"] == w for p in q) for w in ("win", "loss", "push")] + [round(sum(p["units"] for p in q), 2)]
    out = dict(season=season, updated=now, parts=SHOWN, labels=LABEL, record=count(done), games=[dict(**meta[g], players=list(est.get(g, {}).values())) for g in meta], picks=picks)
    # finished games keep their picks; their estimates stay too, so a game page can compare them with what happened
    out["past"] = {**old.get("past", {}), **{g["id"]: g for g in old.get("games", []) if g["id"] not in meta}}
    json.dump(out, open(path, "w"), separators=(",", ":"))
    print(len(meta), "games,", sum(len(v) for v in est.values()), "players,", new, "new picks, record", out["record"])
    for p in picks[-new:] if new else []:
        print("  ", p["name"], p["part"], LABEL[p["stat"]], p["side"], p["line"], p["price"], p["book"], f"{p['chance']:.0%} edge {p['edge']:.1%}")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--site", required=True)
    a.add_argument("--cache", default="cache")
    a = a.parse_args()
    t = datetime.datetime.now(datetime.timezone.utc)
    run(a.site, a.cache, t.year if t.month >= 7 else t.year - 1, t.strftime("%Y-%m-%dT%H:%M:%SZ"))

"""Men's college basketball player projections (claude/college-basketball-prop-model-dec-30.md): rebounds, assists and threes.

For each player: his form this season and last, minutes, shots, how his team and the opponent play. Boosted trees fit on earlier
seasons only give a projection; what happened to players with a similar one gives the chance of each number, so any line gets a
chance of going under. The same idea as scripts/cfb/projections/project.py.

  python project.py --site props-site             writes cbb/projections.json for the games on the saved prop pulls
  python project.py --site props-site --backtest  scores this season's saved unders, any sportsbook, real prices

Box scores: sportsdataverse (updated daily). No odds requests."""
import argparse, collections, datetime, glob, json, os, re, unicodedata, urllib.request
import numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

SRC = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_mens_college_basketball_player_boxscores/player_box_{y}.parquet"
CACHE = os.environ.get("CBB_CACHE", "/tmp/cbb-cache")
FIRST = 2019
MARKETS = {"Rebounds": "reb", "Assists": "ast", "3-pointers": "tpm"}
STAT_IDS = {"rebounds": "Rebounds", "assists": "Assists", "threePointersMade": "3-pointers"}
MIN_GAMES, MIN_MINUTES = 3, 18
NEAR = .06  # how close a projection has to be to count: 6% away counts 60% as much
COLS = {"minutes": "mn", "points": "pts", "rebounds": "reb", "assists": "ast", "three_point_field_goals_made": "tpm", "field_goals_attempted": "fga", "three_point_field_goals_attempted": "tpa", "free_throws_attempted": "fta"}
FORM = [*COLS.values(), "start"]
TEAM = ["pts", "reb", "ast", "tpm", "fga"]
HOUR = pd.Timedelta("1h")

key = lambda n: re.sub(r"[^a-z]", "", re.sub(r"\s+(jr|sr|ii|iii|iv|v)\.?$", "", unicodedata.normalize("NFKD", str(n).lower())))
words = lambda s: set(re.sub(r"[^a-z0-9 ]", " ", re.sub(r"\b(st|saint)\b\.?", "state", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower().replace("&", " and ").replace("'", ""))).split())

def fetch(y, now):
    os.makedirs(CACHE, exist_ok=True); p = f"{CACHE}/box_{y}.parquet"
    if y == now or not os.path.exists(p):
        try:
            with urllib.request.urlopen(urllib.request.Request(SRC.format(y=y), headers={"User-Agent": "Mozilla/5.0"}), timeout=180) as r: b = r.read()
            with open(p, "wb") as f: f.write(b)
        except Exception as e:
            if not os.path.exists(p): raise
            print("kept the last box scores", y, e)
    return pd.read_parquet(p)

def load(season):
    out = []
    for y in range(FIRST, season + 1):
        d = fetch(y, season)[["game_id", "athlete_id", "team_id", "opponent_team_id", "athlete_display_name", "game_date", "game_date_time", "home_away", "starter", *COLS]].rename(columns=COLS)
        for c in COLS.values(): d[c] = pd.to_numeric(d[c], errors="coerce")
        out.append(d[d.mn > 0].assign(yr=y))
    P = pd.concat(out, ignore_index=True).drop_duplicates(["game_id", "athlete_id"])
    P["t"] = pd.to_datetime(P.game_date_time.astype(str), utc=True, format="mixed"); P["start"] = P.starter.astype(bool).astype(float); P["hm"] = (P.home_away == "home").astype(int); P["next"] = False
    for c in ("game_id", "athlete_id", "team_id", "opponent_team_id"): P[c] = P[c].astype(int)
    P["k"] = P.athlete_display_name.map(key)
    return P.drop(columns=["game_date", "game_date_time", "starter", "home_away"])

def features(P):
    """One row per player per game, everything in it known before tip-off."""
    P = P.sort_values(["t", "game_id"], kind="stable").reset_index(drop=True)
    T = P.groupby(["game_id", "team_id", "opponent_team_id", "t", "yr", "next"])[TEAM].sum().reset_index()
    T.loc[T.next, TEAM] = np.nan
    T = T.merge(T[["game_id", "team_id", *TEAM]].rename(columns={"team_id": "opponent_team_id", **{c: c + "_al" for c in TEAM}}), on=["game_id", "opponent_team_id"], how="left").sort_values(["t", "game_id"], kind="stable").reset_index(drop=True)
    cols = TEAM + [c + "_al" for c in TEAM]; prev = T.groupby(["team_id", "yr"])[cols].shift()
    E = prev.groupby([T.team_id, T.yr]).ewm(alpha=.15, min_periods=1).mean().reset_index(level=[0, 1], drop=True).sort_index(); E = E.fillna(T[cols].mean()); E.columns = ["e_" + c for c in cols]
    T = pd.concat([T[["game_id", "team_id"]], E], axis=1); e = list(E.columns)
    P = P.merge(T, on=["game_id", "team_id"], how="left").merge(T.rename(columns={"team_id": "opponent_team_id", **{c: "o" + c for c in e}}), on=["game_id", "opponent_team_id"], how="left").sort_values(["t", "game_id"], kind="stable").reset_index(drop=True)
    by = [P.athlete_id, P.yr]; P["ng"] = P.groupby(by).cumcount(); prev = P.groupby(by)[FORM].shift()
    n = prev.notna().groupby(by).cumsum(); mean = prev.fillna(0).groupby(by).cumsum() / n.where(n > 0); near = prev.groupby(by).ewm(halflife=4).mean().reset_index(level=[0, 1], drop=True).sort_index()
    last = P[~P.next].groupby(["athlete_id", "yr"])[FORM].mean().add_prefix("l_").reset_index(); last["yr"] += 1
    P = pd.concat([P, mean.add_prefix("a_"), near.add_prefix("r_")], axis=1).merge(last, on=["athlete_id", "yr"], how="left")
    X = ["ng", "hm", *e, *["o" + c for c in e], *["a_" + c for c in FORM], *["r_" + c for c in FORM], *["l_" + c for c in FORM]]
    return P, X

def boost(x, y, new, n):
    return sum(HistGradientBoostingRegressor(loss="poisson", max_iter=200, learning_rate=.05, max_leaf_nodes=16, min_samples_leaf=100, max_features=.6, random_state=s).fit(x, y).predict(new) for s in range(n)) / n

def project(tab, X, season, new):
    """market → (projection, chance of k or fewer for k = 0, 1, 2...) for each row of `new`, learned from earlier seasons."""
    tr = tab[(tab.yr < season) & ~tab.next & (tab.ng >= MIN_GAMES) & (tab.a_mn >= MIN_MINUTES)]; tr = tr.sample(min(len(tr), 150_000), random_state=1); fold = tr.yr.values % 3; out = {}
    for m, c in MARKETS.items():
        y = tr[c].values; seen = np.zeros(len(tr))
        for f in range(3): seen[fold == f] = boost(tr[X][fold != f], y[fold != f], tr[X][fold == f], 2)
        mu = boost(tr[X], y, new[X], 5); o = np.argsort(seen, kind="stable"); s, did = np.log(np.maximum(seen[o], .02)), y[o]; dist = []
        for p in np.log(np.maximum(mu, .02)):
            w = slice(np.searchsorted(s, p - 3 * NEAR), np.searchsorted(s, p + 3 * NEAR)); g = np.exp(-.5 * ((s[w] - p) / NEAR) ** 2)
            n = np.bincount(did[w].astype(int), weights=g, minlength=2); c_ = np.cumsum(n) / n.sum(); dist.append([round(float(x), 3) for x in c_[: int(np.searchsorted(c_, .995)) + 1]])
        out[m] = (mu, dist)
    return out

def under(dist, line):
    """Chance of finishing under the line, pushes left out. model-unders.mjs has the same sum."""
    at = lambda k: 0.0 if k < 0 else dist[k] if k < len(dist) else 1.0
    lo, hi = at(int(np.ceil(line)) - 1), 1 - at(int(np.floor(line)))
    return lo / (lo + hi) if lo + hi else 0.5

def pulls(site):
    """The last pull before tip-off of every game: { id, home, away, commence, at, props }."""
    games = {}
    for f in sorted(glob.glob(f"{site}/extra-lines/sgo-props/cbb/*.json")):
        s = json.load(open(f))
        for g in s["games"]:
            if s["at"] < g["commence"]: games[g["id"]] = dict(g, at=s["at"])
    return list(games.values())

def team_of(name, teams):
    """The ESPN team a sportsbook's name means, or None when two fit as well."""
    w = words(name); best = sorted(((max(len(w & words(n)) / len(w | words(n)) for n in t[1:3] if n), i) for i, t in teams.items()), reverse=True)
    return int(best[0][1]) if best[0][0] >= .5 and best[0][0] > best[1][0] else None

def main():
    a = argparse.ArgumentParser(); a.add_argument("--site", required=True); a.add_argument("--backtest", action="store_true"); a.add_argument("--out"); a = a.parse_args()
    day = datetime.datetime.now(datetime.timezone.utc); season = day.year + (day.month >= 7); label = f"{season - 1}-{season % 100:02d}"
    teams = json.load(open(f"{a.site}/cbb/season-{label}.json"))["teams"]; P = load(season); board = pulls(a.site)
    if a.backtest:
        tab, X = features(P); rows = []; now = tab[tab.yr == season]
        for g in board:
            ids = {s: team_of(g[s], teams) for s in ("home", "away")}
            q = now[((now.t - pd.Timestamp(g["commence"])).abs() < 6 * HOUR) & now.team_id.isin([x for x in ids.values() if x])]
            for n, side, st, line, o, u, book in g["props"]:
                if st in STAT_IDS and u is not None:
                    r = q[q.k == key(n)]
                    if len(r) == 1: rows.append((r.index[0], g["commence"], n, STAT_IDS[st], line, o, u, book))
        B = pd.DataFrame(rows, columns="i d n m line o u book".split()); new = tab.loc[B.i.unique()]; got = project(tab, X, season, new); at = {i: j for j, i in enumerate(new.index)}
        B["act"] = [tab.at[i, MARKETS[m]] for i, m in zip(B.i, B.m)]; B["ng"] = [tab.at[i, "ng"] for i in B.i]; B["mu"] = [got[m][0][at[i]] for i, m in zip(B.i, B.m)]; B["pu"] = [under(got[m][1][at[i]], l) for i, m, l in zip(B.i, B.m, B.line)]
        B.to_pickle(a.out or "backtest.pkl"); return
    # games still to come, as rows still to play: everyone who has played for either team this season
    soon, rows, names = pd.Timestamp(day), [], P[P.yr == season].sort_values("t").drop_duplicates("athlete_id", keep="last")
    for i, g in enumerate(b for b in board if pd.Timestamp(b["commence"]) > soon):
        h, v = team_of(g["home"], teams), team_of(g["away"], teams)
        if not h or not v: print("no team for", g["away"], "@", g["home"]); continue
        for r in names[names.team_id.isin([h, v])].itertuples(): rows.append(dict(game_id=-1 - i, athlete_id=r.athlete_id, team_id=r.team_id, opponent_team_id=v if r.team_id == h else h, athlete_display_name=r.athlete_display_name, k=r.k, yr=season, t=pd.Timestamp(g["commence"]), hm=int(r.team_id == h), next=True, pull=g["id"]))
    players = []
    if rows:
        tab, X = features(pd.concat([P, pd.DataFrame(rows)], ignore_index=True)); new = tab[tab.next & (tab.ng >= MIN_GAMES)]; got = project(tab, X, season, new)
        for j, r in enumerate(new.itertuples()): players.append(dict(id=str(r.athlete_id), n=r.athlete_display_name, t=teams[str(r.team_id)][0], g=r.pull, m={m: [round(float(mu[j]), 2), dist[j]] for m, (mu, dist) in got.items()}))
    body = dict(season=label, updated=day.strftime("%Y-%m-%dT%H:%M:%SZ"), through=P.t.max().strftime("%Y-%m-%dT%H:%MZ"), players=players); out = a.out or f"{a.site}/cbb/projections.json"
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True); json.dump(body, open(out, "w"), separators=(",", ":")); print(f"{len({p['g'] for p in players})} games, {len(players)} players, box scores through {body['through']}")

if __name__ == "__main__": main()

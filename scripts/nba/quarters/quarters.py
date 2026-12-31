"""NBA 1st-quarter points, rebounds and assists: our chance of every posted number, and the picks where a price looks off.

  python3 scripts/nba/quarters/quarters.py --site SITE --history HISTORY --cache DIR

SITE is a checkout of props-site (nba/upcoming.json, nba/period-props/, markets/nba/), HISTORY of props-history (nba/ and
nba-lines/). Writes SITE/nba/quarters-<season>.json. No odds requests: it reads prices already pulled.

The model learns from every game since 2022-23 how often a player reaches a number in the 1st quarter: his full-game line,
his recent 1st quarters and full games, minutes, the spread and total, home or road. Each pick keeps the first price it
showed, and the last price before tip-off is saved beside it, because the edge is in the early price. Backtest of this code:
  over/unders, points (2025-26, Oct 21 to Dec 1)          opening prices 349-272 (+9.6%), last prices 324-277 (+1.6%)
  "X or more", mostly plus prices (2026-27 to Dec 30)     opening prices 284-299 (+8.6%), last prices 132-166 (-5.4%)
Two part seasons, so it's tracked, not a star. Books post no 1st-half player props for the NBA; if one does, it's saved
but not bet.
"""
import argparse, collections, datetime, glob, gzip, json, os, re, unicodedata, urllib.request
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier

PBP = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_nba_pbp/play_by_play_{}.parquet"
STATS = {"Points": "PTS", "Rebounds": "REB", "Assists": "AST"}
FULL = {"Total Points": "Points", "Total Rebounds": "Rebounds", "Total Assists": "Assists"}
TWO_WAY, ONE_WAY = 0.02, 0.05  # the edge a pick needs: averaged with the book's chance, or ours alone when only one side is posted
MARKS = np.array([1, 2, 3, 4, 5, 6, 8, 10])
FEATURES = ["need", "line", "aq", "aq20", "af", "am", "sp", "tot", "home", "hit", "lr"]

decimal = lambda p: np.where(np.asarray(p, float) > 0, 1 + np.asarray(p, float) / 100, 1 + 100 / np.abs(np.asarray(p, float)))
logit = lambda p: np.log(p / (1 - p))


def key(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))
    return re.sub(r"(jr|sr|ii|iii|iv)$", "", re.sub(r"[^a-z]", "", s))


def label(year):
    return f"{year - 1}-{str(year)[2:]}"


def first_quarters(year, cache, fresh):
    """Every player's 1st-quarter points, rebounds and assists, from play-by-play. `year` is the season's last year."""
    path = os.path.join(cache, f"nba-pbp-{year}.parquet")
    if fresh or not os.path.exists(path):
        urllib.request.urlretrieve(PBP.format(year), path)
    q = pd.read_parquet(path, columns=["game_id", "period_number", "type_text", "scoring_play", "score_value", "athlete_id_1", "athlete_id_2"])
    who = lambda s: s.astype("Int64").astype(str)
    kind, made = q.type_text.fillna("").str.lower(), q.scoring_play.astype(bool)
    pts = q[made & q.athlete_id_1.notna()]
    ast = q[made & q.athlete_id_2.notna() & ~kind.str.contains("free")]
    reb = q[kind.str.contains("rebound") & q.athlete_id_1.notna() & ~kind.str.contains("team")]
    z = pd.concat([pts.assign(a=who(pts.athlete_id_1), v=pts.score_value.astype(float), k="Points"), ast.assign(a=who(ast.athlete_id_2), v=1.0, k="Assists"), reb.assign(a=who(reb.athlete_id_1), v=1.0, k="Rebounds")])
    z = z[z.period_number == 1].assign(g=lambda x: x.game_id.astype(str))
    return z.groupby(["g", "a", "k"]).v.sum().rename("q1").reset_index(), set(q.game_id.astype(str))


def main_line(rows):
    """A player's main full-game line from every line a book listed: the most evenly priced one."""
    both = [x for x, e in rows.items() if e[0] and e[1]]
    if both:
        return min(both, key=lambda x: abs(rows[x][0]) + abs(rows[x][1]))
    xs = sorted(x for x in rows if x % 1)
    return xs[len(xs) // 2] if xs else None


def history(folder, cache, season, extra=()):
    """One row per player, game and stat, in date order, with only what was known before tip-off. `extra`: games to come."""
    rows, quarters, seen, names = [], [], set(), {}
    for year in range(2023, season + 1):
        q, games = first_quarters(year, cache, year == season)
        quarters.append(q)
        seen |= games
        lines = {x["id"]: x for x in json.load(open(f"{folder}/nba-lines/nba-lines-{label(year)}.json"))}
        for text in gzip.open(f"{folder}/nba/{label(year)}.jsonl.gz", "rt"):
            d = json.loads(text)
            sp, tot = ((lines.get(d["id"]) or {}).get("close") or [None, None])[:2]
            posted = collections.defaultdict(dict)
            for book in d["books"].values():
                for r in book["rows"]:
                    v = r.get("cur") or r.get("op")
                    if r.get("a") and r["t"] in FULL and v and v[0] is not None:
                        e = posted[(str(r["a"]), FULL[r["t"]])].setdefault(v[0], [None, None])
                        e[0], e[1] = v[1] if v[1] is not None else e[0], v[2] if v[2] is not None else e[1]
            for a, x in (d.get("box") or {}).items():
                if x.get("n"):
                    names[key(x["n"])] = a
                s = x.get("s") or {}
                if x.get("dnp") or not s.get("MIN") or s["MIN"] in ("0", "--"):
                    continue
                home = x["tm"] == d["home"]["abbr"]
                for k, c in STATS.items():
                    p = posted.get((a, k))
                    rows.append((d["id"], d["date"], a, k, home, None if sp is None else sp if home else -sp, tot, float(s["MIN"]), float(s[c]), main_line(p) if p else None))
    rows = [r for r in rows if r[0] in seen]
    done = {(r[0], r[2]) for r in rows}
    games_done = {r[0] for r in rows}
    for r in extra(names) if callable(extra) else extra:
        if r[0] not in games_done:
            rows.append(r)
    X = pd.DataFrame(rows, columns="g date a k home sp tot min full line".split()).merge(pd.concat(quarters), on=["g", "a", "k"], how="left")
    X["q1"] = np.where(X["min"].isna(), np.nan, X.q1.fillna(0))
    X[["sp", "tot", "line"]] = X[["sp", "tot", "line"]].astype(float)
    X = X.sort_values("date", kind="stable").reset_index(drop=True)
    by = X.groupby(["a", "k"], sort=False)
    for name, col, half in (("aq", "q1", 8), ("af", "full", 8), ("am", "min", 5), ("aq20", "q1", 25)):
        X[name] = by[col].transform(lambda s: s.shift().ewm(halflife=half, min_periods=3).mean())
    for t in MARKS:
        X[f"h{t}"] = by.q1.transform(lambda s: (s.shift() >= t).astype(float).where(s.shift().notna()).ewm(halflife=15, min_periods=5).mean())
    return X, names, done, games_done


def features(Z, need):
    need = np.asarray(need, float)
    r = pd.DataFrame({c: Z[c].astype(float).values for c in ("line", "aq", "aq20", "af", "am", "sp", "tot", "home")})
    r["need"] = need
    r["hit"] = Z[[f"h{t}" for t in MARKS]].values[np.arange(len(Z)), np.abs(MARKS[None, :] - need[:, None]).argmin(1)]
    r["lr"] = np.log((need + 0.5) / (np.where(np.isnan(r.line), r.af, r.line) * 0.26 + 0.5))
    return r[FEATURES]


def chances(X, k, before, ask, needs):
    """The chance of `needs` or more for each row of `ask`, learned from games before a date."""
    tr = X[(X.k == k) & (X.date < before) & X.q1.notna() & X.aq.notna() & (X.am > 14)]
    marks = range(1, 13 if k == "Points" else 6)
    m = HistGradientBoostingClassifier(max_iter=300, learning_rate=0.05, max_leaf_nodes=20, min_samples_leaf=300, l2_regularization=5, monotonic_cst=[-1, 1, 0, 0, 0, 0, 0, 0, 0, 0, -1], random_state=0)
    m.fit(pd.concat([features(tr, np.full(len(tr), t)) for t in marks]), np.concatenate([tr.q1.values >= t for t in marks]))
    return m.predict_proba(features(ask, needs))[:, 1]


def picks_from(O):
    """The best price per player and stat that beats our number. O: g a k line over under book p."""
    O = O.copy()
    two = (O.over.notna() & O.under.notna()).values
    o, u = decimal(O.over.fillna(100)), decimal(O.under.fillna(100))
    book = (1 / o) / (1 / o + 1 / u)
    mix = 1 / (1 + np.exp(-(logit(O.p.clip(0.02, 0.98)) + logit(book)) / 2))
    eo, eu = np.where(two, mix * o - 1, O.p * o - 1), np.where(two, (1 - mix) * u - 1, -1)
    eo = np.where(O.over.isna(), -1, eo)
    over = eo > eu
    O["two"], O["edge"], O["side"] = two, np.maximum(eo, eu), np.where(over, "over", "under")
    O["price"], O["chance"] = np.where(over, O.over, O.under), np.where(two, np.where(over, mix, 1 - mix), O.p)
    O = O[O.edge > np.where(O.two, TWO_WAY, ONE_WAY)]
    # a price on both sides was tested on more bets, so it goes first
    return O.sort_values(["two", "edge"], ascending=False).drop_duplicates(["g", "a", "k"])


def main_run(site, folder, cache, season, now):
    os.makedirs(cache, exist_ok=True)
    path = f"{site}/nba/quarters-{label(season)}.json"
    old = json.load(open(path)) if os.path.exists(path) else {}
    picks = old.get("picks", [])
    games = [g for g in json.load(open(f"{site}/nba/upcoming.json")) if g["date"] > now[:16]]
    pulls = {}
    for f in sorted(glob.glob(f"{site}/nba/period-props/*.json"))[-4:]:
        for g in json.load(open(f))["games"]:
            pulls[(key(g["home"]), g["commence"][:10])] = g  # the newest pull of each game wins
    full = {}
    for f in glob.glob(f"{site}/markets/nba/games/*.json"):
        if os.path.basename(f)[:10] >= now[:8] + "01" or os.path.basename(f)[:10] >= (pd.Timestamp(now) - pd.Timedelta(days=2)).strftime("%Y-%m-%d"):
            g = json.load(open(f))
            full[(key(g["home"]), g["commence"][:10])] = g.get("full") or [None, None]
    offers, who = [], {}

    def upcoming(names):
        out = []
        for g in games:
            at = (key(g["home"]["name"]), g["date"][:10])
            sp, tot = full.get(at) or [None, None]
            line = {(key(p[0]), p[2]): p[3] for p in g["props"]}
            team = {key(p[0]): p[1] for p in g["props"]}
            for a, name, tm, k, need, price in g.get("q1", []):
                who[(g["id"], str(a))] = (name, tm)
                offers.append((g["id"], str(a), k, need - 0.5, price, None, "draftkings"))
            for name, part, k, books in (pulls.get(at) or {}).get("pp", []):
                a = names.get(key(name))
                if part != "1q" or k not in STATS or not a:
                    continue
                who.setdefault((g["id"], a), (name, team.get(key(name), "")))
                offers.extend((g["id"], a, k, float(v[0]), v[1], v[2], b) for b, v in books.items() if v[0] is not None and v[0] % 1)
            for (gid, a), (name, tm) in who.items():
                if gid == g["id"] and tm:
                    home = tm == g["home"]["abbr"]
                    for k in STATS:
                        out.append((gid, g["date"], a, k, home, None if sp is None else sp if home else -sp, tot, None, None, line.get((key(name), k))))
        return out

    X, names, played, finished = history(folder, cache, season, upcoming)
    got = X[X["min"].notna()].set_index(["g", "a", "k"]).q1
    for p in picks:
        if p.get("result") or p["game"] not in finished:
            continue
        if (p["game"], p["id"]) not in played:
            p["result"], p["units"] = "void", 0
            continue
        n = float(got.get((p["game"], p["id"], p["stat"]), 0))
        won = n > p["line"] if p["side"] == "over" else n < p["line"]
        p["got"], p["result"] = n, "win" if won else "loss"
        p["units"] = round(float(decimal(p["price"])) - 1, 3) if won else -1
        if p.get("last"):
            p["lastUnits"] = round(float(decimal(p["last"])) - 1, 3) if won else -1
    new = 0
    O = pd.DataFrame(offers, columns="g a k line over under book".split())
    if len(O):
        O[["over", "under"]] = O[["over", "under"]].astype(float)
        O = O[(O.over.isna() | (O.over.abs() >= 100)) & (O.under.isna() | (O.under.abs() >= 100)) & (O.over.notna() | O.under.notna())]
        # the newest price at each open pick's own number: the last one before tip-off stays
        latest = {(r.g, r.a, r.k, r.line, r.book): (r.over, r.under) for r in O.itertuples()}
        for p in picks:
            v = latest.get((p["game"], p["id"], p["stat"], p["line"], p["book"]))
            v = v and v[0 if p["side"] == "over" else 1]
            if not p.get("result") and v and v == v:
                p["last"] = int(v)
        rows = X[X["min"].isna()].drop_duplicates(["g", "a", "k"]).set_index(["g", "a", "k"])
        found = []
        for k, z in O.groupby("k"):
            z = z[[t in rows.index for t in zip(z.g, z.a, z.k)]]
            if len(z):
                ask = rows.loc[list(zip(z.g, z.a, z.k))].reset_index()
                keep = (ask.aq.notna() & (ask.am > 10)).values
                if keep.any():
                    found.append(z[keep].assign(p=chances(X, k, now[:10], ask[keep], np.ceil(z.line.values[keep]))))
        taken = {(p["game"], p["id"], p["stat"]) for p in picks}
        info = {g["id"]: g for g in games}
        for r in picks_from(pd.concat(found)).itertuples() if found else []:
            if (r.g, r.a, r.k) in taken:
                continue
            g, (name, tm) = info[r.g], who[(r.g, r.a)]
            picks.append(dict(game=r.g, commence=g["date"], away=g["away"]["abbr"], home=g["home"]["abbr"], id=r.a, name=name, team=tm, stat=r.k, side=r.side, line=float(r.line), price=int(r.price), last=int(r.price), book=r.book, both=bool(r.two), chance=round(float(r.chance), 3), edge=round(float(r.edge), 3), at=now))
            new += 1
    count = lambda q, c="units": [sum(p["result"] == "win" for p in q), sum(p["result"] == "loss" for p in q), round(sum(p.get(c, 0) for p in q), 2)]
    done = [p for p in picks if p.get("result") in ("win", "loss")]
    record = {n: dict(first=count(q), last=count(q, "lastUnits")) for n, q in (("both", [p for p in done if p["both"]]), ("one", [p for p in done if not p["both"]]))}
    json.dump(dict(season=label(season), updated=now, record=record, picks=picks), open(path, "w"), separators=(",", ":"))
    print(len(games), "games,", len(O), "prices,", new, "new picks, record", record)
    for p in picks[-new:] if new else []:
        print("  ", p["name"], p["stat"], p["side"], p["line"], p["price"], p["book"], f"{p['chance']:.0%} edge {p['edge']:.1%}")


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--site", required=True)
    a.add_argument("--history", required=True)
    a.add_argument("--cache", default="cache")
    a = a.parse_args()
    t = datetime.datetime.now(datetime.timezone.utc)
    main_run(a.site, a.history, a.cache, t.year + (t.month >= 9), t.strftime("%Y-%m-%dT%H:%M:%SZ"))

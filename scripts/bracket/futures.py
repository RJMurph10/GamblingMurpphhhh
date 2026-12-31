"""College basketball futures, men's and women's: every team's chance to make the tournament, the Sweet 16, the Final
Four and the final, and to win it all, from simulated finishes to the season.

  python3 scripts/bracket/futures.py --out DIR      write DIR/m.json and DIR/w.json (daily job: college-futures.yml)
  python3 scripts/bracket/futures.py --fit DIR      refit futures-params.json from past schedules, DIR/{m,w}YYYY.parquet

Until the field is set, each simulated season: (1) moves every team's rating to where it could finish, using how
ratings moved from the same point of past seasons (some of last season's rating counts early on); (2) gives every
conference's automatic bid to a random tournament winner, better teams more often; (3) fills the at-large bids and
seeds from rating with the committee's usual disagreement; (4) plays the bracket with the bracket page's win chances.
Once brackets.json has this year's real field, that field is used.
"""
import argparse, collections, datetime, json, os
import numpy as np
import pandas as pd
import bracket as B

PARAMS = os.path.join(B.HERE, "futures-params.json")
MARKS = [80, 60, 45, 30, 15, 1]  # days before the field is set
SELECTION = {2027: "2027-03-14"}
SIMS = 20000
MARKETS = ["field", "sweet16", "finalFour", "final", "champion"]


def tidy(d):
    d = d.copy()
    d["day"] = pd.to_datetime(d["date"], utc=True).dt.tz_convert("US/Eastern").dt.strftime("%Y-%m-%d")
    for c in ("home_score", "away_score"):
        d[c] = pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["ncaa"] = d.tournament_id.astype(str).str.split(".").str[0] == "22"
    return d.drop_duplicates("id").sort_values("date")


def played(d, before):
    return d[(d.home_score + d.away_score > 0) & (d.day < before) & ~d.ncaa]


def conferences(d):
    c = collections.defaultdict(collections.Counter)
    for side in ("home", "away"):
        for t, k in zip(d[f"{side}_id"].astype(str), d[f"{side}_conference_id"]):
            if k == k and k:
                c[t][int(k)] += 1
    out = {t: x.most_common(1)[0][0] for t, x in c.items()}
    size = collections.Counter(out.values())
    return {t: k for t, k in out.items() if size[k] >= 5}


def marks(p, days):
    """Settings for this many days out, between the fitted points."""
    x = MARKS[::-1]
    return [float(np.interp(days, x, [p["drift"][str(m)][i] for m in x])) for i in range(3)]


def simulate(teams, rating, prev, conf, w, p, days, lg, year, bids, sims=SIMS, seed=11):
    """Share of simulated seasons in which each team gets to each stage: {market: array over teams}."""
    rng = np.random.default_rng(seed)
    a, b, sd = marks(p, days)
    now = np.array([rating[t] for t in teams])
    old = np.array([prev.get(t, -10.0) for t in teams])
    leagues = np.array([conf.get(t, 0) for t in teams])
    n, out = len(teams), {k: np.zeros(len(teams)) for k in MARKETS}
    line = np.full(64, 0)
    for i, s in enumerate(B.ORDER * 4):
        line[i] = s
    slot_seed = line
    slots_of = [np.where(slot_seed == s)[0] for s in range(1, 17)]
    logs = np.log(slot_seed)
    hosts = (slot_seed <= 4).astype(float) if lg == "w" and year >= 2015 and year != 2021 else np.zeros(64)
    done = 0
    while done < sims:
        m = min(1000, sims - done)
        done += m
        final = a * now + b * old + sd * rng.standard_normal((m, n))
        crowned = np.zeros((m, n), bool)
        gum = p["conference"] * final + rng.gumbel(size=(m, n))
        for c in set(leagues) - {0}:
            ix = np.where(leagues == c)[0]
            crowned[np.arange(m), ix[gum[:, ix].argmax(1)]] = True
        eye = final + p["committee"] * rng.standard_normal((m, n))
        large = np.where(crowned | (leagues == 0), -99, eye)
        k = bids - len(set(leagues) - {0})
        cut = -np.partition(-large, k - 1, axis=1)[:, k - 1 : k]
        inside = crowned | (large >= cut)
        order = np.argsort(-np.where(inside, eye, -99), axis=1)[:, :bids]
        rows = np.arange(m)[:, None]
        np.add.at(out["field"], order.ravel(), 1)
        # opening round: the lowest champions play each other, and so do the last at-large teams in
        games = bids - 64
        if games:
            lose = np.zeros((m, bids), bool)
            champ = crowned[rows, order]
            for r in range(m):
                low, last = np.where(champ[r])[0], np.where(~champ[r])[0]
                half = games // 2
                for group in (low[len(low) - 2 * half :], last[len(last) - 2 * (games - half) :]):
                    g = rng.permutation(group)
                    x, y = g[::2], g[1::2]
                    gap = (final[r, order[r, x]] - final[r, order[r, y]]) * w[0]
                    lose[r, np.where(rng.random(len(x)) < 1 / (1 + np.exp(-gap)), y, x)] = True
            order = order[~lose].reshape(m, 64)
        place = np.zeros((m, 64), int)
        for s in range(16):
            mix = rng.permuted(np.tile(slots_of[s], (m, 1)), axis=1)
            place[rows, mix] = order[:, 4 * s : 4 * s + 4]
        pts = final[rows, place] * w[0] + old[place] * w[1] - logs * w[2]
        cur = np.tile(np.arange(64), (m, 1))
        for rnd in range(6):
            x, y = cur[:, ::2], cur[:, 1::2]
            gap = pts[rows, x] - pts[rows, y] + (w[3] * (hosts[x] - hosts[y]) if rnd < 2 else 0)
            cur = np.where(rng.random(x.shape) < 1 / (1 + np.exp(-gap)), x, y)
            key = {1: "sweet16", 3: "finalFour", 4: "final", 5: "champion"}.get(rnd)
            if key:
                np.add.at(out[key], place[rows, cur].ravel(), 1)
    return {k: v / sims for k, v in out.items()}


def fit(folder, before=9999, cache={}):
    """How ratings moved, how often the better team wins its conference, how far the committee strays from ratings."""
    past, result = B.load_past(), {}
    for lg in "mw":
        moves, conf_rows, picks = collections.defaultdict(list), [], []
        for year in range(2004, min(before, B.SEASON)):
            t = past.get(f"{lg}{year}")
            if not t:
                continue
            for m, rows in season(folder, lg, year)["moves"].items():
                moves[m] += rows
            conf_rows += season(folder, lg, year)["champs"]
            picks += season(folder, lg, year)["picks"]
        drift = {}
        for m in MARKS:
            z = np.array(moves[m])
            c, *_ = np.linalg.lstsq(z[:, :2], z[:, 2], rcond=None)
            drift[str(m)] = [round(float(x), 4) for x in (*c, np.std(z[:, 2] - z[:, :2] @ c))]
        ks = np.arange(0.05, 0.6, 0.01)
        like = [sum(k * r[i] - np.log(np.exp(k * r).sum()) for r, i in conf_rows) for k in ks]
        # at-large teams: in or out against the year's cut line
        from math import erf

        gap, got = np.array(picks).T
        cdf = np.vectorize(lambda x: 0.5 * (1 + erf(x / 2**0.5)))
        ss = np.arange(0.5, 8, 0.1)
        fitn = [np.sum(np.log(np.clip(np.where(got > 0, cdf(gap / s), 1 - cdf(gap / s)), 1e-9, 1))) for s in ss]
        result[lg] = dict(drift=drift, conference=round(float(ks[int(np.argmax(like))]), 3), committee=round(float(ss[int(np.argmax(fitn))]), 2))
    return result


_seasons = {}


def season(folder, lg, year):
    if (lg, year) in _seasons:
        return _seasons[(lg, year)]
    d = tidy(pd.read_parquet(f"{folder}/{lg}{year}.parquet"))
    t = B.load_past()[f"{lg}{year}"]
    field = {x[0] for x in t["teams"]}
    start = min(d[d.ncaa].day)
    cut = str((pd.Timestamp(start) - pd.Timedelta(days=3)).date())  # about when the field is set
    end, _ = B.rate(played(d, start))
    path = f"{folder}/{lg}{year - 1}.parquet"
    before = tidy(pd.read_parquet(path)) if os.path.exists(path) else None
    prev = B.rate(played(before, "9999"))[0] if before is not None else {}
    conf = conferences(d)
    real = [x for x in end if x in conf]
    at = {}
    moves = {}
    for m in MARKS:
        r, _ = B.rate(played(d, str((pd.Timestamp(cut) - pd.Timedelta(days=m)).date())))
        at[m] = r
        moves[m] = [(r[x], prev.get(x, -10.0), end[x]) for x in real if x in r]
    champs, winners = [], set()
    games = played(d, start)
    for c in set(conf.values()):
        ids = [x for x in real if conf[x] == c]
        g = games[games.home_id.astype(str).isin(ids) & games.away_id.astype(str).isin(ids)]
        if not len(g):
            continue
        z = g.iloc[-1]
        win = str(z.home_id if z.home_score > z.away_score else z.away_id)
        if win in field:
            champs.append((np.array([end[x] for x in ids]), ids.index(win)))
            winners.add(win)
    rest = sorted((x for x in real if x not in winners), key=lambda x: -end[x])
    k = sum(x in field for x in rest)
    line = (end[rest[k - 1]] + end[rest[k]]) / 2
    picks = [(end[x] - line, float(x in field)) for x in rest[: 3 * k]]
    _seasons[(lg, year)] = dict(moves=moves, champs=champs, picks=picks, at=at, prev=prev, conf=conf, field=field, bids=len({x for r in d[d.ncaa][["home_id", "away_id"]].astype(str).values for x in r}))
    return _seasons[(lg, year)]


def backtest(folder, m, years=range(2010, B.SEASON), sims=4000):
    past, rows = B.load_past(), []
    for lg in "mw":
        for year in years:
            t = past.get(f"{lg}{year}")
            if not t:
                continue
            s, p = season(folder, lg, year), fit(folder, year)[lg]
            teams = [x for x in s["at"][m] if x in s["conf"]]
            bids = s["bids"] if 64 <= s["bids"] <= 68 else 64
            sim = simulate(teams, s["at"][m], s["prev"], s["conf"], B.learn(past, lg, year), p, m, lg, year, bids, sims)
            ids = [x[0] for x in t["teams"]]
            got = lambda k: {ids[i] for i in t["results"][64 - (64 >> k) : 64 - (64 >> (k + 1))]}
            real = dict(field=s["field"], sweet16=got(1), finalFour=got(3), final=got(4), champion=got(5))
            rank = sorted(range(len(teams)), key=lambda i: -sim["champion"][i])
            won = next(iter(real["champion"]))
            pos = next((i for i, j in enumerate(rank) if teams[j] == won), None)
            for k in MARKETS:
                rows += [(lg, year, k, float(sim[k][i]), x in real[k], teams[i]) for i, x in enumerate(teams)]
            print(lg, year, m, "winner ranked", None if pos is None else pos + 1, f"{sim['champion'][rank[pos]]:.1%}" if pos is not None else "", flush=True)
    return pd.DataFrame(rows, columns=["lg", "year", "market", "p", "hit", "team"])


def run(out):
    past, params = B.load_past(), json.load(open(PARAMS))
    site = json.load(open(B.OUT))
    os.makedirs(out, exist_ok=True)
    year = B.SEASON
    for lg in "mw":
        d = tidy(B.raw_games(lg, year))
        last = tidy(B.raw_games(lg, year - 1))
        # a rating covers finished games only, never one still being played
        done = played(d[d.status_type_completed.fillna(False).astype(bool)], "9999")
        r, names = B.rate(done)
        prev = B.rate(played(last, "9999"))[0]
        conf = conferences(d)
        wl = collections.Counter(np.where(done.home_score > done.away_score, done.home_id, done.away_id).astype(str))
        n = collections.Counter([*done.home_id.astype(str), *done.away_id.astype(str)])
        w = B.learn(past, lg, year)
        real = site["past"].get(f"{lg}{year}")
        if real:
            ids = [t[0] for t in real["teams"]]
            at = lambda k: np.array([x[k] for x in real["reach"]]) / 100
            sim, teams = dict(field=np.ones(64), sweet16=at(1), finalFour=at(3), final=at(4), champion=at(5)), ids
        else:
            teams = [t for t in r if t in conf]
            days = max(1, (pd.Timestamp(SELECTION[year]) - pd.Timestamp(done.day.max())).days)
            sim = simulate(teams, r, prev, conf, w, params[lg], days, lg, year, 76)
        keep = sorted((i for i in range(len(teams)) if real or sim["field"][i] >= 0.01), key=lambda i: (-sim["champion"][i], -sim["finalFour"][i], -sim["sweet16"][i], -sim["field"][i]))
        rows = [[teams[i], names[teams[i]], conf.get(teams[i], 0), wl[teams[i]], n[teams[i]] - wl[teams[i]], round(float(r[teams[i]]), 1), *[round(float(sim[k][i]), 4) for k in MARKETS]] for i in keep]
        data = dict(season=year, through=done.day.max(), sims=SIMS, fieldSet=bool(real), teams=rows)
        json.dump(data, open(f"{out}/{lg}.json", "w"), separators=(",", ":"), ensure_ascii=False)
        print(lg, done.day.max(), len(done), "games", len(rows), "teams", [(x[1], f"{x[3]}-{x[4]}", x[5:]) for x in rows[:10]])


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--out")
    a.add_argument("--fit")
    a = a.parse_args()
    if a.fit:
        json.dump(fit(a.fit), open(PARAMS, "w"), indent=1)
    if a.out:
        run(a.out)

"""March Madness brackets, men's and women's.

  python3 scripts/bracket/bracket.py past           rebuild every past bracket (backtest, each year learned from earlier years only)
  python3 scripts/bracket/bracket.py now            today's team ratings for the coming tournament
  python3 scripts/bracket/bracket.py fill FIELD.json   fill in this year's brackets once the field is out

FIELD.json: {"m": [64 entries], "w": [...]}, each entry [espn team id, seed], region by region in bracket order
(1,16,8,9,5,12,4,13,6,11,3,14,7,10,2,15); regions 1 and 2 meet in the Final Four, as do 3 and 4. The 2027
field is 76: for each of the 12 opening-round games (March 16-17) put the better-rated team in, then swap and refill
if the other one wins.  An entry can carry a third number: points to
take off the team's rating for an injury the season's results don't show yet.

What it uses: a rating from every game's score (margins past 25 count as 25, home court 3.5 points), last season's
final rating, and the seed. How much each one counts is learned from the tournaments before that year (2003 on).
Travel, recent form and closing spreads were tried and didn't help. Points: 10-20-40-80-160-320.
Data: sportsdataverse schedules (ESPN), seeds from danvk/march-madness-data and FiveThirtyEight (CC BY 4.0).
"""
import gzip, json, math, os, sys, urllib.request
import numpy as np
from scipy.optimize import minimize

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../src/data/shared/brackets.json")
SEASON = 2027
VALUE = [10, 20, 40, 80, 160, 320]
SLOT_ROUND = np.array([k for k in range(6) for _ in range(32 >> k)])
PTS = np.array(VALUE)[SLOT_ROUND]
ORDER = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15]
FIRST_TEST = 2010
PUBLIC = 1.35  # assumption: the public picks favorites more often than they win


def edge(a, b, home):
    """What separates two teams: rating, last season's rating, seed, home court (women's first two rounds)."""
    return [a[3] - b[3], a[4] - b[4], math.log(b[2]) - math.log(a[2]), home]


SEED_ONLY = [False, False, True, False]


def learn(past, lg, before, use=(True,) * 4):
    X, y = [], []
    for key, t in past.items():
        if key[0] != lg or int(key[1:]) >= before:
            continue
        for a, b, margin, home in t["games"]:
            X.append(edge(t["teams"][a], t["teams"][b], home))
            y.append(float(margin > 0))
    X = np.array(X) * np.array(use)
    y = np.array(y)
    X, y = np.r_[X, -X], np.r_[y, 1 - y]
    s = X.std(0) + 1e-9
    Z, sign = X / s, 2 * y - 1
    loss = lambda w: np.logaddexp(0, -sign * (Z @ w)).sum() + 0.5 * w @ w
    grad = lambda w: -(Z.T @ (sign / (1 + np.exp(sign * (Z @ w))))) + w
    return minimize(loss, np.zeros(4), jac=grad, method="BFGS").x / s * np.array(use)


def chances(teams, w, lg, year):
    """[0] neutral floor, [1] rounds one and two; row beats column."""
    hosts = lg == "w" and year >= 2015 and year != 2021
    M = np.zeros((2, 64, 64))
    for a in range(64):
        for b in range(64):
            for k in (0, 1):
                home = (teams[a][2] <= 4) - (teams[b][2] <= 4) if k and hosts else 0
                M[k, a, b] = 0 if a == b else 1 / (1 + math.exp(-np.dot(edge(teams[a], teams[b], home), w)))
    return M


def reach(M):
    cur, out = np.ones(64), []
    for k in range(6):
        P, nx, sz = M[int(k < 2)], np.zeros(64), 1 << k
        for s in range(0, 64, 2 * sz):
            A, B = slice(s, s + sz), slice(s + sz, s + 2 * sz)
            nx[A] = cur[A] * (P[A, B] @ cur[B])
            nx[B] = cur[B] * (P[B, A] @ cur[A])
        out.append(nx)
        cur = nx
    return np.array(out)


def best_bracket(value, champ=None):
    """The bracket (63 winners, round by round) worth the most; value[round, team]."""

    def go(s, sz, k):
        if sz == 1:
            return {s: (0.0, {})}
        a, b = go(s, sz // 2, k - 1), go(s + sz // 2, sz // 2, k - 1)
        top = lambda d: max(d.values(), key=lambda z: z[0])
        out = {}
        for side, other in ((a, top(b)), (b, top(a))):
            for t, (v, p) in side.items():
                out[t] = (v + other[0] + value[k, t], {**p, **other[1], (k, s // sz): t})
        return out

    z = go(0, 64, 5)
    pick = z[champ] if champ is not None else max(z.values(), key=lambda v: v[0])
    return [int(pick[1][(k, i)]) for k in range(6) for i in range(32 >> k)]


def play(M, n, rng, power=1.0):
    out, cur, o = np.zeros((n, 63), int), np.tile(np.arange(64), (n, 1)), 0
    for k in range(6):
        a, b = cur[:, ::2], cur[:, 1::2]
        p = M[int(k < 2)][a, b]
        p = p**power / (p**power + (1 - p) ** power)
        cur = np.where(rng.random(p.shape) < p, a, b)
        out[:, o : o + cur.shape[1]] = cur
        o += cur.shape[1]
    return out


def points(brackets, results):
    b, r = np.asarray(brackets), np.asarray(results)
    out = np.zeros((len(b), len(r)), np.int16)
    for i in range(0, len(b), 250):
        out[i : i + 250] = ((b[i : i + 250, None, :] == r[None]) * PTS).sum(2)
    return out


def three(M, seeds_only, sims=6000, people=4000):
    """Safe = most expected points. Balanced = best shot at winning a pool of about 50. Upsets = best shot in a big
    pool (500), with a different champion than the safe one, who still wins it at least 5% of the time."""
    rng = np.random.default_rng(7)
    R = reach(M)
    crowd = play((M + seeds_only) / 2, people, rng, PUBLIC)
    picked = np.array([[np.mean(crowd[:, SLOT_ROUND == k] == t) * (32 >> k) for t in range(64)] for k in range(6)])
    V = np.array(VALUE)[:, None]
    safe = best_bracket(V * R)
    champs = [int(t) for t in np.argsort(-R[5])[:10] if R[5][t] >= 0.05]
    found = {tuple(safe)}
    for lam in (0, 0.35, 0.7):
        found |= {tuple(best_bracket(V * (R - lam * picked * R**0.5), c)) for c in champs}
    B = [safe] + [list(b) for b in found if list(b) != safe]
    games = play(M, sims, rng)
    mine, theirs = points(B, games), np.sort(points(crowd, games), axis=0)
    ahead = np.array(
        [
            [(np.searchsorted(theirs[:, q], m, "left") + np.searchsorted(theirs[:, q], m, "right")) / 2 / people for q, m in enumerate(row)]
            for row in mine
        ]
    )
    balanced = B[int(np.argmax((ahead**49).mean(1)))]
    big = (ahead**499).mean(1)
    other = [i for i in range(len(B)) if B[i][62] != safe[62]]
    upsets = B[max(other, key=lambda i: big[i])] if other else safe
    return R, dict(safe=safe, balanced=balanced, upsets=upsets)


def favorites(teams, results):
    """Average points for picking the better seed everywhere, coin flips between equal seeds."""
    rng, seeds, out = np.random.default_rng(3), np.array([t[2] for t in teams]), []
    for _ in range(500):
        e, cur, b = seeds + rng.random(64) / 2, np.arange(64), []
        while len(cur) > 1:
            cur = np.where(e[cur[::2]] < e[cur[1::2]], cur[::2], cur[1::2])
            b += list(cur)
        out.append(b)
    return int(round(points(out, [results]).mean()))


def entry(teams, lg, year, past):
    M = chances(teams, learn(past, lg, year), lg, year)
    S = chances(teams, learn(past, lg, year, SEED_ONLY), lg, year)
    R, picks = three(M, S)
    return dict(
        teams=[[t[0], t[1], t[2]] for t in teams],
        picks=picks,
        # chance each team gets through each round, in percent
        reach=[[round(100 * float(R[k][i]), 1) for k in range(6)] for i in range(64)],
    )


def load_past():
    return json.load(gzip.open(os.path.join(HERE, "tournaments.json.gz"), "rt"))


def games_of(lg, year):
    import pandas as pd

    name, sex = ("mbb", "mens") if lg == "m" else ("wbb", "womens")
    path = f"/tmp/{name}_{year}.parquet"
    base = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
    urllib.request.urlretrieve(f"{base}/espn_{sex}_college_basketball_schedules/{name}_schedule_{year}.parquet", path)
    d = pd.read_parquet(path)
    for c in ("home_score", "away_score"):
        d[c] = pd.to_numeric(d[c], errors="coerce").fillna(0)
    d = d[(d.home_score + d.away_score > 0) & d.status_type_completed.fillna(False).astype(bool)].drop_duplicates("id")
    return d


def rate(d):
    """Every team's rating in points against an average team, from the scores."""
    h, a = d.home_id.astype(str).values, d.away_id.astype(str).values
    ids = sorted(set(h) | set(a))
    I = {t: i for i, t in enumerate(ids)}
    H, A = np.array([I[t] for t in h]), np.array([I[t] for t in a])
    neutral = d.neutral_site.fillna(False).astype(bool).values
    y = np.clip((d.home_score - d.away_score).values.astype(float) - np.where(neutral, 0, 3.5), -25, 25)
    n = len(ids)
    M = np.zeros((n, n))
    for r, c, v in ((H, H, 1), (A, A, 1), (H, A, -1), (A, H, -1)):
        np.add.at(M, (r, c), v)
    M[np.diag_indices(n)] += 2
    r = np.linalg.solve(M, np.bincount(H, y, n) - np.bincount(A, y, n))
    r -= np.mean(np.sort(r)[-360:])
    names = {**dict(zip(h, d.home_location)), **dict(zip(a, d.away_location))}
    return dict(zip(ids, r)), names


def save(data):
    json.dump(data, open(OUT, "w"), separators=(",", ":"), ensure_ascii=False)


def main():
    past, cmd = load_past(), sys.argv[1]
    data = json.load(open(OUT)) if os.path.exists(OUT) else {}
    if cmd == "past":
        data["past"] = {}
        for lg in "mw":
            for year in range(FIRST_TEST, SEASON):
                t = past.get(f"{lg}{year}")
                if not t:
                    continue
                e = entry(t["teams"], lg, year, past)
                e.update(results=t["results"], favorites=favorites(t["teams"], t["results"]))
                data["past"][f"{lg}{year}"] = e
                p = {k: int(points([b], [t["results"]])[0, 0]) for k, b in e["picks"].items()}
                print(lg, year, p, "favorites", e["favorites"], {k: t["teams"][b[62]][1] for k, b in e["picks"].items()}, "won", t["teams"][t["results"][62]][1], flush=True)
    else:
        rated = {}
        for lg in "mw":
            now = games_of(lg, SEASON)
            now = now[now.tournament_id.astype(str).str.split(".").str[0] != "22"]
            r, names = rate(now)
            rated[lg] = (r, rate(games_of(lg, SEASON - 1))[0], names, str(now.date.max())[:10], len(now))
        if cmd == "now":
            data["now"] = {}
            for lg, (r, prev, names, day, n) in rated.items():
                w = learn(past, lg, SEASON)
                # the seed isn't known yet, so this is the rating and last season's only
                score = {t: x + prev.get(t, -10) * w[1] / w[0] for t, x in r.items()}
                top = sorted(score, key=lambda t: -score[t])[:16]
                data["now"][lg] = dict(day=day, teams=[[t, names[t], round(float(r[t]), 1)] for t in top])
                print(lg, day, n, "games", [(names[t], round(float(r[t]), 1), round(float(prev.get(t, -10)), 1)) for t in top])
        else:
            field = json.load(open(sys.argv[2]))
            for lg, rows in field.items():
                r, prev, names, *_ = rated[lg]
                assert len(rows) == 64 and [x[1] for x in rows] == ORDER * 4, "field isn't in bracket order"
                teams = [[str(x[0]), names[str(x[0])], x[1], float(r[str(x[0])]) - (x[2] if len(x) > 2 else 0), float(prev.get(str(x[0]), -10))] for x in rows]
                data["past"][f"{lg}{SEASON}"] = e = entry(teams, lg, SEASON, past)
                print(lg, {k: [teams[i][1] for i in b[56:]] for k, b in e["picks"].items()})
    save(data)


if __name__ == "__main__":
    main()

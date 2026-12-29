"""Fits what each box score stat is worth, from NBA and WNBA plus-minus. Run by hand; writes hoops_weights.json."""
from hoops import *
def fit(ys, lam=60, lgs=("nba", "wnba")):
    X, Y, V = [], [], []
    for lg in lgs:
        for y in ys:
            a = season(lg, y, 0); a = a[a["min"] >= 200]; r = np.column_stack([100 * a[c] / a.poss for c in FE]); t = 100 * a.pm / a.poss - a.net * 100 / (a.poss / a["min"] * MIN[lg]); w = a["min"].values
            r = r - np.average(r, axis=0, weights=w); X.append(r); Y.append((t - np.average(t, weights=w)).values); V.append(w / w.mean())
    X, Y, V = np.vstack(X), np.concatenate(Y), np.concatenate(V); s = np.sqrt(np.average(X ** 2, axis=0, weights=V)); Z = X / s
    b = np.linalg.solve(Z.T @ (Z * V[:, None]) + lam * np.eye(len(FE)), Z.T @ (Y * V)) / s; return dict(zip(FE, b.round(3).tolist()))
if __name__ == "__main__":
    for tr in (range(2018, 2023), range(2022, 2027)): print(fit(tr))
    # does it hold up? fit on 2018 to 2022, then predict each later season's on-court results from the season before
    w = fit(range(2018, 2023)); R = []
    for lg in ("nba", "wnba"):
        for y in (2023, 2024, 2025):
            a, b = season(lg, y, 0, w), season(lg, y + 1, 0, w); j = a.join(b, rsuffix="_b", how="inner"); j = j[(j["min"] > 600) & (j["min_b"] > 600)]; t = 100 * j.pm_b / j.poss_b - j.net_b; gs = (j.pts + .4 * (j.fga - j.fgx) - .7 * j.fga - .4 * j.ftx + .7 * j.orb + .3 * j.drb + j.stl + .7 * j.ast + .7 * j.blk - .4 * j.pf - j.tov)
            R.append((lg, y, len(j), round(j.raw.corr(t), 2), round((gs / j["min"]).corr(t), 2), round((j.pts / j.gp).corr(t), 2), round((100 * j.pm / j.poss - j.net).corr(t), 2)))
    print("league, year, n, corr with NEXT season's on-court margin: ours, game score, points per game, plus-minus itself"); [print(*r) for r in R]
    json.dump(fit(range(2018, 2027)), open(W, "w")); print(open(W).read())

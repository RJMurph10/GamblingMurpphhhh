"""NHL shot-quality model: team, goalie and player ratings from every shot, for win chances, totals and saves.

`condense` turns a season of play-by-play into small per-game tables. `Ratings` reads a matchup from earlier games
only (`features`) and learns a game after it's played (`add`), so the live job and the backtest run the same code.
Data: sportsdataverse / fastRhockey play-by-play with expected goals (CC BY 4.0).
Research: research/nhl/shot_quality.
"""
from collections import Counter, defaultdict

import numpy as np
import pandas as pd

MOVED = {"PHX": "ARI", "UTA": "ARI", "ATL": "WPG"}  # one name per franchise
ON = [f"{t}_on_{i}_id" for t in ("home", "away") for i in range(1, 7)]
COLUMNS = ["event_type", "event_team_type", "period", "game_seconds", "home_score", "away_score", "event_player_1_id",
           "empty_net", "home_skaters", "away_skaters", "game_id", "home_abbr", "away_abbr", "home_goalie_id",
           "away_goalie_id", "xg", "game_date"] + ON
# how much more (or less) each side creates at 5 on 5 when behind or ahead by 1, 2, 3+ (home minus away score)
SCORES = range(-3, 4)


def franchise(abbr):
    return MOVED.get(abbr, abbr)


def condense(path):
    """(teams, goalies, skaters): one row a team, goalie or skater per regular season or playoff game."""
    import pyarrow.parquet as pq

    have = pq.ParquetFile(path).schema_arrow.names
    d = pd.read_parquet(path, columns=[c for c in COLUMNS if c in have])
    d["game_id"] = d.game_id.astype(str)
    d = d[d.game_id.str[4:6].isin(["02", "03"])].reset_index(drop=True)
    for c in ["game_seconds", "home_score", "away_score", "home_skaters", "away_skaters", "xg", "period"]:
        d[c] = pd.to_numeric(d[c], errors="coerce")
    d = d[~((d.period >= 5) & (d.game_id.str[4:6] == "02"))].reset_index(drop=True)  # shootouts
    last = d.groupby("game_id").cumcount(ascending=False) == 0
    d["dur"] = np.where(last, 0, d.game_seconds.shift(-1) - d.game_seconds).clip(0, 120)
    home = d.event_team_type == "home"
    before = lambda c: d.groupby("game_id")[c].shift().fillna(0)
    d["lead"] = (before("home_score") - before("away_score")).clip(-3, 3)
    hk, ak, hg, ag = d.home_skaters, d.away_skaters, d.home_goalie_id.notna(), d.away_goalie_id.notna()
    both = hg & ag
    d["state"] = np.select(
        [(hk == 5) & (ak == 5) & both, (hk > ak) & both & (ak >= 3) & (ak < 5) & (hk >= 4),
         (ak > hk) & both & (hk >= 3) & (hk < 5) & (ak >= 4), ~both], ["5", "h", "a", "e"], "o")
    shot = d.event_type.isin(["SHOT", "MISSED_SHOT", "GOAL"])
    d["en"] = d.empty_net.fillna(False).astype(bool) | ((d.state == "e") & shot & np.where(home, ~ag, ~hg))
    info = d.groupby("game_id").agg(date=("game_date", "first"), h=("home_abbr", "first"), a=("away_abbr", "first"))
    games, teams = d.game_id.unique(), []
    for side, mine in (("home", home), ("away", ~home)):
        me, op = ("h", "a") if side == "home" else ("a", "h")
        z, w = d[shot & mine], pd.DataFrame(index=games)
        goal, sog = (z.event_type == "GOAL") * 1.0, z.event_type.isin(["SHOT", "GOAL"]) * 1.0
        one, xg = pd.Series(1.0, z.index), z.xg.fillna(0)
        s = lambda k, v: v[k].groupby(z.game_id[k]).sum()
        five, ne = z.state == "5", ~z.en
        w["g5"], w["xp"], w["x"], w["g"] = s(five, goal), s(z.state == me, xg), s(ne, xg), s(ne, goal)
        w["sog"], w["goals"], w["hd"] = s(ne, sog), s(one > 0, goal), s(five & (xg >= 0.15), one)
        for k in SCORES:
            q = five & (z.lead == k)
            w[f"x5_{k}"], w[f"f5_{k}"] = s(q, xg), s(q, one)
            q = (d.state == "5") & (d.lead == k)
            w[f"t5_{k}"] = d.dur[q].groupby(d.game_id[q]).sum()
        t = d.dur.groupby([d.game_id, d.state]).sum().unstack(fill_value=0)
        for name, state in (("t5", "5"), ("tp", me), ("ts", op)):
            w[name] = t[state] if state in t else 0.0
        w["tt"], w["side"] = t.sum(axis=1), side
        teams.append(w.fillna(0).rename_axis("gid").reset_index())
    teams = pd.concat(teams).merge(info, left_on="gid", right_index=True)
    goalies = []
    for side, theirs in (("home", ~home), ("away", home)):
        c = f"{side}_goalie_id"
        z = d[shot & theirs & d[c].notna() & ~d.en]
        q = pd.DataFrame(dict(gid=z.game_id, id=z[c].astype(float).astype(int), x=z.xg.fillna(0),
                              g=(z.event_type == "GOAL") * 1.0, so=z.event_type.isin(["SHOT", "GOAL"]) * 1.0))
        q = q.groupby(["gid", "id"]).sum().reset_index()
        t = d[d[c].notna()]
        t = t.dur.groupby([t.game_id, t[c].astype(float).astype(int)]).sum().rename("toi").rename_axis(["gid", "id"])
        goalies.append(t.reset_index().merge(q, on=["gid", "id"], how="left").fillna(0).assign(side=side))
    goalies = pd.concat(goalies)
    five = d[d.state == "5"]
    xg = five.xg.where(shot[five.index], 0).fillna(0)
    h, a = xg.where(home[five.index], 0), xg.where(~home[five.index], 0)
    on = []
    for c in ON:
        if c not in d:
            continue
        side, k = c[:4], five[c].notna()
        on.append(pd.DataFrame(dict(gid=five.game_id[k], id=pd.to_numeric(five[c][k]).astype(int), side=side,
                                    t=five.dur[k], xf=(h if side == "home" else a)[k], xa=(a if side == "home" else h)[k])))
    skaters = pd.concat(on).groupby(["gid", "side", "id"]).sum().reset_index()
    skaters = skaters[~skaters.id.isin(set(goalies.id))]
    z = d[shot & ~d.en & d.event_player_1_id.notna()]
    own = pd.DataFrame(dict(gid=z.game_id, id=pd.to_numeric(z.event_player_1_id).astype(int), ix=z.xg.fillna(0)))
    skaters = skaters.merge(own.groupby(["gid", "id"]).sum().reset_index(), on=["gid", "id"], how="left").fillna(0)
    return teams, goalies, skaters


# rating: (step, share kept over the summer, minutes it is counted on)
RATED = {
    "x5s": ("x5", 0.03, 0.7, "t5"), "x5f": ("x5", 0.07, 0.6, "t5"), "f5": ("f5", 0.04, 0.7, "t5"),
    "g5": ("g5", 0.02, 0.7, "t5"), "xp": ("xp", 0.02, 0.7, "tp"), "x": ("x", 0.04, 0.7, "tt"),
    "gs": ("g", 0.025, 0.7, "tt"), "gf": ("g", 0.06, 0.6, "tt"), "sog": ("sog", 0.04, 0.7, "tt"),
    "hd": ("hd", 0.03, 0.7, "t5"), "pen": ("pen", 0.02, 0.7, None),
}
START = {"x5": 2.4, "f5": 41, "g5": 2.4, "xp": 6.5, "x": 2.6, "g": 2.6, "sog": 29.5, "hd": 3.4, "pen": 6}
FLOOR = {"t5": 1200, "tp": 60, "tt": 3000}
SOLO = 300 * 60  # ice time before a skater's own numbers count for half


def adjust_table(teams):
    """{(side, stat, lead): factor}: puts every 5-on-5 shot on the footing of an average score."""
    out = {}
    for side, g in teams.groupby("side"):
        for stat in ("x5", "f5"):
            base = sum(g[f"{stat}_{k}"].sum() for k in SCORES) / g.t5.sum()
            for k in SCORES:
                rate = g[f"{stat}_{k}"].sum() / max(g[f"t5_{k}"].sum(), 1)
                out[f"{side}|{stat}|{k}"] = float(base / max(rate, 1e-9))
    return out


class Ratings:
    """Everything known before a game. `features(home, away, season, day)` reads, `add(game)` learns."""

    def __init__(self, adjust):
        self.adjust = adjust
        self.off, self.deff = defaultdict(float), defaultdict(float)
        self.level = {k: [START[v[0]] * 1.04, START[v[0]] * 0.96] for k, v in RATED.items()}
        self.season = {}
        self.days, self.played = defaultdict(list), Counter()
        self.goalies, self.starts = defaultdict(lambda: [0.0, 0.0]), defaultdict(list)
        self.skaters, self.lineup, self.usual = defaultdict(lambda: np.zeros(4)), {}, {}
        self.finish, self.rink = defaultdict(lambda: [0.0, 0.0]), defaultdict(lambda: [0.0, 0.0])
        self.totals = []
        self.log = defaultdict(list)  # goalie: (saves, shots, minutes, day) of his last starts

    def _turn(self, team, season):
        """New season: ratings slide back toward average."""
        if self.season.get(team) != season:
            for k, (_, _, keep, _) in RATED.items():
                self.off[k, team] *= keep
                self.deff[k, team] *= keep
            self.season[team] = season

    def saved(self, goalie):
        """Goals saved above expected, per expected goal faced, pulled toward zero."""
        q = self.goalies[goalie]
        return q[0] / (q[1] + 70)

    def likely_goalie(self, team, day):
        """The usual mix of recent starters; last night's rarely goes again."""
        z = [q for q in self.starts[team] if day - q[1] < 200][-15:]
        if not z:
            return 0.0
        w = Counter()
        for j, (g, _) in enumerate(z):
            w[g] += 0.93 ** (len(z) - j)
        if day - z[-1][1] == 1 and len(w) > 1:
            w[z[-1][0]] *= 0.25
        return sum(v * self.saved(g) for g, v in w.items()) / sum(w.values())

    def _skater(self, p):
        q = self.skaters[p]
        m = q[0] + SOLO
        return (q[1] - q[2]) / m * 3600, (q[3] + SOLO * 0.00018) / m * 3600

    def features(self, home, away, season, day, playoff=False, goalie=None):
        """day: days since 1970. goalie: {"h": id, "a": id} once they're known."""
        home, away = franchise(home), franchise(away)
        f = {"home": home, "away": away, "season": season, "playoff": float(playoff)}
        for t in (home, away):
            self._turn(t, season)
        for k in RATED:
            lh, la = self.level[k]
            f[f"h_{k}"] = lh + self.off[k, home] + self.deff[k, away]
            f[f"a_{k}"] = la + self.off[k, away] + self.deff[k, home]
        for s, t in (("h", home), ("a", away)):
            z = self.days[t]
            f[s + "_rest"] = min(5, day - z[-1]) if z else 5
            f[s + "_busy"] = sum(day - q <= 5 for q in z[-4:])
            g = (goalie or {}).get(s)
            f[s + "_gk"] = self.saved(g) if g else self.likely_goalie(t, day)
            last = self.lineup.get(t) or {}
            ice = sum(last.values()) or 1
            v = [(m, *self._skater(p)) for p, m in last.items()]
            f[s + "_on"] = 5 * sum(m * a for m, a, _ in v) / ice
            f[s + "_ix"] = 5 * sum(m * b for m, _, b in v) / ice
            q = self.finish[t]
            f[s + "_fin"] = q[0] / (q[1] + 60)
        q = self.rink[home]
        f["rink"] = q[0] / (q[1] + 40)
        f["games"] = min(self.played[home, season], self.played[away, season])
        f["goals200"] = float(np.mean(self.totals[-200:])) if len(self.totals) >= 50 else np.nan
        f["b2h"], f["b2a"] = float(f["h_rest"] == 1), float(f["a_rest"] == 1)
        return f

    def goalie_row(self, f, side, goalie, day):
        """One starter's matchup for his saves, or None before his fifth start. `with_game` adds the game's forecast."""
        z = self.log[goalie]
        if len(z) < 5:
            return None
        other = "a" if side == "h" else "h"
        saves, shots = [q[0] for q in z], [q[1] for q in z]
        team = f["home"] if side == "h" else f["away"]
        recent = Counter(g for g, _ in self.starts[team][-20:])
        return {
            "home": float(side == "h"), "s10": np.mean(saves[-10:]), "s3": np.mean(saves[-3:]), "s1": saves[-1],
            "sa10": np.mean(shots[-10:]), "min1": z[-1][2], "since": min(day - z[-1][3], 30), "rest": f[side + "_rest"],
            "orest": f[other + "_rest"], "backup": float(bool(recent) and recent.most_common(1)[0][0] != goalie),
            "gk": self.saved(goalie), "o_sog": f[other + "_sog"], "o_f5": f[other + "_f5"], "o_x": f[other + "_x"],
            "o_hd": f[other + "_hd"], "t_sog": f[side + "_sog"], "o_pen": f[other + "_pen"],
        }

    def add(self, f, h, a, goalies, skaters, day, total):
        """f: the game's own `features`; h, a: its team rows; total: goals, a shootout counting as one."""
        home, away, season = f["home"], f["away"], f["season"]
        for k, (stat, step, _, minutes) in RATED.items():
            for j, (me, side, o, d) in enumerate(((h, "home", home, away), (a, "away", away, home))):
                weight = 1.0
                if stat == "pen":
                    v = (a if side == "home" else h)["tp"] / 60
                else:
                    if stat in ("x5", "f5"):
                        n = sum(me[f"{stat}_{q}"] * self.adjust[f"{side}|{stat}|{q}"] for q in SCORES)
                    else:
                        n = me[stat]
                    v = n / max(me[minutes], FLOOR[minutes]) * 3600
                    if minutes == "tp":
                        weight = min(1.5, me["tp"] / 300)
                e = v - f[("h_" if j == 0 else "a_") + k]
                self.off[k, o] += step * weight * e
                self.deff[k, d] += step * weight * e
                self.level[k][j] += 0.003 * e
        for r in goalies:
            q, keep = self.goalies[r["id"]], 0.985 if r["toi"] > 1200 else 1
            q[0], q[1] = q[0] * keep + r["x"] - r["g"], q[1] * keep + r["x"]
            if r["toi"] > 1200:
                self.log[r["id"]] = (self.log[r["id"]] + [(r["so"] - r["g"], r["so"], r["toi"] / 60, day)])[-10:]
        for side, t in (("home", home), ("away", away)):
            mine = [r for r in goalies if r["side"] == side]
            if mine:
                self.starts[t] = (self.starts[t] + [(max(mine, key=lambda r: r["toi"])["id"], day)])[-20:]
            now = {}
            for p, s, t5, xf, xa, ix in skaters:
                if s == side:
                    q = self.skaters[p]
                    q *= 0.985
                    q += (t5, xf, xa, ix)
                    now[p] = t5
            if now:
                self.lineup[t] = now
        q = self.rink[home]
        q[0], q[1] = q[0] * 0.99 + total - h["x"] - a["x"], q[1] * 0.99 + 1
        for t, r in ((home, h), (away, a)):
            q = self.finish[t]
            q[0], q[1] = q[0] * 0.985 + r["g"] - r["x"], q[1] * 0.985 + 1
            self.days[t] = (self.days[t] + [day])[-6:]
            self.played[t, season] += 1
        self.totals = (self.totals + [total])[-200:]


def days_of(date):
    return (pd.Timestamp(date) - pd.Timestamp(0)).days


def walk(teams, goalies, skaters, adjust, weights=None):
    """Runs every game in order. Returns the ratings after the last one and each game's pregame row.
    With weights, also each starter's row for the saves model (`saves` is what he made)."""
    r, rows, starters = Ratings(adjust), [], []
    h = teams[teams.side == "home"].set_index("gid").sort_values("date", kind="stable")
    a = teams[teams.side == "away"].set_index("gid").loc[h.index]
    by_goalie, by_skater = defaultdict(list), defaultdict(list)
    for q in goalies.to_dict("records"):
        by_goalie[q["gid"]].append(q)
    for g, *rest in skaters[["gid", "id", "side", "t", "xf", "xa", "ix"]].itertuples(index=False):
        by_skater[g].append(rest)
    for gid, x, y in zip(h.index, h.to_dict("records"), a.to_dict("records")):
        season, day, post = int(gid[:4]) + 1, days_of(x["date"]), gid[4:6] == "03"
        f = r.features(x["h"], x["a"], season, day, post)
        total = x["goals"] + y["goals"] + (x["goals"] == y["goals"] and not post)
        start = {s: max((q for q in by_goalie[gid] if q["side"] == k), key=lambda q: q["toi"], default=None)
                 for s, k in (("h", "home"), ("a", "away"))}
        rows.append({"gid": gid, "date": x["date"], **f, "hg": x["goals"], "ag": y["goals"], "total": total,
                     **{f"{s}_start": q and q["id"] for s, q in start.items()},
                     **{f"{s}_gk_now": q and r.saved(q["id"]) for s, q in start.items()}})
        for s, q in start.items():
            row = q and weights and r.goalie_row(f, s, q["id"], day)
            if row:
                starters.append({"gid": gid, "season": season, "id": q["id"], **row, "saves": q["so"] - q["g"]})
        r.add(f, x, y, by_goalie[gid], by_skater[gid], day, total)
    rows, starters = pd.DataFrame(rows), pd.DataFrame(starters)
    return r, rows, with_game(starters, predict(rows[rows.goals200.notna()], weights)) if weights else starters


def with_game(starters, games):
    """Adds each starter's win chance and the game's expected goals; games: `predict`ed rows with a gid."""
    d = starters.merge(games[["gid", "p_shots", "goals"]], on="gid")
    return d.assign(win=np.where(d.home == 1, d.p_shots, 1 - d.p_shots))


SAVES = ["home", "s10", "s3", "s1", "sa10", "min1", "since", "rest", "orest", "backup", "gk", "o_sog", "o_f5", "o_x", "o_hd",
         "t_sog", "o_pen", "goals", "win"]


def fit_saves(d):
    from sklearn.ensemble import HistGradientBoostingRegressor as Trees

    return Trees(loss="poisson", max_depth=3, learning_rate=0.04, max_iter=120, min_samples_leaf=150, l2_regularization=10,
                 early_stopping=False, random_state=0).fit(d[SAVES], d.saves)


DIFF = ["x5s", "x5f", "f5", "g5", "xp", "pen", "gs", "gf", "hd", "gk", "on", "ix", "fin"]
SUMS = ["x5s", "x5f", "f5", "g5", "xp", "x", "gs", "gf", "hd", "pen", "gk", "ix", "fin"]
REST = ["b2h", "b2a", "h_busy", "a_busy", "playoff"]
WIN = [f"d_{k}" for k in DIFF] + REST
PLAIN = ["d_gs", "d_sog", "d_gk"] + REST  # goals, shots, goalie and rest: the second opinion
TOTAL = [f"s_{k}" for k in SUMS] + ["b2", "goals200", "playoff", "rink"]


def derive(d):
    d = d.copy()
    for k in set(DIFF) | {"sog"}:
        d[f"d_{k}"] = d[f"h_{k}"] - d[f"a_{k}"]
    for k in SUMS:
        d[f"s_{k}"] = d[f"h_{k}"] + d[f"a_{k}"]
    d["b2"] = d.b2h + d.b2a
    return d


def linear(d, w):
    """w: {"mean", "scale", "coef", "intercept", "columns"} from the fit."""
    return ((d[w["columns"]].to_numpy(float) - w["mean"]) / w["scale"]) @ np.array(w["coef"]) + w["intercept"]


def predict(d, w):
    """Home win chance from each model (before any price) and expected goals (a shootout winner counts as one)."""
    d = derive(d)
    s = lambda z: 1 / (1 + np.exp(-z))
    return d.assign(p_shots=s(linear(d, w["win"])), p_plain=s(linear(d, w["plain"])), goals=np.exp(linear(d, w["total"])))

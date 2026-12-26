"""NHL shots and blocked shots model: projected ice time x his rate per minute x what the opponent allows.

Same idea as nba_engine.py. Rows only know earlier games; missing teammates are regulars who missed the last
game. Trained on earlier seasons. Research: project doc nhl-props-nba-nfl-methods and research/nhl/props_model.
"""
import unicodedata
from collections import defaultdict

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as Trees

STATS = ["shots_on_goal", "goals", "assists", "hits", "blocked_shots", "power_play_goals"]
SHORT = ["sog", "g", "a", "hit", "blk", "ppg"]
LEAGUE = np.array([30, 3.1, 5.2, 22, 15, 0.6])  # a team's game, before any data
TARGETS = {"Shots on goal": "shots_on_goal", "Blocked shots": "blocked_shots"}
NAMES = (["pid", "home", "n", "em", "l1", "l3"] + [f"v_{k}" for k in SHORT] + [f"r_{k}" for k in SHORT]
         + ["sh1", "sh3", "ssd", "prest", "gap", "rest", "orest", "n3", "mp", "ms"] + [f"of_{k}" for k in SHORT]
         + [f"oa_{k}" for k in SHORT] + [f"tf_{k}" for k in SHORT] + ["tg", "posn"])
ICE = ["em", "l1", "l3", "n", "posn", "prest", "gap", "rest", "orest", "n3", "tg", "mp", "ms", "home", "v_ppg",
       "v_sog", "v_g"]
CONTEXT = ["mh", "posn", "home", "rest", "orest", "n3", "gap", "tg", "mp", "ms", "n"]
FEATURES = {
    "Shots on goal": ["v_sog", "r_sog", "sh1", "sh3", "ssd", "oa_sog", "tf_sog", "of_sog", "v_g"],
    "Blocked shots": ["v_blk", "r_blk", "of_sog", "oa_blk", "oa_sog", "tf_blk"],
}
BASE = {"Shots on goal": ("v_sog", "oa_sog"), "Blocked shots": ("v_blk", "of_sog")}
TREES_ICE = dict(max_depth=5, learning_rate=0.06, max_iter=180, min_samples_leaf=200, l2_regularization=5,
                 early_stopping=False, random_state=0)
TREES_STAT = dict(loss="poisson", max_depth=4, learning_rate=0.05, max_iter=220, min_samples_leaf=400,
                  l2_regularization=10, early_stopping=False, random_state=0)


def key(name):
    """"Alex Ovechkin" and "A. Ovechkin" -> "a|ovechkin" (box scores only give the initial)."""
    n = "".join(c for c in unicodedata.normalize("NFD", str(name)) if not unicodedata.combining(c)).lower()
    w = [x for x in n.replace(".", " ").replace("'", "").replace("-", " ").split() if x not in ("jr", "sr", "ii", "iii")]
    return w[0][0] + "|" + "".join(w[1:]) if len(w) > 1 else "".join(w)


def load(paths):
    d = pd.concat([pd.read_parquet(f, columns=["game_id", "season", "game_date", "home_away", "team_abbrev", "player_id",
                                               "player_name", "position", "toi"] + STATS) for f in paths])
    d = d[d.game_id.astype(str).str[4:6].isin(["02", "03"])].copy()  # regular season and playoffs
    t = d.toi.fillna("0:00").astype(str).str.split(":", expand=True)
    d["toi"] = pd.to_numeric(t[0], errors="coerce").fillna(0) + pd.to_numeric(t[1], errors="coerce").fillna(0) / 60
    d = d[(d.toi > 0) & d.position.notna()]  # goalies have no position
    d["season"] = d.season.astype(str).str[4:].astype(int)
    d["dt"] = pd.to_datetime(d.game_date)
    for c in STATS:
        d[c] = pd.to_numeric(d[c], errors="coerce").fillna(0.0)
    return d.sort_values(["dt", "game_id"])


class Walk:
    """Running averages for every skater and team. `rows` reads them, `add` updates them after a game."""

    def __init__(self):
        self.players, self.league = {}, [np.zeros(6), 1e-9]
        self.made = defaultdict(lambda: [np.zeros(6), 0.0])
        self.allowed = defaultdict(lambda: [np.zeros(6), 0.0])
        self.games = defaultdict(list)

    def missing(self, team, season):
        """Points and shots per game of regulars who missed the team's last game."""
        h = self.games[(team, season)][-10:]
        seen = defaultdict(list)
        for i, (_, ice) in enumerate(h):
            for p, m in ice.items():
                seen[p].append((i, m))
        pts = shots = 0.0
        for p, v in seen.items():
            if len(h) - 6 <= v[-1][0] < len(h) - 1 and len(v) >= 0.3 * len(h) and p in self.players:
                q, m = self.players[p], np.mean([x for _, x in v])
                pts += (q["v"][1] + q["v"][2]) / q["m"] * m
                shots += q["v"][0] / q["m"] * m
        return pts, shots

    def rest(self, team, season, day):
        h = self.games[(team, season)]
        return (day - h[-1][0]).days if h else 9, sum((day - z[0]).days <= 3 for z in h[-3:])

    def rows(self, day, ids, team, opp, season, home):
        lg = self.league[0] / self.league[1] if self.league[1] > 50 else LEAGUE
        rate = lambda z: (z[0] + lg * 8) / (z[1] + 8) / lg
        mine, theirs, faced = rate(self.made[team]), rate(self.made[opp]), rate(self.allowed[opp])
        (rest, n3), (orest, _), (mp, ms) = self.rest(team, season, day), self.rest(opp, season, day), self.missing(team, season)
        out = []
        for p in ids:
            q = self.players.get(p)
            if not q or q["n"] < 8:
                continue
            h, gap = q["h"], 0
            for z in reversed(self.games[(team, season)]):
                if p in z[1]:
                    break
                gap += 1
            out.append((p, float(home), q["n"], q["mw"] / q["w"], h[-1][0], np.mean([a[0] for a in h[-3:]]),
                        *(q["v"] / q["m"] * 60), *(q["r"] / q["rm"] * 60), h[-1][1], np.mean([a[1] for a in h[-3:]]),
                        np.std([a[1] for a in h[-15:]]), (day - q["d"]).days, gap, rest, orest, n3, mp, ms, *theirs, *faced,
                        *mine, q["tg"] if q["t"] == team else 0, float(q["pos"] == "D")))
        return out

    def add(self, day, season, box):
        """box: {team: (ids, stats, ice time, positions)} for one game."""
        for team, (ids, stats, ice, pos) in box.items():
            for i, p in enumerate(ids):
                q = self.players.setdefault(p, dict(n=0, v=np.zeros(6), m=1e-9, r=np.zeros(6), rm=1e-9, mw=0.0, w=0.0,
                                                    h=[], d=day, t=team, tg=0, pos=pos[i]))
                q["n"] += 1
                q["v"], q["m"] = q["v"] * 0.985 + stats[i], q["m"] * 0.985 + ice[i]
                q["r"], q["rm"] = q["r"] * 0.88 + stats[i], q["rm"] * 0.88 + ice[i]
                q["mw"], q["w"] = q["mw"] * 0.85 + ice[i], q["w"] * 0.85 + 1
                q["h"], q["d"], q["pos"] = (q["h"] + [(ice[i], stats[i][0])])[-20:], day, pos[i]
                q["tg"] = q["tg"] + 1 if q["t"] == team else 1
                q["t"] = team
            tot = stats.sum(0)
            for opp in box:
                if opp != team:
                    self.allowed[opp] = [self.allowed[opp][0] * 0.97 + tot, self.allowed[opp][1] * 0.97 + 1]
            self.made[team] = [self.made[team][0] * 0.97 + tot, self.made[team][1] * 0.97 + 1]
            self.league = [self.league[0] * 0.999 + tot, self.league[1] * 0.999 + 1]
            self.games[(team, season)].append((day, dict(zip(ids, ice))))


def history(d, rows_until):
    w, out = Walk(), []
    ids, ice, pos = d.player_id.to_numpy(), d.toi.to_numpy(float), d.position.to_numpy()
    stats, team, home = d[STATS].to_numpy(float), d.team_abbrev.to_numpy(), (d.home_away == "home").to_numpy()
    season, day = d.season.to_numpy(), d.dt.to_numpy()
    starts = np.flatnonzero(np.r_[True, d.game_id.to_numpy()[1:] != d.game_id.to_numpy()[:-1]])
    for a, b in zip(starts, np.r_[starts[1:], len(d)]):
        teams = list(dict.fromkeys(team[a:b]))
        if len(teams) != 2:
            continue
        when, sea = pd.Timestamp(day[a]), int(season[a])
        box, at = {}, {}
        for t in teams:
            k = a + np.flatnonzero(team[a:b] == t)
            at[t] = k
            box[t] = (ids[k], stats[k], ice[k], pos[k])
        if sea <= rows_until:
            for t, o in (teams, teams[::-1]):
                where = dict(zip(ids[at[t]], at[t]))
                for r in w.rows(when, ids[at[t]], t, o, sea, home[at[t][0]]):
                    i = where[r[0]]
                    out.append((int(d.game_id.iat[a]), sea, *r, ice[i], stats[i][0], stats[i][4]))
        w.add(when, sea, box)
    return w, pd.DataFrame(out, columns=["gid", "season"] + NAMES + ["toi", "shots_on_goal", "blocked_shots"])


def _derive(d):
    return d.assign(**{f"x_{m}": d[a] * d[b] * d.mh / 60 for m, (a, b) in BASE.items()})


def fit(t):
    """Ice time first, then each stat on ice time predicted by models that never saw that game."""
    t = t.reset_index(drop=True)
    fold, mh = (t.gid % 3).to_numpy(), np.zeros(len(t))
    for i in range(3):
        mh[fold == i] = Trees(**TREES_ICE).fit(t.loc[fold != i, ICE], t.toi[fold != i]).predict(t.loc[fold == i, ICE])
    models = {"ice": Trees(**TREES_ICE).fit(t[ICE], t.toi)}
    t = _derive(t.assign(mh=mh))
    for m, y in TARGETS.items():
        models[m] = Trees(**TREES_STAT).fit(t[CONTEXT + FEATURES[m] + [f"x_{m}"]], t[y])
    return models


def predict(models, d):
    d = _derive(d.assign(mh=models["ice"].predict(d[ICE])))
    for m in TARGETS:
        d[f"proj_{m}"] = models[m].predict(d[CONTEXT + FEATURES[m] + [f"x_{m}"]])
    return d

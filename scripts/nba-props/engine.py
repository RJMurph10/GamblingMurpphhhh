"""NBA prop model: how many minutes a player gets, his share of the chances, and what the opponent allows.

Features are built game by game in date order, so every row only knows earlier games. Who sits is what could be
known when betting: regulars who missed the last game, plus anyone listed out since. The model never sees who
actually played. Research: project docs nba-props-no-hindsight and research/nba/props.
"""
import re
import unicodedata
from collections import defaultdict

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as Trees

RAW = ["minutes", "field_goals_attempted", "field_goals_made", "three_point_field_goals_attempted",
       "three_point_field_goals_made", "free_throws_attempted", "free_throws_made", "offensive_rebounds",
       "defensive_rebounds", "rebounds", "assists", "steals", "blocks", "turnovers", "fouls", "points"]
KEYS = ["game_id", "season", "season_type", "game_date", "athlete_id", "athlete_display_name", "team_id",
        "team_abbreviation", "opponent_team_id", "starter", "home_away", "athlete_position_abbreviation"]
STATS = ["m2a", "m2m", "m3a", "m3m", "fta", "ftm", "orb", "drb", "ast", "stl", "blk", "tov", "pf"]
LEAGUE = np.array([54, 29, 35, 12.6, 22, 17.2, 10.5, 33, 26, 8, 5, 13.5, 19.0])  # a team's game, before any data
POSITION = {"C": 0, "PF": 1, "F": 1, "SF": 2, "G": 4, "SG": 3, "PG": 4}
MARKETS = {"Rebounds": "rebounds", "Assists": "assists", "Blocks": "blocks"}
NAMES = (["aid", "em", "ms", "l1", "l3", "rest", "n", "stp", "ret", "posn"] + [f"v_{c}" for c in STATS]
         + [f"r_{c}" for c in STATS] + ["ashare", "orshare", "drshare", "rsd", "asd", "outm", "outp", "outr", "outa",
         "outpos", "tfga", "tfgp"] + [f"o_{c}" for c in STATS] + [f"t_{c}" for c in STATS] + ["ot2", "ot3", "otov", "home"])
MINUTES = ["em", "ms", "l1", "l3", "rest", "n", "stp", "ret", "posn", "v_pf", "r_pf", "outm", "outpos", "home",
           "aspr", "spr", "tot"]
CONTEXT = ["mh", "outm", "outp", "outr", "outa", "outpos", "posn", "rest", "home", "spr", "tot", "imp", "stp", "ret"]
FEATURES = {
    "Rebounds": ["xreb", "xrr", "v_orb", "v_drb", "r_orb", "r_drb", "orshare", "drshare", "rsd", "o_orb", "o_drb",
                 "o_m2a", "o_m2m", "o_m3a", "o_m3m", "ot3", "t_m3a", "t_m2m", "r_m3a", "r_blk"],
    "Assists": ["xast", "xas2", "xar", "ashare", "v_ast", "r_ast", "asd", "tfga", "tfgp", "o_ast", "o_m2m", "o_m3m",
                "v_tov", "r_tov", "t_ast", "v_m2a", "v_m3a"],
    "Blocks": ["xblk", "xbr", "v_blk", "r_blk", "ot2", "ot3", "o_blk", "v_drb", "v_pf"],
}
TREES_MIN = dict(max_depth=5, learning_rate=0.06, max_iter=180, min_samples_leaf=150, l2_regularization=5,
                 early_stopping=False, random_state=0)
TREES_STAT = dict(loss="poisson", max_depth=4, learning_rate=0.05, max_iter=200, min_samples_leaf=300,
                  l2_regularization=10, early_stopping=False, random_state=0)


def norm(name):
    s = unicodedata.normalize("NFD", str(name).lower())
    return re.sub(r"\b(jr|sr|ii|iii|iv|v)\b", "", re.sub(r"[^a-z ]", "", s)).replace(" ", "")


def load(paths):
    """Box score rows (regular season and playoffs, players who played), oldest game first."""
    p = pd.concat([pd.read_parquet(f, columns=KEYS + RAW) for f in paths])
    p = p[p.season_type.isin([2, 3])].copy()
    for c in RAW:
        p[c] = pd.to_numeric(p[c], errors="coerce").fillna(0.0)
    p = p[p.minutes > 0]
    p["aid"] = pd.to_numeric(p.athlete_id).astype(int)
    p["gid"] = p.game_id.astype(str)
    p["dt"] = pd.to_datetime(p.game_date)
    p["m3a"], p["m3m"] = p.three_point_field_goals_attempted, p.three_point_field_goals_made
    p["m2a"], p["m2m"] = p.field_goals_attempted - p.m3a, p.field_goals_made - p.m3m
    p["fta"], p["ftm"], p["orb"] = p.free_throws_attempted, p.free_throws_made, p.offensive_rebounds
    p["drb"] = p.rebounds - p.offensive_rebounds
    p["ast"], p["stl"], p["blk"], p["tov"], p["pf"] = p.assists, p.steals, p.blocks, p.turnovers, p.fouls
    p["posn"] = p.athlete_position_abbreviation.map(POSITION).fillna(2)
    return p.sort_values(["dt", "game_id"])


class Walk:
    """Running averages for every player and team. `rows` reads them, `add` updates them after a game."""

    def __init__(self):
        self.players, self.league = {}, [np.zeros(13), 0.0]
        self.allowed = defaultdict(lambda: [np.zeros(13), 0.0])
        self.team = defaultdict(lambda: [np.zeros(13), 0.0])
        self.games = defaultdict(list)

    def average(self):
        return self.league[0] / self.league[1] if self.league[1] > 20 else LEAGUE

    def rotation(self, team, season):
        """Last 10 games: player -> (minutes, points, rebounds, assists, games since he played, games played)."""
        q = self.games[(team, season)][-10:]
        by = defaultdict(list)
        for i, g in enumerate(q):
            for a, v in g.items():
                by[a].append((i, v))
        return len(q), {a: (*np.mean([z[1] for z in v], axis=0), len(q) - 1 - v[-1][0], len(v)) for a, v in by.items()}

    def rows(self, day, ids, team, opp, season, home, out=frozenset()):
        lg, players = self.average(), self.players
        n, rot = self.rotation(team, season)
        absent = {} if n < 3 else {
            a: v for a, v in rot.items()
            if v[4] <= 5 and v[5] >= 0.3 * n and v[0] >= 15 and (v[4] >= 1 or a in out)}
        available = [a for a, v in rot.items() if v[4] == 0 and a not in out and a in players]
        missing = np.sum([v[:4] for v in absent.values()], axis=0) if absent else np.zeros(4)
        base = (lg[1] + lg[3]) / (lg[0] + lg[2]) * 150
        shots, makes = 0.0, 0.0
        for a in available:
            v = players[a]["v"]
            vol = (v[0] + v[2]) / players[a]["m"] * players[a]["mm1"]
            shots += vol
            makes += (v[1] + v[3] + base) / (v[0] + v[2] + 150) * vol
        rate = lambda z, k: (z[0] + lg * k) / (z[1] + k) / lg
        faced, own, theirs = rate(self.allowed[opp], 10), rate(self.team[team], 5), rate(self.team[opp], 5)
        res = []
        for a in ids:
            q = players.get(a)
            if not q or q["n"] < 5:
                continue
            em, h = q["mw"] / q["w"], q["h"]
            same = sum(v[0] for b, v in absent.items()
                       if b != a and abs((players[b]["pos"] if b in players else 2) - q["pos"]) <= 1)
            res.append((a, em, max(0.5, q["m2"] / q["w"] - em * em) ** 0.5, h[-1][0], np.mean([z[0] for z in h[-3:]]),
                        (day - q["d"]).days, q["n"], q["stp"], q["ret"], q["pos"], *(q["v"] / q["m"]), *(q["r"] / q["rm"]),
                        q["sa"][0] / max(q["sa"][1], 1), q["sr"][0] / max(q["sr"][1], 1), q["sr"][2] / max(q["sr"][3], 1),
                        np.std([z[1] for z in h[-15:]]), np.std([z[2] for z in h[-15:]]), *missing, same, shots,
                        makes / max(shots, 1e-6), *faced, *own, theirs[0], theirs[2], theirs[11], float(home)))
        return res

    def add(self, day, team, z, other):
        ids, box, mins = z["ids"], z["box"], z["min"]
        season, opp = z["season"], z["opp"]
        tot, ot, share = box.sum(0), other.sum(0), mins / 48
        miss, omiss = tot[0] + tot[2] - tot[1] - tot[3], ot[0] + ot[2] - ot[1] - ot[3]
        before = self.games[(team, season)][-6:]
        for i, a in enumerate(ids):
            q = self.players.setdefault(a, dict(
                n=0, v=np.zeros(13), m=1e-9, r=np.zeros(13), rm=1e-9, w=0.0, mw=0.0, m2=0.0, h=[], stp=0.0, ret=20,
                sa=np.zeros(2), sr=np.zeros(4), mm1=mins[i]))
            gap = 0
            for g in reversed(before):
                if a in g:
                    break
                gap += 1
            q["ret"] = 0 if gap >= 3 and q["n"] >= 5 else min(q["ret"] + 1, 20)  # games since a long absence
            q["n"] += 1
            q["v"], q["m"] = q["v"] * 0.985 + box[i], q["m"] * 0.985 + mins[i]
            q["r"], q["rm"] = q["r"] * 0.82 + box[i], q["rm"] * 0.82 + mins[i]
            q["w"], q["mw"], q["m2"] = q["w"] * 0.88 + 1, q["mw"] * 0.88 + mins[i], q["m2"] * 0.88 + mins[i] ** 2
            q["stp"], q["mm1"] = q["stp"] * 0.7 + 0.3 * z["st"][i], q["mm1"] * 0.88 + 0.12 * mins[i]
            q["pos"], q["d"] = z["pos"][i], day
            mates = max((tot[1] + tot[3] - box[i, 1] - box[i, 3]) * share[i], 0.1)
            q["sa"] = q["sa"] * 0.98 + [box[i, 8], mates]
            q["sr"] = q["sr"] * 0.98 + [box[i, 6], max(miss * share[i], 0.1), box[i, 7], max(omiss * share[i], 0.1)]
            q["h"] = (q["h"] + [(mins[i], box[i, 6] + box[i, 7], box[i, 8])])[-20:]
        for s in (self.allowed[opp], self.team[team]):
            s[0], s[1] = s[0] * 0.96 + tot, s[1] * 0.96 + 1
        self.league = [self.league[0] * 0.998 + tot, self.league[1] * 0.998 + 1]
        self.games[(team, season)].append(
            {a: np.array([mins[i], z["pts"][i], box[i, 6] + box[i, 7], box[i, 8]]) for i, a in enumerate(ids)})


def by_team(x):
    return {t: dict(ids=y.aid.to_numpy(), box=y[STATS].to_numpy(float), min=y.minutes.to_numpy(float),
                    pts=y.points.to_numpy(float), st=y.starter.fillna(False).to_numpy(float), pos=y.posn.to_numpy(float),
                    opp=y.opponent_team_id.iloc[0], home=y.home_away.iloc[0] == "home", season=y.season.iloc[0])
            for t, y in x.groupby("team_id", sort=False)}


def history(p, rows_until=None):
    """Walks every game. Returns the running averages and the training rows (seasons up to `rows_until`)."""
    w, out = Walk(), []
    for (day, gid), x in p.groupby(["dt", "gid"], sort=False):
        teams = by_team(x)
        if rows_until is None or x.season.iloc[0] <= rows_until:
            for t, z in teams.items():
                out += [(gid, z["season"], t, *r) for r in w.rows(day, z["ids"], t, z["opp"], z["season"], z["home"])]
        for t, z in teams.items():
            o = teams.get(z["opp"])
            w.add(day, t, z, o["box"] if o else np.zeros((1, 13)))
    return w, pd.DataFrame(out, columns=["gid", "season", "team_id"] + NAMES)


def with_lines(d):
    """Needs spr (points the player's team is favored by at the opener) and tot (opening total)."""
    return d.assign(imp=d.tot / 2 + d.spr / 2, aspr=d.spr.abs())


def _derive(d):
    m = d.mh
    return d.assign(
        xreb=(d.v_orb * d.o_orb + d.v_drb * d.o_drb) * m, xrr=(d.r_orb + d.r_drb) * m,
        xast=d.v_ast * d.o_ast * m, xas2=d.ashare * d.tfga * d.tfgp * m / 48, xar=d.r_ast * m,
        xblk=d.v_blk * d.ot2 * m, xbr=d.r_blk * m)


def fit(train):
    """Minutes first, then each stat on minutes predicted by models that never saw that game."""
    t = train.reset_index(drop=True)
    fold = t.gid.map(lambda g: int(g) % 3).to_numpy()
    mh = np.zeros(len(t))
    for i in range(3):
        mh[fold == i] = Trees(**TREES_MIN).fit(t.loc[fold != i, MINUTES], t.loc[fold != i, "minutes"]).predict(
            t.loc[fold == i, MINUTES])
    models = {"minutes": Trees(**TREES_MIN).fit(t[MINUTES], t.minutes)}
    t = _derive(t.assign(mh=mh))
    for m, stat in MARKETS.items():
        models[m] = Trees(**TREES_STAT).fit(t[CONTEXT + FEATURES[m]], t[stat])
    return models


def predict(models, d):
    d = _derive(d.assign(mh=models["minutes"].predict(d[MINUTES])))
    for m in MARKETS:
        d[f"proj_{m}"] = models[m].predict(d[CONTEXT + FEATURES[m]])
    return d

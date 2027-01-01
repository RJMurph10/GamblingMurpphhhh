"""
Past seasons' team stats, player stats and rosters for the team pages' Stats and Roster tabs:
public/data/past-teams/<league>/<season>.json, one entry per team.

    python3 scripts/teams/past-teams.py <folder of downloads> [nfl cfb nba wnba cbb wcbb nhl mlb]

Sources (ESPN's player ids, except the NHL's and MLB's own):
- NFL: nflverse's weekly stats, weekly rosters and play-by-play (CC BY 4.0). Regular season.
- College football: ESPN box scores and rosters saved by sportsdataverse (cfbfastR-cfb-data); 2013's rosters
  from cfbfastR-data, whose ESPN copy is mostly empty. Every game, bowls too.
- NHL: the league's box scores saved by sportsdataverse (fastRhockey-nhl-data). Regular season.
- MLB: the league's box scores, fetched first by mlb-box.py. Regular season.
- Basketball: ESPN box scores saved by sportsdataverse. The pros' regular season; college's every game.
The download addresses are in urls() (--urls prints them).
"""
import difflib
import json
import os
import re
import sys

import pandas as pd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
OUT = os.path.join(ROOT, "public", "data", "past-teams")
DATA = os.path.join(ROOT, "src", "data")


def urls():
    gh = "https://github.com"
    raw = "https://raw.githubusercontent.com/sportsdataverse"
    nv = f"{gh}/nflverse/nflverse-data/releases/download"
    sv = f"{gh}/sportsdataverse/sportsdataverse-data/releases/download"
    for y in range(2013, 2027):
        for k in ("player_box", "team_box", "cfb_rosters"):
            yield f"{raw}/cfbfastR-cfb-data/main/cfb/{k}/parquet/{k}_{y}.parquet", f"cfb_{k}_{y}.parquet"
    yield f"{raw}/cfbfastR-data/main/rosters/parquet/rosters_2013.parquet", "cr_2013.parquet"
    for y in range(2016, 2027):
        yield f"{nv}/stats_player/stats_player_week_{y}.parquet", f"nfl_pw_{y}.parquet"
        yield f"{nv}/stats_team/stats_team_week_{y}.parquet", f"nfl_tw_{y}.parquet"
        yield f"{nv}/weekly_rosters/roster_weekly_{y}.parquet", f"nfl_wr_{y}.parquet"
        yield f"{nv}/pbp/play_by_play_{y}.parquet", f"pbp_{y}.parquet"
    for y in range(2012, 2027):
        for k in ("skater_box", "goalie_box", "rosters", "schedules", "shots_by_period"):
            f = {"schedules": "nhl_schedule"}.get(k, k)
            yield (f"{raw}/fastRhockey-nhl-data/main/nhl/{k}/parquet/{f}_{y}.parquet",
                   f"nhl_{'sbp' if k == 'shots_by_period' else k}_{y}.parquet")
    for name, tag, y0 in HOOPS_FILES:
        for y in range(y0, 2028):
            yield f"{sv}/{tag}_player_boxscores/player_box_{y}.parquet", f"{name}_p_{y}.parquet"
            yield f"{sv}/{tag}_team_boxscores/team_box_{y}.parquet", f"{name}_t_{y}.parquet"


HOOPS_FILES = [
    ("nba", "espn_nba", 2023),
    ("mens", "espn_mens_college_basketball", 2020),
    ("womens", "espn_womens_college_basketball", 2022),
    ("wnba", "espn_wnba", 2021),
]

# the order of src/lib/shared/past-teams.ts SIDE
SIDE = ["points", "totalYards", "passYards", "rushYards", "plays", "firstDowns", "thirdDownMade",
        "thirdDownAtt", "fourthDownMade", "fourthDownAtt", "redZoneMade", "redZoneAtt", "turnovers",
        "penalties", "penaltyYards", "possession"]


def num(x):
    """A JSON number: whole when it is one; None when missing."""
    if x is None or pd.isna(x):
        return None
    x = round(float(x), 3)
    return int(x) if x == int(x) else x


def save(league, season, teams):
    path = os.path.join(OUT, league, f"{season}.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(teams, f, separators=(",", ":"), ensure_ascii=False)
    print(league, season, len(teams), "teams", os.path.getsize(path) // 1024, "KB")


def table(df, people, keys):
    """Rows of [place in the people list, games, *stats] for the players with any."""
    g = df.groupby("pid")
    out = g[keys].sum(min_count=1)
    out.insert(0, "gp", g.game_id.nunique())
    return [[people[i], *[num(v) for v in row]] for i, row in zip(out.index, out.itertuples(index=False))]


class People:
    """A team's players, each once: [ESPN id, name, number, position, class or college, still active]."""

    def __init__(self, active):
        self.rows, self.at, self.active = [], {}, active

    def add(self, pid, name, jersey=None, pos=None, extra=None):
        if pid not in self.at:
            self.at[pid] = len(self.rows)
            n = num(jersey) if str(jersey).replace(".0", "").isdigit() else None
            clean = lambda v: "" if v is None or pd.isna(v) else str(v)
            self.rows.append([pid, clean(name), "" if n is None else str(int(n)), clean(pos) or "ATH",
                              clean(extra), 1 if pid in self.active else 0])

    def __getitem__(self, pid):
        return self.at[pid]


# ---------------------------------------------------------------- NFL
def nfl(src):
    ids = {"ARI": "cardinals", "ATL": "falcons", "BAL": "ravens", "BUF": "bills", "CAR": "panthers",
           "CHI": "bears", "CIN": "bengals", "CLE": "browns", "DAL": "cowboys", "DEN": "broncos",
           "DET": "lions", "GB": "packers", "HOU": "texans", "IND": "colts", "JAX": "jaguars",
           "KC": "chiefs", "LA": "rams", "LAC": "chargers", "SD": "chargers", "LV": "raiders",
           "OAK": "raiders", "MIA": "dolphins", "MIN": "vikings", "NE": "patriots", "NO": "saints",
           "NYG": "giants", "NYJ": "jets", "PHI": "eagles", "PIT": "steelers", "SEA": "seahawks",
           "SF": "49ers", "TB": "buccaneers", "TEN": "titans", "WAS": "commanders"}
    espn = {}
    for y in range(2016, 2027):
        w = pd.read_parquet(src(f"nfl_wr_{y}"), columns=["gsis_id", "espn_id"]).dropna()
        espn.update(zip(w.gsis_id, w.espn_id.astype(str).str.replace(r"\.0$", "", regex=True)))
    now = pd.read_parquet(src("nfl_wr_2026"), columns=["gsis_id"]).gsis_id
    active = {espn.get(g) for g in now} - {None}
    for y in range(2016, 2026):
        p = pd.read_parquet(src(f"nfl_pw_{y}")).query("season_type == 'REG'").copy()
        t = pd.read_parquet(src(f"nfl_tw_{y}")).query("season_type == 'REG'").copy()
        w = pd.read_parquet(src(f"nfl_wr_{y}")).query("game_type == 'REG'").copy()
        cols = ["game_id", "season_type", "posteam", "defteam", "home_team", "away_team", "home_score",
                "away_score", "fixed_drive", "fixed_drive_result", "drive_inside20",
                "first_down_rush", "first_down_pass", "first_down_penalty",
                "third_down_converted", "third_down_failed", "fourth_down_converted", "fourth_down_failed",
                "drive_time_of_possession"]
        b = pd.read_parquet(src(f"pbp_{y}"), columns=cols).query("season_type == 'REG'")
        b = b[b.posteam.notna() & (b.posteam != "")]
        b["first_down"] = b[["first_down_rush", "first_down_pass", "first_down_penalty"]].sum(axis=1)
        k = ["game_id", "posteam"]
        plays = b.groupby(k)[["first_down", "third_down_converted", "third_down_failed",
                              "fourth_down_converted", "fourth_down_failed"]].sum()
        d = b.drop_duplicates(["game_id", "fixed_drive"]).copy()
        mmss = d.drive_time_of_possession.fillna("0:00").str.split(":", expand=True).astype(float)
        d["sec"] = mmss[0] * 60 + mmss[1]
        d["rz"] = b.groupby(["game_id", "fixed_drive"]).drive_inside20.max().reindex(
            pd.MultiIndex.from_frame(d[["game_id", "fixed_drive"]])).fillna(0).values
        d["rztd"] = d.rz * (d.fixed_drive_result == "Touchdown")
        drives = d.groupby(k)[["sec", "rz", "rztd"]].sum()
        score = {}
        for r in b.drop_duplicates("game_id").itertuples():
            score[(r.game_id, r.home_team)], score[(r.game_id, r.away_team)] = r.home_score, r.away_score
        sides = {}
        for r in t.itertuples():
            key = (r.game_id, r.team)
            x, v = plays.loc[key], drives.loc[key]
            net = r.passing_yards - abs(r.sack_yards_lost)
            sides[key] = [score[key], net + r.rushing_yards, net, r.rushing_yards,
                          r.attempts + r.sacks_suffered + r.carries, x.first_down, x.third_down_converted,
                          x.third_down_converted + x.third_down_failed, x.fourth_down_converted,
                          x.fourth_down_converted + x.fourth_down_failed, v.rztd, v.rz,
                          r.passing_interceptions + r.fumbles_lost_total, r.penalties, r.penalty_yards, v.sec]
        p["pid"] = p.player_id.map(espn).fillna(p.player_id)
        p["tkl"] = p.def_tackles_solo + p.def_tackles_with_assist + p.def_tackle_assists
        p["solo"] = p.def_tackles_solo + p.def_tackles_with_assist
        # on the club: active, inactive on game day, or on a reserve list (not practice squads or cuts)
        w = w[w.status.isin(["ACT", "INA", "RES", "PUP", "SUS"])]
        w["pid"] = w.gsis_id.map(espn).fillna(w.gsis_id)
        w = w[w.pid.notna()].sort_values("week", ascending=False)
        out = {}
        for abbr in sorted(t.team.unique()):
            people = People(active)
            for r in w[w.team == abbr].drop_duplicates("pid").sort_values("full_name").itertuples():
                people.add(r.pid, r.full_name, r.jersey_number, r.position, r.college)
            m = p[p.team == abbr]
            for r in m.drop_duplicates("pid").itertuples():
                people.add(r.pid, r.player_display_name, None, r.position)
            games = [key for key in sides if key[1] == abbr]
            mine = [sides[key] for key in games]
            theirs = [next(v for q, v in sides.items() if q[0] == gid and q[1] != abbr) for gid, _ in games]
            d_cols = ["tkl", "solo", "def_sacks", "def_tackles_for_loss", "def_pass_defended",
                      "def_interceptions", "def_fumbles_forced"]
            out[ids[abbr]] = {
                "g": len(games),
                "for": [num(sum(c)) for c in zip(*mine)],
                "vs": [num(sum(c)) for c in zip(*theirs)],
                "pg": len(games),
                "pass": table(m[m.attempts > 0], people, ["completions", "attempts", "passing_yards",
                                                          "passing_tds", "passing_interceptions"]),
                "rush": table(m[m.carries > 0], people, ["carries", "rushing_yards", "rushing_tds"]),
                "rec": table(m[m.targets > 0], people, ["receptions", "receiving_yards", "receiving_tds"]),
                "def": table(m[m[d_cols].sum(axis=1) > 0], people, d_cols),
                "kick": table(m[(m.fg_att > 0) | (m.pat_att > 0)], people,
                              ["fg_made", "fg_att", "pat_made", "pat_att"]),
                "roster": people.rows,
            }
        save("nfl", y, out)


# ---------------------------------------------------------------- college football
def pair(s, i):
    return pd.to_numeric(s.astype(str).str.split(r"[-/]", regex=True).str[i], errors="coerce")


# the 2013 Gator Bowl: its box score is under ESPN's other id for the game
GATOR = {"340010061": "400521191"}


def cfb(src):
    read = lambda k, y: pd.read_parquet(src(f"cfb_{k}_{y}"))
    sid = lambda s: s.astype("Int64").astype(str)
    active = set(sid(read("cfb_rosters", 2026).athlete_id))
    for y in range(2013, 2026):
        games = json.load(open(os.path.join(DATA, "cfb", "seasons", f"{y}.json")))
        pts, sched = {}, {}
        for g in games:
            pts[(g[0], g[3])], pts[(g[0], g[4])] = (g[5], g[6]), (g[6], g[5])
            for t in (g[3], g[4]):
                sched.setdefault(t, []).append(g[0])
        t = read("team_box", y)
        t["gid"], t["tid"] = sid(t.game_id).replace(GATOR), sid(t.team_id)
        n = lambda c: pd.to_numeric(t[c], errors="coerce")
        clock = t.possessionTime.astype(str).str.extract(r"(\d+):(\d+)").astype(float)
        cols = pd.DataFrame({
            "totalYards": n("totalYards"), "passYards": n("netPassingYards"), "rushYards": n("rushingYards"),
            "plays": pair(t.completionAttempts, 1) + n("rushingAttempts"), "firstDowns": n("firstDowns"),
            "thirdDownMade": pair(t.thirdDownEff, 0), "thirdDownAtt": pair(t.thirdDownEff, 1),
            "fourthDownMade": pair(t.fourthDownEff, 0), "fourthDownAtt": pair(t.fourthDownEff, 1),
            "redZoneMade": None, "redZoneAtt": None, "turnovers": n("turnovers"),
            "penalties": pair(t.totalPenaltiesYards, 0), "penaltyYards": pair(t.totalPenaltiesYards, 1),
            "possession": clock[0] * 60 + clock[1]})
        box = {(a, b): list(r) for a, b, r in zip(t.gid, t.tid, cols.itertuples(index=False))
               if pd.notna(r.totalYards)}
        p = read("player_box", y)
        p["game_id"], p["tid"], p["pid"] = sid(p.game_id), sid(p.team_id), sid(p.athlete_id)
        p["game_id"] = p.game_id.replace(GATOR)
        p = p[p.athlete_id.notna() & p.athlete_name.notna() & (p.athlete_id > 0)].copy()
        for made, att, c in (("cmp", "att", "completions/passingAttempts"),
                             ("fg", "fga", "fieldGoalsMade/fieldGoalAttempts"),
                             ("xp", "xpa", "extraPointsMade/extraPointAttempts")):
            p[made], p[att] = pair(p[c], 0), pair(p[c], 1)
        for c in ("passingYards", "passingTouchdowns", "interceptions", "rushingAttempts", "rushingYards",
                  "rushingTouchdowns", "receptions", "receivingYards", "receivingTouchdowns", "totalTackles",
                  "soloTackles", "sacks", "tacklesForLoss", "passesDefended"):
            p[c] = pd.to_numeric(p[c], errors="coerce") if c in p else float("nan")
        r = read("cfb_rosters", y)
        r["tid"], r["pid"] = sid(r.team_id), sid(r.athlete_id)
        r["name"], r["pos"], r["cls"] = r.athlete_display_name, r.position_abbreviation, r.experience_abbreviation
        if y == 2013:
            r = old_rosters(src, r)
        r = r.sort_values("name")
        out = {}
        for tid in sorted(fbs(games, y)):
            people = People(active)
            m = p[(p.tid == tid) & p.game_id.isin(sched[tid])].copy()
            mine, same = one_each(r[r.tid == tid].drop_duplicates("pid"), set(m.pid))
            m["pid"] = m.pid.replace(same)
            for x in mine:
                people.add(*x)
            pos = {"passing": "QB", "rushing": "RB", "receiving": "WR", "defensive": "DEF",
                   "interceptions": "DB", "kicking": "K"}
            m = m[m.category.isin(pos)]
            for x in m.drop_duplicates("pid").itertuples():
                people.add(x.pid, x.athlete_name, x.jersey, pos[x.category])
            got = [g for g in sched[tid] if (g, tid) in box and any(
                (g, o) in box for o in other(games, g, tid))]
            mine = [[pts[(g, tid)][0], *box[(g, tid)]] for g in got]
            theirs = [[pts[(g, tid)][1], *box[(g, other(games, g, tid)[0])]] for g in got]
            total = lambda rows: [None if any(pd.isna(v) for v in c) else num(sum(c)) for c in zip(*rows)]
            cat = lambda c: m[m.category == c]
            pg = m.game_id.nunique()
            # ESPN's college box scores rarely had tackles before 2023: shown only when nearly every game does
            tackles = pg and cat("defensive").query("totalTackles == totalTackles").game_id.nunique() >= 0.9 * pg
            d_cols = ["totalTackles", "soloTackles", "sacks", "tacklesForLoss", "passesDefended", "interceptions"]
            dm = m[m.category.isin(["defensive", "interceptions"] if tackles else ["interceptions"])].copy()
            # an interceptions row has nulls for the tackles, and the other way round
            out[tid] = {
                "g": len(got), "for": total(mine), "vs": total(theirs), "pg": pg, "sched": len(sched[tid]),
                "pass": table(cat("passing"), people, ["cmp", "att", "passingYards", "passingTouchdowns",
                                                       "interceptions"]),
                "rush": table(cat("rushing"), people, ["rushingAttempts", "rushingYards", "rushingTouchdowns"]),
                "rec": table(cat("receiving"), people, ["receptions", "receivingYards", "receivingTouchdowns"]),
                "def": [[*row, None] for row in table(dm, people, d_cols)],
                "kick": table(cat("kicking"), people, ["fg", "fga", "xp", "xpa"]),
                "roster": people.rows,
                **({} if tackles else {"noTackles": 1}),
            }
        save("cfb", y, out)


_other = {}


def other(games, gid, tid):
    if id(games) not in _other:
        _other.clear()
        _other[id(games)] = {g[0]: (g[3], g[4]) for g in games}
    return [t for t in _other[id(games)][gid] if t != tid]


def fbs(games, y):
    """The schools with a full schedule in the season's file (an FCS opponent is in it a few times at most)."""
    n = {}
    for g in games:
        for t in (g[3], g[4]):
            n[t] = n.get(t, 0) + 1
    return {t for t, k in n.items() if k >= (3 if y == 2020 else 7)}


def one_each(rows, has_stats):
    """The roster with a player ESPN lists under two ids joined into one; and {other id: the id kept}."""
    key = lambda n: "".join(c for c in n.lower() if c.isalpha())
    blank = lambda v: v is None or pd.isna(v) or v in ("", "-")
    kept, same = {}, {}
    # the fuller entry first: with stats, a position, then a class
    full = lambda x: (x.pid not in has_stats, blank(x.pos), blank(x.cls), x.pid.startswith("-"))
    for x in sorted(rows.itertuples(), key=full):
        twin = next((k for k in kept.get(key(x.name), []) if blank(k[3]) or blank(x.pos) or blank(k[2])
                     or blank(x.jersey) or str(k[2]) == str(x.jersey)), None)
        if twin is None:  # Will and William, or a misspelling: surname, number and position agree
            last = lambda n: key(re.sub(r"\s+(Jr|Sr|I+|IV)\.?$", "", n).split(" ")[-1])
            first = lambda n: key(n.split(" ")[0])
            alike = lambda a, b: a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() >= 0.7
            twin = next((k for group in kept.values() for k in group if not blank(x.jersey) and not blank(x.pos)
                         and last(k[1]) == last(x.name) and str(k[2]) == str(x.jersey) and k[3] == x.pos
                         and alike(first(k[1]), first(x.name))
                         and not (k[0] in has_stats and x.pid in has_stats)), None)
        if twin is None:
            kept.setdefault(key(x.name), []).append([x.pid, x.name, x.jersey, x.pos, x.cls])
            continue
        same[x.pid] = twin[0]
        for i, v in ((2, x.jersey), (3, x.pos), (4, x.cls)):
            if blank(twin[i]):
                twin[i] = v
    people = [k for group in kept.values() for k in group]
    for k in people:
        k[3] = None if blank(k[3]) else k[3]
    return sorted(people, key=lambda k: k[1]), same


def old_rosters(src, espn):
    c = pd.read_parquet(src("cr_2013"))
    names = {}
    for k in ("cfb_rosters_2014", "cfb_rosters_2013"):
        r = pd.read_parquet(src(f"cfb_{k}"), columns=["team_id", "team_location", "athlete_id"])
        r["athlete_id"] = r.athlete_id.astype(str)
        # a school's id from its players' ids: the two sources spell some schools differently
        j = c.assign(a=c.athlete_id.astype(str)).merge(r, left_on="a", right_on="athlete_id")
        top = j.groupby(["team", "team_id"]).size().sort_values().reset_index().drop_duplicates("team", keep="last")
        names.update(zip(top.team, top.team_id.astype(int).astype(str)))
    cls = {1: "FR", 2: "SO", 3: "JR", 4: "SR"}
    out = pd.DataFrame({"tid": c.team.map(names), "pid": c.athlete_id.astype(str),
                        "name": c.first_name.fillna("") + " " + c.last_name.fillna(""), "jersey": c.jersey,
                        "pos": c.position, "cls": pd.to_numeric(c.year, errors="coerce").map(cls)})
    out = out[out.tid.notna()]
    return pd.concat([out, espn[["tid", "pid", "name", "jersey", "pos", "cls"]]])


# ---------------------------------------------------------------- basketball
# the order of src/lib/shared/past-teams.ts HOOPS_TEAM
T_COLS = ["pts", "opp", "reb", "ast", "tov", "fg", "fg3", "ft"]


def hoops(src, league, name, seasons, label, regular_only, key):
    now = pd.read_parquet(src(f"{name}_p_{max(seasons) + 1}"), columns=["athlete_id"]).athlete_id
    active = set(now.dropna().astype(int).astype(str))
    for y in seasons:
        p = pd.read_parquet(src(f"{name}_p_{y}"))
        t = pd.read_parquet(src(f"{name}_t_{y}"))
        if regular_only:
            p, t = p[p.season_type == 2], t[t.season_type == 2]
        saved, cup = key(y)
        p, t = p[~p.game_id.astype(str).isin(cup)].copy(), t[~t.game_id.astype(str).isin(cup)].copy()
        if league in ("cbb", "wcbb"):  # ESPN has filed a few women's box scores under men's games
            g = pd.read_parquet(src(f"{'womens' if league == 'cbb' else 'mens'}_p_{y}"), columns=["athlete_id"])
            theirs, ours = g.athlete_id.value_counts(), p.athlete_id.value_counts()
            bad = p.athlete_id.map(theirs).fillna(0) > p.athlete_id.map(ours).fillna(0)
            t = t[~t.game_id.isin(p[bad].game_id.value_counts().loc[lambda c: c >= 5].index)]
            p = p[~bad]
        # ESPN has spelled Connecticut both ways; the site's seasons have CON
        for d in (p, t):
            d["team_abbreviation"] = d.team_abbreviation.replace({"CONN": "CON"}) if league == "wnba" else d.team_abbreviation
        t = t.drop_duplicates(["game_id", "team_id"])
        t = t[t.team_score.fillna(0) > 0]
        if saved is not None:  # the league's own clubs (no All-Star or exhibition sides)
            t, p = t[t.team_abbreviation.isin(saved)], p[p.team_abbreviation.isin(saved)]
        n = t.groupby("team_id").game_id.nunique()
        # college: Division I (the others are in the feed for a game or two)
        n = n[n >= (n.quantile(0.9) * 0.3 if saved is None else 1)]
        s = t[t.team_id.isin(n.index)].groupby("team_id")
        total = s[["team_score", "opponent_team_score", "total_rebounds", "assists", "turnovers",
                   "field_goals_made", "field_goals_attempted", "three_point_field_goals_made",
                   "three_point_field_goals_attempted", "free_throws_made", "free_throws_attempted"]]
        x, m = total.sum(), total.mean()
        v = pd.DataFrame({
            "pts": m.team_score, "opp": m.opponent_team_score, "reb": m.total_rebounds, "ast": m.assists,
            "tov": m.turnovers, "fg": 100 * x.field_goals_made / x.field_goals_attempted,
            "fg3": 100 * x.three_point_field_goals_made / x.three_point_field_goals_attempted,
            "ft": 100 * x.free_throws_made / x.free_throws_attempted})[T_COLS]
        rank = pd.DataFrame({c: v[c].round(6).rank(ascending=c in ("opp", "tov"), method="min") for c in T_COLS})
        rank["diff"] = (v.pts - v.opp).rank(ascending=False, method="min")
        p = p[p.athlete_id.notna() & p.team_id.isin(n.index)].copy()
        p["pid"] = p.athlete_id.astype(int).astype(str)
        p["played"] = (p.minutes.fillna(0) > 0) | (p.points.fillna(0) > 0)
        out = {}
        for tid, mine in p.groupby("team_id"):
            abbr = t[t.team_id == tid].team_abbreviation.iloc[0]
            people = People(active)
            rows = []
            on = mine[mine.played]
            # a name on one or two game sheets with no number who never played was on the wrong team's sheet
            q = mine.groupby("pid").agg(n=("game_id", "nunique"), on=("played", "any"),
                                        no=("athlete_jersey", lambda c: c.notna().any()))
            mine = mine[~mine.pid.isin(q[(q.n <= 2) & ~q.on & ~q.no].index)]
            latest = mine.sort_values("game_date").drop_duplicates("pid", keep="last")
            pos = mine[~mine.athlete_position_abbreviation.isin(["NA", "ATH"])].groupby("pid") \
                .athlete_position_abbreviation.agg(lambda c: c.mode().iloc[0] if len(c.mode()) else None)
            for r in latest.sort_values("athlete_display_name").itertuples():
                people.add(r.pid, r.athlete_display_name, r.athlete_jersey, pos.get(r.pid))
            g = on.groupby("pid")
            a = g[["minutes", "points", "rebounds", "assists", "steals", "blocks"]].mean()
            z = g[["field_goals_made", "field_goals_attempted", "three_point_field_goals_made",
                   "three_point_field_goals_attempted"]].sum()
            gp = g.game_id.nunique()
            starts = on[on.starter == True].groupby("pid").game_id.nunique()  # noqa: E712
            for pid in a.index:
                q, w = a.loc[pid], z.loc[pid]
                pct = lambda m_, a_: num(round(100 * m_ / a_, 1)) if a_ else None
                rows.append([people[pid], int(gp[pid]), int(starts.get(pid, 0)), *[num(round(c, 1)) for c in q],
                             pct(w.iloc[0], w.iloc[1]), pct(w.iloc[2], w.iloc[3])])
            rows.sort(key=lambda r: -(r[4] or 0))
            out[str(abbr) if saved is not None else str(int(tid))] = {
                "g": int(n[tid]), "of": len(n), "team": [num(round(c, 2)) for c in v.loc[tid]],
                "rank": [num(c) for c in rank.loc[tid]], "players": rows, "roster": people.rows}
        save(league, label(y), out)


# ---------------------------------------------------------------- NHL
def nhl(src):
    fix = {"TBL": "TB", "NJD": "NJ", "LAK": "LA", "SJS": "SJ", "UTA": "UTAH", "PHX": "ARI"}
    for y in range(2012, 2027):
        sched = pd.read_parquet(src(f"nhl_schedules_{y}"))
        reg = set(sched[sched.game_type == "R"].game_id)
        read = lambda k: pd.read_parquet(src(f"nhl_{k}_{y}"))
        sk, go = (d[d.game_id.isin(reg)].copy() for d in (read("skater_box"), read("goalie_box")))
        mins = lambda s: s.fillna("0:00").str.split(":").map(lambda v: int(v[0]) + int(v[1]) / 60)
        names = read("rosters").drop_duplicates("player_id", keep="last").set_index("player_id").full_name
        for d in (sk, go):
            d["min"] = mins(d.toi)
            d["pid"] = d.player_id.astype(str)
            d["abbr"] = d.team_abbrev.replace(fix)
        sk, go = sk[sk["min"] > 0], go
        played = go[go["min"] > 0].copy()
        alone = played.groupby(["game_id", "abbr"]).pid.transform("size") == 1
        played["so"] = (alone & (played.goals_against == 0)).astype(int)
        for c, k in (("w", "W"), ("l", "L"), ("o", "O")):
            played[c] = (played.decision == k).astype(int)
        out = {}
        for abbr in sorted(sk.abbr.unique()):
            people = People(set())
            a, b, dressed = sk[sk.abbr == abbr], played[played.abbr == abbr], go[go.abbr == abbr]
            every = pd.concat([a[["pid", "player_id", "player_name", "sweater_number", "position", "game_date"]],
                               dressed.assign(position="G")[["pid", "player_id", "player_name", "sweater_number",
                                                             "position", "game_date"]]])
            latest = every.sort_values("game_date").drop_duplicates("pid", keep="last")
            latest["name"] = latest.player_id.map(names).fillna(latest.player_name)
            usual = every.groupby("pid").position.agg(lambda c: c.mode().iloc[0])
            pos = {"L": "LW", "R": "RW"}
            for x in latest.sort_values("name").itertuples():
                people.add(x.pid, x.name, x.sweater_number, pos.get(usual[x.pid], usual[x.pid]))
            g = a.groupby("pid")
            t = g[["goals", "assists", "points", "plus_minus", "shots_on_goal"]].sum()
            rows = [[people[i], int(g.size()[i]), *[num(v) for v in t.loc[i]],
                     num(round(g["min"].mean()[i], 1))] for i in t.index]
            h = b.groupby("pid")
            v = h[["w", "l", "o", "saves", "shots_against", "goals_against", "min", "so"]].sum()
            keep = [[people[i], int(h.size()[i]), int(x.w), int(x.l), int(x.o),
                     num(round(x.saves / x.shots_against, 3)) if x.shots_against else None,
                     num(round(60 * x.goals_against / x["min"], 2)), int(x.so)] for i, x in v.iterrows()]
            out[abbr] = {"g": a.game_id.nunique(), "skaters": sorted(rows, key=lambda q: (-q[4], -q[2])),
                         "goalies": sorted(keep, key=lambda q: -q[1]), "roster": people.rows}
        save("nhl", f"{y - 1}-{str(y)[2:]}", out)


# ---------------------------------------------------------------- MLB
MLB_ID = {108: "LAA", 109: "ARI", 110: "BAL", 111: "BOS", 112: "CHC", 113: "CIN", 114: "CLE", 115: "COL",
          116: "DET", 117: "HOU", 118: "KC", 119: "LAD", 120: "WSH", 121: "NYM", 133: "ATH", 134: "PIT",
          135: "SD", 136: "SEA", 137: "SF", 138: "STL", 139: "TB", 140: "TEX", 141: "TOR", 142: "MIN",
          143: "PHI", 144: "ATL", 145: "CHW", 146: "MIA", 147: "NYY", 158: "MIL"}


def mlb(src):
    """From mlb-box.py's files: every regular-season box score, added up by club."""
    import pickle
    bats = ["gp", "pa", "ab", "r", "h", "b2", "b3", "hr", "rbi", "bb", "so", "sb", "hbp", "sf"]
    arms = ["gp", "gs", "w", "l", "sv", "outs", "h", "r", "er", "bb", "so", "hr"]
    for y in range(2010, 2027):
        rows = [x[1:] for x in pickle.load(open(src("x").replace("x.parquet", f"mlb/{y}.pkl"), "rb")) if x[0] == "P"]
        d = pd.DataFrame(rows, columns=["game", "day", "id", "name", "no", "pos", "played", "club", "bat", "pit"])
        d["pid"] = d.id.astype(str)
        d["usual"] = d.played.map(lambda v: next((p for p in v if p not in ("PH", "PR")), None))
        out = {}
        for club, c in d.groupby("club"):
            people = People(set())
            latest = c.sort_values("day").drop_duplicates("pid", keep="last")
            # where he played most; someone who never did, as he was listed
            usual = c[c.usual.notna()].groupby("pid").usual.agg(lambda v: v.mode().iloc[0])
            add = lambda col, names: pd.DataFrame(c[c[col].notna()][col].tolist(), columns=names).groupby(
                c[c[col].notna()].pid.values).sum()
            b, p = add("bat", bats), add("pit", arms)
            starts = lambda i: i in p.index and p.gs[i] * 2 >= p.gp[i]
            for x in latest.sort_values("name").itertuples():
                pos = usual.get(x.pid, x.pos)
                people.add(x.pid, x.name, x.no, ("SP" if starts(x.pid) else "RP") if pos == "P" else pos)
            part = lambda a, n, k=3: num(round(a / n, k)) if n else None
            hit = [[people[i], int(x.gp), int(x.ab), int(x.r), int(x.h), int(x.hr), int(x.rbi), int(x.bb), int(x.so),
                    int(x.sb), part(x.h, x.ab), part(x.h + x.bb + x.hbp, x.ab + x.bb + x.hbp + x.sf),
                    part(x.h + x.b2 + 2 * x.b3 + 3 * x.hr, x.ab), x.pa]
                   for i, x in b.iterrows() if x.pa and people.rows[people[i]][3] not in ("SP", "RP")]
            arm = [[people[i], int(x.gp), int(x.gs), int(x.w), int(x.l), int(x.sv), int(x.outs), int(x.so), int(x.bb),
                    part(27 * x.er, x.outs, 2), part(3 * (x.h + x.bb), x.outs, 2)] for i, x in p.iterrows() if x.gp]
            out[MLB_ID[club]] = {
                "g": int(c[c.bat.notna()].game.nunique()), "bat": [q[:-1] for q in sorted(hit, key=lambda q: -q[-1])],
                "pit": sorted(arm, key=lambda q: -q[6]), "roster": people.rows}
        save("mlb", y, out)


def saved_abbrs(league, label):
    def read(y):
        rows = json.load(open(os.path.join(DATA, league, "seasons", f"{label(y)}.json")))
        # the cup finals aren't in the standings or the season's averages
        cup = {r[0] for r in rows if r[9] and re.search(r"(Tournament|Cup) Championship", r[9])}
        return {r[2] for r in rows} | {r[3] for r in rows}, cup
    return read


def main():
    if "--urls" in sys.argv:
        for u, f in urls():
            print(u, f)
        return
    folder, *want = sys.argv[1:]
    src = lambda f: os.path.join(folder, f"{f}.parquet")
    span = lambda y: f"{y - 1}-{str(y)[2:]}"
    jobs = {
        "nfl": lambda: nfl(src),
        "cfb": lambda: cfb(src),
        "nhl": lambda: nhl(src),
        "mlb": lambda: mlb(src),
        "nba": lambda: hoops(src, "nba", "nba", range(2023, 2027), span, True, saved_abbrs("nba", span)),
        "wnba": lambda: hoops(src, "wnba", "wnba", range(2021, 2026), str, True, saved_abbrs("wnba", str)),
        "cbb": lambda: hoops(src, "cbb", "mens", range(2020, 2027), span, False, lambda y: (None, set())),
        "wcbb": lambda: hoops(src, "wcbb", "womens", range(2022, 2027), span, False, lambda y: (None, set())),
    }
    for k in want or jobs:
        jobs[k]()


if __name__ == "__main__":
    main()

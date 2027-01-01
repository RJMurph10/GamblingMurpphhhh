"""Finishes the past college football seasons that build-past-seasons.mjs starts: the rank each team had when a game
was played, plus the games the research data leaves out (bowls, the playoff, FCS opponents, games without a line).

  node scripts/cfb/build-past-seasons.mjs
  python3 scripts/cfb/add-past-games.py cfb_schedule_master.parquet cfb_line_odds.csv.gz
  python3 scripts/cfb/real-lines.py cfb_line_odds.csv.gz src/data/cfb/seasons

Both files are sportsdataverse's, built from ESPN and CollegeFootballData:
  https://raw.githubusercontent.com/sportsdataverse/cfbfastR-cfb-raw/main/cfb/cfb_schedule_master.parquet
  https://raw.githubusercontent.com/sportsdataverse/cfbfastR-data/main/betting/csv/cfb_line_odds.csv.gz
Each row gains [awayRank, homeRank] (0 = unranked; the AP's, or the CFP's once it's out). Added lines are the median
closing line across sportsbooks, as in football.csv. Moneylines that name the wrong favorite are dropped. FCS opponents go to src/data/cfb/fcs-teams.json.
"""
import json, os, sys
import pandas as pd

sys.path.insert(0, "research/football/scripts")
from fb_data import home_side  # matches each sportsbook's team code to its team

SEASONS = "src/data/cfb/seasons"
# ESPN shows the 2024 playoff's seeds, which weren't the ranks (conference champions moved up): the final CFP top 25
CFP_2024 = {"2483": 1, "61": 2, "251": 3, "213": 4, "87": 5, "194": 6, "2633": 7, "84": 8, "68": 9, "2567": 10, "9": 12, "228": 16}

games = pd.read_parquet(sys.argv[1])
games = games[(games.status_type_completed.astype(str) == "True") & games.season.astype(int).between(2013, 2025)].copy()
for c in ("id", "home_id", "away_id"):
    games[c] = games[c].astype(str)
games["season"] = games.season.astype(int)
games["season_type"] = games.season_type.astype(int)
by_id = {g.id: g for g in games.itertuples()}
# ESPN has the 2013 season's Gator Bowl under two ids: 400521191 is the one with its stadium
by_id.pop("340010061", None)
# and the New Orleans Bowl: 333550309 is the one with its lines and box score
by_id.pop("400520954", None)


def rank(g, side):
    team = getattr(g, f"{side}_id")
    if g.season == 2024 and "College Football Playoff" in str(g.notes_headline):
        return CFP_2024[team]
    r = getattr(g, f"{side}_current_rank")
    return int(r) if r == r and 1 <= float(r) <= 25 else 0


files, added = {}, []
for year in range(2013, 2026):
    rows = json.load(open(f"{SEASONS}/{year}.json"))
    have, fbs = {r[0] for r in rows}, {t for r in rows for t in r[3:5]}
    for r in rows:
        g = by_id[r[0]]
        side = {g.home_id: "home", g.away_id: "away"}
        r[11:] = [rank(g, side[r[3]]), rank(g, side[r[4]])]
    more = [g for g in by_id.values() if g.season == year and g.id not in have and (g.home_id in fbs or g.away_id in fbs)]
    files[year] = (rows, more, fbs)
    added += [g.id for g in more]

odds = pd.read_csv(sys.argv[2], low_memory=False)
odds = odds[odds.game_id.notna()]
odds["id"] = odds.game_id.astype("int64").astype(str)
odds = odds[odds.id.isin(set(added))].copy()
odds["home_team"] = [by_id[i].home_location for i in odds.id]
odds["away_team"] = [by_id[i].away_location for i in odds.id]
odds = odds.reset_index(drop=True)
odds["is_home"] = home_side(odds)
median = lambda kind, col, keep: odds[(odds.market_type == kind) & keep].groupby("id")[col].median().dropna().to_dict()
spread = median("spread", "lines", odds.is_home == 1)
total = median("total", "lines", odds.abbr == "over")
ml = {s: median("money_line", "odds", odds.is_home == v) for s, v in (("home", 1), ("away", 0))}

fcs, dropped = {}, 0
for year, (rows, more, fbs) in files.items():
    last = max(r[1] for r in rows)
    for g in more:
        lines = [ml["home"].get(g.id), ml["away"].get(g.id)]
        num = lambda v: None if v is None else int(v) if v == int(v) else v
        rows.append([
            g.id, last + 1 if g.season_type == 3 else int(g.week), g.date, g.away_id, g.home_id,
            int(g.away_score), int(g.home_score), int(str(g.neutral_site) == "True"),
            num(spread.get(g.id)), num(total.get(g.id)),
            None if None in lines else [round(v) for v in lines], rank(g, "away"), rank(g, "home"),
        ])
        for s in ("home", "away"):
            t = getattr(g, f"{s}_id")
            if t not in fbs:
                fcs[t] = [v if isinstance(v := getattr(g, f"{s}_{k}"), str) else "" for k in ("location", "abbreviation", "name", "color")]
    # some moneylines are saved under the wrong team, or aren't prices at all: leave those out
    for r in rows:
        m = r[10]
        if m and (min(map(abs, m)) < 100 or (r[8] is not None and abs(r[8]) > 1 and (r[8] < 0) != (m[0] < m[1]))):
            r[10] = None
            dropped += 1
    rows.sort(key=lambda r: r[2])
    json.dump(rows, open(f"{SEASONS}/{year}.json", "w"), separators=(",", ":"))
    bowls = [g for g in more if g.season_type == 3]
    print(year, len(rows), "games;", len(more), "added;", len(bowls), "bowls,", sum(g.id in spread for g in bowls), "with a spread;", sum(bool(r[11] or r[12]) for r in rows), "with a ranked team")
json.dump(dict(sorted(fcs.items(), key=lambda x: int(x[0]))), open("src/data/cfb/fcs-teams.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(len(fcs), "FCS teams;", dropped, "bad moneylines left out")

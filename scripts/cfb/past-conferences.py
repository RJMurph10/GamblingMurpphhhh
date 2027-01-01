"""Which conference each FBS school was in, for the seasons that differ from today's: src/data/cfb/past-conferences.json,
{ schoolId: [[firstSeason, lastSeason, conferenceId], ...] } with ESPN's ids.

  python3 scripts/cfb/past-conferences.py cfb_schedule_master.parquet

The file is sportsdataverse's (see add-past-games.py); its games carry each team's conference that season.
"""
import json, sys
import pandas as pd

FBS = {"1", "4", "5", "8", "9", "12", "15", "17", "18", "37", "151"}
games = pd.read_parquet(sys.argv[1])
games["s"] = games.season.astype(int)
sides = [games[["s", f"{w}_id", f"{w}_conference_id"]].set_axis(["s", "id", "c"], axis=1) for w in ("home", "away")]
rows = pd.concat(sides)
rows = rows[(rows.s >= 2013) & rows.c.notna()]
conf = rows.assign(c=rows.c.astype(float).astype(int).astype(str)).groupby(["id", "s"]).c.agg(lambda x: x.mode()[0]).unstack()
now = conf.columns.max()
out = {}
for school, line in conf.iterrows():
    if line[now] not in FBS:
        continue
    spans = []
    for season, c in line.items():
        if season == now or not isinstance(c, str) or c == line[now]:
            continue
        if spans and spans[-1][2] == c and spans[-1][1] == season - 1:
            spans[-1][1] = season
        else:
            spans.append([season, season, c])
    if spans:
        out[str(school)] = spans
json.dump(dict(sorted(out.items(), key=lambda x: int(x[0]))), open("src/data/cfb/past-conferences.json", "w"), separators=(",", ":"))
print(len(out), "schools have changed conference since 2013")

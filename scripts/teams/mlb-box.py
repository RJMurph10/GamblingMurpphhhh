"""
Every MLB regular-season game's official box score, downloaded and boiled down to one file a season for
past-teams.py (<folder>/mlb/<year>.pkl). From sportsdataverse's baseballr-data, which keeps MLB's own game files.

    python3 scripts/teams/mlb-box.py <folder> 2025 2024 ...

Needs curl, pandas and orjson. A season is about 300 MB to download; the game files are deleted once read.
"""
import glob
import gzip
import os
import pickle
import shutil
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import orjson
import pandas as pd

RAW = "https://raw.githubusercontent.com/sportsdataverse/baseballr-data/main/mlb"
BAT = ("gamesPlayed", "plateAppearances", "atBats", "runs", "hits", "doubles", "triples", "homeRuns", "rbi",
       "baseOnBalls", "strikeOuts", "stolenBases", "hitByPitch", "sacFlies")
PIT = ("gamesPlayed", "gamesStarted", "wins", "losses", "saves", "outs", "hits", "runs", "earnedRuns",
       "baseOnBalls", "strikeOuts", "homeRuns")


def read(path):
    d = orjson.loads(gzip.decompress(open(path, "rb").read()))
    if d["gameData"]["game"]["type"] != "R":
        return []
    day, out = d["gameData"]["datetime"].get("officialDate"), []
    for side in ("home", "away"):
        club = d["gameData"]["teams"][side]["id"]
        for p in d["liveData"]["boxscore"]["teams"][side]["players"].values():
            bat, pit = (p["stats"].get(k) or {} for k in ("batting", "pitching"))
            out.append(("P", d["gamePk"], day, p["person"]["id"], p["person"].get("fullName"),
                        p.get("jerseyNumber"), (p.get("position") or {}).get("abbreviation"),
                        [x["abbreviation"] for x in p.get("allPositions") or []], club,
                        [bat.get(k, 0) for k in BAT] if bat else None,
                        [pit.get(k, 0) for k in PIT] if pit else None))
    return out


def main():
    folder, *years = sys.argv[1:]
    os.makedirs(f"{folder}/mlb", exist_ok=True)
    for y in years:
        games = f"{folder}/mlb/games-{y}"
        os.makedirs(games, exist_ok=True)
        subprocess.run(["curl", "-sfL", "-o", f"{games}/schedule.parquet", f"{RAW}/schedule/{y}.parquet"], check=True)
        s = pd.read_parquet(f"{games}/schedule.parquet")
        ids = s[s.game_type == "R"].game_pk.drop_duplicates()
        with open(f"{games}/list.txt", "w") as f:
            for k in ids:
                f.write(f'url = "{RAW}/raw/{y}/{k}.json.gz"\noutput = "{games}/{k}.json.gz"\n')
        subprocess.run(["curl", "-sfL", "-Z", "--parallel-max", "40", "--retry", "3", "-K", f"{games}/list.txt"])
        files = glob.glob(f"{games}/*.json.gz")
        with ProcessPoolExecutor() as ex:
            rows = [r for got in ex.map(read, files, chunksize=40) for r in got]
        pickle.dump(rows, open(f"{folder}/mlb/{y}.pkl", "wb"))
        shutil.rmtree(games)
        print(y, len(files), "of", len(ids), "games")


if __name__ == "__main__":
    main()

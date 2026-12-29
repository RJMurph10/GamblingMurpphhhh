"""python scripts/model-props/test_props.py"""
from datetime import datetime, timezone

import nba as run
import common

assert [common.norm(x) for x in ("Nikola Jokić", "Derrick Jones Jr.", "Karl-Anthony Towns")] == ["nikolajokic", "derrickjones", "karlanthonytowns"]
w = {"spread": 0.3, "weights": [0, 0.8, 0.3]}
low, high = (float(common.under_chance(mu, 6.5, -110, -110, 0.2, w)) for mu in (4.5, 8.5))
assert low > 0.5 > high  # a projection under the line makes the under likelier
assert common.american(0.6) == -150 and common.american(0.4) == 150
assert common.payout(-125) == 0.8 and common.payout(130) == 1.3
now = datetime(2026, 12, 27, 0, 0, tzinfo=timezone.utc)
game = lambda date: dict(id="1", date=date, props=[["A", "BOS", "Rebounds", 5.5, -110, -110], ["A", "BOS", "Points", 9.5, -110, -110]])
assert len(list(run.board_rows([game("2026-12-27T03:00Z")], now))) == 1  # only the markets we model
assert not list(run.board_rows([game("2026-12-27T00:30Z")], now))  # nothing in the last hour
assert common.season_of(now) == (2027, "2026-27")
assert run.opener({"lines": {"open": {"scoreboard": [{"spread": 6.5, "overUnder": 220.5}]}}}) == (-6.5, 220.5)
old = dict(id="9", date="2026-12-20T00:00Z", player="A", market="Rebounds", line=5.5, price=-110)
assert common.grade([old], "/nowhere", "nba", "2026-27", now)[0]["result"] == "void"
import pandas as pd  # noqa: E402

box = pd.DataFrame([(d, t, a) for d, t, a in [(1, "BOS", 1), (1, "BOS", 2), (2, "BOS", 1), (3, "BOS", 1), (4, "BOS", 1), (4, "NY", 3)]],
                   columns=["d", "team_abbreviation", "aid"])
box = box.assign(season=2027, dt=pd.to_datetime("2026-11-01") + pd.to_timedelta(box.d, "D"), game_id=box.d, gid=box.d.astype(str),
                 athlete_display_name="P" + box.aid.astype(str))
assert run.away(box, 2027) == {"BOS": {"through": "2026-11-05", "missed": {"P2": 3}}, "NY": {"through": "2026-11-05", "missed": {}}}
print("ok")
import nhl_engine  # noqa: E402

assert nhl_engine.key("Alex Ovechkin") == nhl_engine.key("A. Ovechkin") == "a|ovechkin"
assert nhl_engine.key("Tim Stützle") == nhl_engine.key("T. Stutzle")
import json  # noqa: E402
import os  # noqa: E402

import nhl_shots as shots  # noqa: E402

wts = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "nhl_shot_weights.json")))
for part, columns in (("win", shots.WIN), ("plain", shots.PLAIN), ("total", shots.TOTAL)):
    assert wts[part]["columns"] == columns and len(wts[part]["coef"]) == len(columns)
rate = shots.Ratings(wts["adjust"])
rate.totals = [6] * 60
first = rate.features("BOS", "NYR", 2027, 20800)
side = dict(g5=2, xp=0.5, x=3.0, g=3, goals=3, sog=30, hd=4, t5=2800, tp=300, ts=300, tt=3600,
            **{f"{s}5_{k}": v * (k == 0) for s, v in (("x", 2.0), ("f", 40)) for k in shots.SCORES})
better = dict(side, x=4.5, g=5, goals=5, sog=42, **{"x5_0": 3.6, "f5_0": 60})
net = lambda i, s, g: dict(id=i, side=s, toi=3600, x=3.0, g=g, so=30)
for n in range(8):
    f = rate.features("BOS", "NYR", 2027, 20800 + 2 * n)
    rate.add(f, better, side, [net(1, "home", 1), net(2, "away", 5)],
             [[10, "home", 900, 1.0, 0.4, 0.3], [20, "away", 900, 0.4, 1.0, 0.1]], 20800 + 2 * n, 8)
later = rate.features("BOS", "NYR", 2027, 20815)
odds = shots.predict(pd.DataFrame([dict(first, goals200=6.0), later]), wts)
assert odds.p_shots[1] > odds.p_shots[0] + 0.05  # it learned who's better
assert later["h_rest"] == 1 and later["games"] == 8 and later["h_gk"] > 0 > later["a_gk"]
assert rate.goalie_row(later, "h", 1, 20815)["o_sog"] == later["a_sog"] and rate.goalie_row(later, "h", 99, 20815) is None

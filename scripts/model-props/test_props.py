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

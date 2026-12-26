"""python scripts/nba-props/test_run.py"""
from datetime import datetime, timezone

import run

w = {"spread": 0.3, "weights": [0, 0.8, 0.3]}
low, high = (float(run.under_chance(mu, 6.5, -110, -110, 0.2, w)) for mu in (4.5, 8.5))
assert low > 0.5 > high  # a projection under the line makes the under likelier
assert run.american(0.6) == -150 and run.american(0.4) == 150
assert run.payout(-125) == 0.8 and run.payout(130) == 1.3
now = datetime(2026, 12, 27, 0, 0, tzinfo=timezone.utc)
game = lambda date: dict(id="1", date=date, props=[["A", "BOS", "Rebounds", 5.5, -110, -110], ["A", "BOS", "Points", 9.5, -110, -110]])
assert len(list(run.board_rows([game("2026-12-27T03:00Z")], now))) == 1  # only the markets we model
assert not list(run.board_rows([game("2026-12-27T00:30Z")], now))  # nothing in the last hour
assert run.season_of(now) == (2027, "2026-27")
assert run.opener({"lines": {"open": {"scoreboard": [{"spread": 6.5, "overUnder": 220.5}]}}}) == (-6.5, 220.5)
old = dict(id="9", date="2026-12-20T00:00Z", player="A", market="Rebounds", line=5.5, price=-110)
assert run.grade([old], "/nowhere", "2026-27", now)[0]["result"] == "void"
print("ok")

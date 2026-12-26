# Five improvements, checked (Dec 26, 2026)

Backtests at a flat 1 unit.

## 1. Line saves: 3 a day → about 16 (PR #531)
The "hourly" Line history job ran 100 times from Nov 20 to Dec 26: median gap 7.6 hours, longest 26. GitHub drops most schedules on this repo. It now also starts when any of 19 other jobs finishes and the last save is 50+ minutes old. Simulated on Dec 9-26 runs: 16.4 a day, median gap 1.3 hours, 90% under 2.3, longest 4.9. Model props and the picks-at-the-opener job start right after each save. ESPN and saved files only: no odds requests, and Actions is free on a public repo.
Why it matters: 39 of 126 men's ★ totals since Nov 14 never reached the pick log (rules as of today vs what was logged, so partly a rule change).

## 2. Best price (2023-24 openers, today's men's college rules)
| Picks | Average book | Best of 5 books |
|---|---|---|
| ★ totals (206) | 123-83, +12.2% | 125-80, **+16.2%** |
| ★ spreads (141) | 74-67, +2.4% | 77-60, **+6.8%** |

Against DraftKings alone the gain was about +1.2 points on these picks and +2 to +3 on every bet. Caesars had the best number most often (43% / 30%), then DraftKings. One season. ESPN keeps one book after 2023-24. Men's ★ spreads are now in "Best bets now" with the best number (PR #530); totals already were.

## 3. Rule audit (PR #532)
| Rule | Should have fired | Site counted |
|---|---|---|
| NFL wind unders / home underdogs 7+ / road bounce-back | 53 / 15 / 4 | all |
| CFB early unders | 84 | 84 |
| CFB rivalry | 54 pairs; 8 excluded by rule or bet as Heisman games | 46 |
| CFB cross-country | 11 | **9** |
| Men's MAAC unders | 10 decided | **0** (fixed in #530) |
| Women's college games with a line | 381 | **311** (fixed in #530) |

Fixed here: Miami (Ohio)'s "M-OH" spread (7 games unread) and stadiums for Sacramento State and North Dakota State (22 games). The Status page now has a Rules group that flags unread teams and spreads. NBA totals couldn't be compared exactly (the replay lacked last season's ratings).

## 4. Second-model filter
- **NFL prop leads: no.** 2025-26, 459 leads the projection model could rate: 54-48 (-1.0%) when it agreed, 236-121 (+23.8%) when it didn't. Same direction in both seasons. The leads were chosen on these seasons, so their overall ROI is flattered.
- **MLB ★ unders: yes, for April.** No weather in this test. Unders at 8%+ where a second run model (starter K/BB/HR, bullpen) says over: 59-74 (-16.3%) at the opener, 139-151 (-9.4%) at the close, down in both 2025 and 2026. The ones it backs are only break-even (+0.1% / +1.1%), so the ★ itself still needs its April check with forecasts. 2025 openers are partly unreliable.

## 5. College football ratings from rosters: no
Rosters and player stats 2016-2025, transfers followed by player id, fit on earlier seasons. Average miss on season net rating, carry-over vs rosters: 2019-22 worse or even (6.82 vs 6.88, 6.24 vs 6.73, 6.54 vs 6.42, 5.69 vs 5.94); better since (5.58 vs 5.13, 6.03 vs 5.55, 6.22 vs 5.82). It didn't help the picks: totals 4+ off the opener 497-378 (56.8%, +74u) now, 513-439 (53.9%, +27u) with rosters. Early spreads and early totals lost either way. Not used.
Script: `cfb_rosters.py`.

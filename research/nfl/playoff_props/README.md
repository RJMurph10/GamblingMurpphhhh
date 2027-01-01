# NFL player props in the playoffs (January 1, 2027)

Do players do more or less than usual in the playoffs, and which prop rules should stay on?

## Data and method
- nflverse player stats and game lines, 1999 to 2025: 309 playoff games.
- "Expected" = his season average, last 5 games, his team's implied points, the spread, what the opponent allows and home or road, fitted on weeks 8 on (the last week left out). "Under" is against a made-up line near that number, not a sportsbook's.
- Control: regular-season games between two playoff teams.
- Real lines: the 2024 playoffs in full (13 games, prices) and four 2025 games (no prices, graded at -115).
- 24 stats were compared, so one or two would look good by luck.

## What changes (1999 to 2025)
| Stat | Player games | Against expected | Under, regular season | Under, playoffs |
|---|---|---|---|---|
| QB rushing yards (4+ carries a game) | 177 | +22% | 50.0% | 40.7% |
| QB carries (4+ a game) | 177 | +13% | 53.9% | 46.3% |
| QB pass attempts | 593 | +5% | 51.7% | 45.4% |
| RB rushing yards (10+ carries a game) | 681 | -10% | 50.0% | 57.0% |
| RB carries (10+ a game) | 681 | -6% | 51.7% | 57.6% |
| Tackles + assists (4.5+ a game) | 2,606 | +5% | 53.6% | 49.4% |
| QB passing yards | 593 | +2% | 50.0% | 47.4% |
| Receivers' and tight ends' catches and yards | 1,628 | +1% to +5% | about 50 to 54% | about 48 to 54% |

Regular-season games between two playoff teams don't show the quarterback or running back shifts.

## Real lines
- **Running backs:** the books had it covered. Rushing yards unders 28-34 over the two playoffs.
- **QB carries over:** 20-11, +8.0u for every quarterback (the same bet lost 14% in the regular season). 8-6, +1.7u for 5+ a game at -150 or better.
- **The site's own leads, replayed:** 33-19 in the playoffs. Road QB carries unders 6-5, running QB yards unders 7-2, tackles 8-5, 100+ yards last game 4-0, first game back 2-2, line out 3-2, big back 1-2, kicker 2-1.

## Rule by rule
| Rule | Playoffs, against a made-up line | Call |
|---|---|---|
| QB passing yards under, 15+ mph wind | 42-23 (10-8 since 2017) | now on in the playoffs (tracked) |
| Big-play receiver under, 15+ mph wind (star) | 29-32 | stays off |
| QB passing overs (star) | 312-281; real lines 11-15 | stays off |
| QB carries unders (tracked) | 38-45 on the road; real 6-5 | off in the playoffs |
| QB carries over, averages 5+ | 67-42 | new, tracked, playoffs only |
| Running QB rushing yards under (tracked) | 70-94; real 7-2 | the two disagree: still tracked |
| First game back, catches under (tracked) | 124-91 | stays on |
| 100+ yards last game, catches under (tracked) | 73-66, same as the regular season | stays on |
| Tackles under (tracked) | 166-168; real 8-5 | still tracked |

The 5+ cutoff was picked after seeing the history. Scripts read the workspace's files: `build.py`, `expected.py`, `rules.py`, `rules_2.py`, `real_lines.py`, `real_lines_by_position.py`, `qb_carries.py`, `replay.mjs`.

# NBA rebound props and injuries (December 26, 2026)

Owner: "I bet our logic for injuries would work on nba rebound props". Backtests at 1 unit: opening lines, saved prices from -160 to +150, 2022-23 to December 23, 2026. Games missed are counted from box scores before each game; a player who has a line and doesn't play is void, so nothing uses hindsight. 54,120 rebound unders, -1.5% overall.

## First game back: yes, after a long absence
| Team games missed, rebounds under | Record | Return | 22-23 / 23-24 / 24-25 / 25-26 / 26-27 |
|---|---|---|---|
| 1-2 (the NFL rule) | 1,162-1,094 | -2.5% | +1 / -2 / -7 / -15 / +1 |
| 3-5 | 216-204 | -2.4% | -1 / -9 / +3 / +14 / -8 |
| **6+** | **157-112** | **+11.2%** | +10 / +5 / -1 / +65 / +43 |
| **6+, on the road** | **72-38** | **+25.7%** | +22 / +30 / -2 / +69 / +58 |
| 6+, at home | 85-74 | +1.2% | +3 / -9 / -1 / +60 / +27 |

- Nearby cutoffs: 5+ +7.9%, 7+ +12.0%, 8+ +14.6%, 10+ +8.2%. First two games back after 6+: 309-229, +8.8%.
- Why: he plays 3.3 fewer minutes than his average and gets 0.8 fewer rebounds, and the line drops by only about that much. The overs lose 16.3%.
- **Cautions:** much of the profit is recent. Before 2025-26 it made +4.8% (128-105); since then 29-7. The 95% range for 6+ is -0.3% to +22.7%, and without its five best players it's +6.5%. The road split was chosen after seeing it.
- About 30 road picks in a full season, so 50 live bets take close to two seasons.
- Other props, first game back after 6+: rebounds + assists under 52-31 (+18.3%), points + rebounds + assists under 60-39 (+13.0%). They overlap with this bet. Points, assists, threes, steals and turnovers unders all lose.

## Teammates out: no new bet, but our best picks get better
- Every rebound under by itself loses when a teammate or opponent is out: own top rebounder still out +1.4%, an own big out -1.4%, the opponent's big out -1.9%. Overs lose 5 to 12%.
- Inside our ★★★ rebound unders (line 4.5 or 5.5, or projected 30%+ below): with the team's other top rebounder already out, 448-273, +14.3%, up all five seasons; the rest 2,163-1,420, +9.5%. The line gets raised for the missing teammate and goes too high. Both halves are ★★★, so nothing changes.
- The ★ ones stay about even either way (+2.3% and +0.2%).

## Live
Tracked, not a best bet: `long-absence` (road) and `long-absence-other` (home) in the prop leads. The model props job writes `nba/away.json` from the box scores; a pick waits when the box scores are a game behind. The live count matched the research on all 5,157 checked lines this season. The older 1 to 2 game version isn't used.

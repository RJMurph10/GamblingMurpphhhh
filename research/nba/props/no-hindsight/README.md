# Prop models with no hindsight: what holds up (Dec 25, 2026)

## Correction to the earlier numbers
Our saved prop lines are **openers** (median 16 hours before tip). The points, 3s and assists tests from earlier on Dec 25 let the model know who actually played, closing spreads and all, while betting those openers. That head start made most of the points and 3s "edge". Ignore the +118u / +209u season totals and the three-star table.

| Full card (points, 3s, reb, ast, combos), 1+ edge | Bets | ROI | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|
| Knowing who played | 9,243 | +9.2% | +441u | +190u | +220u |
| Only what was known the night before | 4,252 | +6.9% | +117u | +72u | +105u |
| Closing lines, knowing who played | 9,449 | +0.1% | -119u | +9u | +118u |

Without hindsight there are almost no points bets (91, about -8% on unders) and 3s unders are flat (492, -0.2%).

## What holds: rebound and block unders (openers, flat 1 unit, no hindsight)
Known = regulars who missed the last game, opening spread and total. Each season graded on earlier seasons only.

| Edge | Bets | Hit | Need | ROI | 23-24 | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|---|---|
| 3+ (two stars) | 3,483 | 59.2 | 53.0 | +11.6% | +300u | +53u | +14u | +37u |
| 1 to 3 (one star) | 5,797 | 55.8 | 53.2 | +5.0% | +214u | +11u | +23u | +44u |
| All | 9,280 | 57.0 | 53.1 | +7.5% | +514u | +64u | +37u | +82u |

- Rebounds 5,762 bets, +8.1%, +466u, positive all four. Blocks 3,518, +6.5%, +230u, but -4u in 2024-25.
- A 5+ edge lost in 2024-25 (-10u), so there is no third star.
- 2025-26 lines cover Oct 21 to Dec 1 only.
- **Lines our log could really catch this season** (hour-by-hour replay with saved injury reports, Nov 6 to Dec 22, first time each qualified): rebounds 548 bets, 58.2%, +8.8%, +48u; blocks 70, 60.0%, +15.3%, +11u; assist unders 315, 49.5%, **-7.4%, -23u**.
- Assist unders at true openers won all four seasons (2,459 bets, +7.2%), but not at the lines we caught. Tracked, not bet.

## When to bet
Same picks this season: +7.2% at the opener, +1.5% at the last saved line. The line moved our way 22% of the time and against us 6%. In the last hour before tip the picks lost (171 bets, -3.9%).

## Best price (2023-24 openers, same line, 3+ books)
3,356 picks: average price +6.1%, best price +7.9%.

## The site's star rebound unders (6,005 graded, no-hindsight model as a filter)
| | Bets | ROI | 23-24 | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|
| Model agrees (1+ edge) | 2,524 | +9.6% | +184u | +24u | +21u | +12u |
| Lukewarm (0 to 1) | 1,269 | +6.2% | +65u | +13u | +9u | -8u |
| Model disagrees | 2,212 | -1.6% | -14u | -21u | -4u | +5u |

The disagree slice loses overall, so dropping it meets the owner's ROI rule.

## Other NBA items
- Minutes: average miss 6.11 to 5.92 with foul rate, starter history and games since a long absence (6.18 without hindsight).
- Steals unders 148 bets +2.2%, turnover unders 243 +1.4%: no edge. Rebound overs: 47 bets, too few.

## Other sports, same method
- **WNBA rebound unders hold without hindsight:** 416 bets, 59.6%, +14.2%; +11u (2024), +18u (2025), +30u (2026). The blend weights came from the NBA, so WNBA lines were never used to fit it. Rebounds + assists unders 234, 61.5%, +15.9% (2025 +16u, 2026 +22u). Points none.
- **Men's college basketball (Nov 12 to Dec 19):** model found only 50 bets. Every over market lost: 3s -22%, rebounds -19%, PRA -14%, points and pts+reb -10%, assists -6%. Do not bet college prop overs.
- **NFL (2025, 2026):** 3,830 bets, +1.3%. No edge from the model. Small: receptions overs 51 bets, 72.5%, +34% (both seasons); receiving yards overs 369, +8.3% (+1 / +14). Keep the existing tracked rules.
- **NHL:** no better than the book on shots, points or assists; saves unders 1,080 bets, -0.1%.

## Live
`scripts/nba-props` + `.github/workflows/nba-model-props.yml` (hourly, no odds requests) write `props-site/nba/model-props.json`; panel "Model picks" on /nba/props. The production engine reproduced the table above bet for bet.

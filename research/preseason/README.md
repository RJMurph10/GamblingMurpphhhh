# Exhibition games: NFL, NBA, NHL preseason, MLB spring training, NBA Summer League (December 28, 2026)

Owner's ask: edges in preseason and Summer League, player lines included, with as much history saved as possible and kept apart from the
regular season. Backtests, 1 unit a bet, closing lines unless it says open, -110 where a price is missing.

## The data (its own branch, `preseason-history`)
`scripts/preseason/export.mjs` + `.github/workflows/preseason-history.yml`. ESPN's free feeds, no odds credits. It ran December 28, 2026.
One file per league and year: lines per book, player props, box scores, starters, score by period. Never mixed into regular-season files.
Once merged it also runs weekly, March to October, for the current year.

| Games | Years | Box scores | With game lines | Player props |
|---|---|---|---|---|
| NFL preseason | 2018-26 (none 2020) | 423 | 422 | none (2026: halves, quarters, team totals) |
| NBA preseason | 2018-26 (none 2020) | 578 | 411, from 2021 | 2026 only |
| NBA Summer League | 2018-19, 2022-26 | 638 | 355, from 2022 (2026: 37 of 94) | none |
| MLB spring | 2018-26 | 3,694 | 1,771, 2020-25 | none |
| NHL preseason | 2018-26 (none 2020) | 791 | 509, 2021-25 | none (2025: 1st period, team totals) |
| WNBA preseason | 2018-26 (none 2020) | 101 | 22 | none |

## Leads after the fresh-season check
The first pass (2022-26) found the leads. The older seasons were saved afterwards, so they are a fair second test.

| Lead | First pass | Fresh seasons | Together | Verdict |
|---|---|---|---|---|
| NFL dogs of +3 or less | 70-38 | 61-37 (2018, 19, 21) | 131-75, +44.3u, +21.1% | Strong. Up 7 of 8 seasons, 95% range +9% to +33% |
| ...not in a team's final preseason game | 54-21 | 48-29 | 102-50, +43.0u, +27.7% | Best version. Final games 29-25 |
| ...on the moneyline | 54-45 | 57-42 | 111-87, +47.2u, +23.6% | Good |
| MLB spring unders in Arizona | 256-197 | 155-122 (2020-22) | 411-319, +54.8u, +7.4% | Good. Won 6 of 6 springs, 95% range +1% to +14% |
| MLB spring under, total 11+ | 113-73 | 51-44, +2.4% | 165-117, +31.9u, +10.9% | Weaker than first reported |
| NBA preseason dogs of +6.5 or less | 154-114 | 18-30 (2021) | 172-144, +3.2% | Dropped |
| NHL under 6.5 | 76-42 | 1 game | - | No fresh games to test it on |

- 45% of the Arizona games have no saved price and are graded at -110. Florida unders lose (392-382, -28.5u).
- NFL unders at 37+ went 57-29 in 2018-21 but 75-67 since: faded.

## Player props: NBA preseason 2026 (DraftKings "X or more" lines, 61 games, 97 players)
| Bet | Bets | Hit | Price implied | Return |
|---|---|---|---|---|
| All X+ overs | 1,202 | 33% | 52% | -35.9% |
| Points X+ | 199 | 36% | 50% | -27.8% |
| Points X+, regular season, same feed | 7,081 | 47% | 52% | -9.5% |

- Every market lost. Resampling whole games, the hit rate is 28% to 38%.
- Why: those players averaged 22 minutes, against 27 for the regular-season group. Starters play 17 to 20 minutes in a team's first game, 23 to 24 by the fourth.
- Rookies and second-year players lose less: 2026 Summer League players hit 41% (100 bets), still under the price.
- The other side (under) is not in ESPN's file. If it is offered at -120, a points under would have returned about +17%.
  One preseason, and props in one game move together, so it is tracked at most. Early games are the best spot.

## Summer League
- Underdogs +3 to +6.5: 118-81, +24.2u, +12.2% (27-11, 24-21, 26-23, 29-20, 12-6). 95% range -1% to +25%, and the range was picked after looking. Track.
- All underdogs 193-161, +3.0%. Action Network's 61% from 2016-19 has mostly gone. Overs 186-168, a small loss. Game number, tired legs, line moves: nothing.
- **Player props:** no saved lines anywhere free, so no edge can be proved yet. Patterns from 638 box scores:
  - Top-five picks (112 games found): average about 16 points, 20+ in 32% (58% for the 2026 class).
  - Shots predict the next game better than points do (0.40 against 0.35).
  - Few shots, many points (9 or fewer shots, 15+ points): 16.7 points, then 11.1 next game; lower 78% of the time.
  - Many shots, few points (15+ shots, under 15 points): 11.7, then 13.9; higher only 52% of the time.
  - Cooper Flagg 2025: 10 points on 21 shots in his first game, then 31 on 21 shots.
  - 28% of starters who scored 18+ didn't play again.

## Cautions
About 250 rules looked at in all. Limits are low and lineup news moves lines. All tracked, no stars.
NFL and MLB player props have never been saved by ESPN for exhibition games.

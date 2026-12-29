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
| NHL preseason | 2018-26 (none 2020) | 791 | 509, 2021-25; 2026 totals from Fox Sports | none (2025: 1st period, team totals) |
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

- (First version: one book's price, -110 where missing. The fine-tuned table below uses every book's.) Florida unders lose (392-382, -28.5u).
- NFL unders at 37+ went 57-29 in 2018-21 but 75-67 since: faded.

## Fine-tuning and stars (December 28, 2026)
Each cut was judged on the first-pass seasons and the fresh seasons separately; a slice is dropped only if it doesn't pay by itself.
"Fresh" means seasons not used to find the lead. Prices: middle price across every book (all Arizona games have one).

| Rule | Record | Units | Return | Seasons up | Fresh seasons | Grade by our rules |
|---|---|---|---|---|---|---|
| **NFL preseason underdog, +3 or less, before the team's final preseason game** | 102-50 | +43.0 | +27.7% (95%: +13 to +41) | 7 of 8, last five all up | 48-29, +18.3% | ★★★ |
| **MLB spring under in Arizona, March on** | 379-270 | +78.1 | +11.8% (95%: +5 to +19) | 7 of 7 (2020-26) | 189-140, +34.7u | ★★ (10.4% a bet over the last five on paper, held one lower: 2026 prices are assumed) |
| Summer League underdog, +3 to +6.5 | 118-81 | +24.2 | +12.2% (95%: -1 to +25) | 4 of 5 (2024 went 26-23, -0.8u after the juice) | none left | ★ |
| NHL preseason under 6.5 | 76-43 | +21.5 | +18.0% (95%: +2 to +33) | 4 of 5 (2021 was a single losing bet) | none left | ★ |
| ...first three games | 40-15 | +19.6 | +35.6% | 4 of 4 | none left | slice of the rule above |
| NBA preseason player unders | one preseason | - | - | 1 of 1 | none | Tracked (needs three seasons) |

- **NFL:** final games are 29-25 (16-17 in the last five seasons), so they earn no star. Either type of game script works: totals of 37+ 75-36, under 37 56-39.
  Underdogs of +3.5 and +4 lose (46-46, -5.6u). The moneyline did +30.2% (87-59), with bigger swings; the spread is the pick. In a season with four
  preseason weeks the "final" game is each team's fourth. Both teams must have a game left to play after this one.
- **Arizona:** February unders lose (72-81, -15.4u), in both sets of seasons, so they're out. Totals under 10 are the thinnest slice (+4.7%) and stay.
  It holds at each big book by itself (ESPN BET +12.4%, Caesars NJ +13.9%, DraftKings +16.9%, MGM +14.8%), at the open (121-90, +16.3%, 2024-25) and
  with every bet priced at -120 (+7.5%). Resampling whole days: +5% to +20%. Dropping February was decided with every season in view.
  **Spring 2026: 59-47-2, +6.6u.** ESPN had no lines, so the totals come from Fox Sports' daily scores pages, March 1 to 22 (`mlb_2026_totals.json`, 109 games,
  every score matched to ESPN; 23 and 24 not read, and games Fox shows without a total are left out). No prices there: -110, the middle price of earlier years.
  Books did raise their totals (11.2 on average) for games averaging 11.6 runs. It faded by week: 20-13, 24-19, 15-16. ~~★★★ waits for real prices in March 2027.~~ **December 29, 2026:** real lines came from Action Network (`action_fill.py`): 2026 is
  63-52-3, +5.2u with the 10 games the list missed. Last five springs 306-227, +53.7u, +10.1%: ★★★, by a hair.
  Games those clubs played in Texas, California, Nevada or Wisconsin no longer count: 23-22, -1.5u in 2020-25, so the slice loses by itself. `m26.py` has the check.
- **MLB under 11+:** the Arizona rule covers the good part. Florida at 11+ alone is 43-36, +3.0%: dropped.
- **Summer League:** luck alone finds some spread range that wins every season about 8% of the time, before the other angles tried. Lower-total games did better
  (61-30) but that was found by looking. It meets the ★ minimum by seasons, but it's the thinnest star here: the range was picked after looking.
- About 300 rules looked at in all, so expect returns below these. Lines before 2024 have no opener.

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
Limits are low and lineup news moves lines. See the grades above.
NFL and MLB player props have never been saved by ESPN for exhibition games.

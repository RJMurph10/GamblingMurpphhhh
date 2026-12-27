# Why picks win and lose: the review loop (December 26, 2026)

Owner: a system that analyzes why best bets miss and makes the model stronger, "also for the wins too". NFL and NBA first.

## What runs
`scripts/review/review.mjs`, after every Props daily run (`review.yml`). Saved files and nflverse only: no odds requests. Page: `/review`.

1. **One main reason per graded pick, same yardstick for wins and losses:** close to the line, played 15%+ more or less than usual (NBA minutes, NFL snap share), usual time with bigger or smaller numbers; game bets: close, overtime, not close.
2. **Pregame splits by rule:** road, spread, total, price, back-to-back or short week, teammate out, line size, division, indoors. Only these can change a rule, because only these are known before the bet.
3. **Trials:** a split 2+ standard errors apart with 25+ bets on each side goes on trial, for worse or for better. Only the next 50 matching picks count. Each question is asked once a season.
4. **Decision:** a trial that holds up is shown as ready. The owner decides, through a pull request. Nothing edits rules or past picks by itself.
5. **Star drop:** a rule behind after 50+ live bets, by more than bad luck explains against its own backtest (95%, one side), loses a star; a second after 100+. It comes back if the record does. A best bet keeps one star until the owner removes it. Records: `review/live.json`; rules changed on December 26 start on December 27.

## Why trials are needed (`review_loop_sim.py`)
The same steps replayed on past seasons (NBA rebound unders 2022-23 on, two NFL prop rules):
- Losing splits 2+ standard errors apart came up only 5 times.
- NBA (4): -2.9% before, -5.8% over the next 50 bets, 3 of 4 still losing. NFL (1): -14.9% before, +1.3% after.
- Too few to call the method proven. It's a filter against bad changes more than a source of new edges.

## How often the star drop is wrong (simulated, checked every 10 bets, backtest +10%, about -115)
| True win rate | Dropped by 50 bets | By 100 | By 200 |
|---|---|---|---|
| 58% (good) | 6% | 13% | 20% |
| 55.5% (thin edge) | 11% | 25% | 42% |
| 50% | 34% | 64% | 88% |
| 47% | 50% | 83% | 98% |

## First run, this season through December 26
- 599-414, +78.0u, wins and losses by reason:

| Reason | Wins | Losses |
|---|---|---|
| Close to the line | 133 (22%) | 111 (27%) |
| Played more than usual | 4 (1%) | 142 (34%) |
| Played less than usual | 107 (18%) | 0 |
| Usual time, bigger numbers | 14 (2%) | 142 (34%) |
| Usual time, smaller numbers | 306 (51%) | 3 (1%) |

- These include picks today's rules would have made earlier in the season, so they aren't a live record.
- Playing time decides about a quarter of the results (111 wins, 142 losses). It isn't known before the game, so the way to use it is a better minutes projection, not a filter.
- No pregame split is strong enough for a trial. Closest: ★ NBA rebound unders with a line of 8.5+, 23-29 (gap 1.6).
- The one-star NBA rebound unders are 226-189, -10.6u this season (+1.1% backtest).

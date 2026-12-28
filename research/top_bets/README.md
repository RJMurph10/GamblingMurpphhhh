# Top bets of the day (December 28, 2026)

Owner: "a top bets of the day so like a top ten and a top 3 like the highest graded bets in order for each day".

- **Page:** `/top` ("Top 10" beside Home), plus today's top 3 on the home page. Code: `src/lib/shared/top-bets.ts`.
- **What's in it:** every league's ★ best bets, games and props. Tracked picks and leads never get in. If a day has only 5 ★ bets, the list has 5.
- **Order:** stars first, then the rule's return per bet with one standard error taken off, then start time. The rule is graded, not the single game.
- **One bet per player, per game side and per total.** Two rules just as strong on opposite sides drop out together.
- **1 unit each.** Rank is strength, never stake.

## Does the order mean anything? (this season, April 7 to December 27, 246 days with a result)

| Rank that day | Record | Units | Return |
|---|---|---|---|
| 1 to 3 | 404-258 | +107.0 | +16.2% |
| 4 to 10 | 455-337 | +59.8 | +7.6% |
| 11 to 20 | 414-300 | +57.8 | +8.1% |
| 21 and lower | 823-611 | +96.5 | +6.7% |

By stars: ★★★ 807-478, +216.7u, +16.9%. ★★ 774-559, +128.3u, +9.6%. ★ 515-469, -23.9u, -2.4%.

- The order was fixed before these results were looked at. No other order was tried.
- **It flatters the list:** stars and returns come from records that include this season, and many days are backtests.
- The top 3 stands out; ranks 4 to 10 did no better than 11 to 20.
- Not capped per game: on some days several picks are from one game, and they can lose together.

## Saved lists

`.github/workflows/top-bets.yml` opens the published page about every two hours from 9 AM to 11 PM ET and saves each day's list to props-site
`picks/top/<year>.json`. A bet can join or leave only until its game starts; after that the list, the order and the
stars stay. Days without a saved list are labeled Backtest. The job starts working once the page is published.

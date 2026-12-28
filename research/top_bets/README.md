# Top bets of the day (December 28, 2026)

Owner: "a top bets of the day so like a top ten and a top 3 like the highest graded bets in order for each day".

- **Page:** `/top` ("Top 10" beside Home), plus today's top 3 on the home page. Code: `src/lib/shared/top-bets.ts`.
- **Bet of the day:** number one on the list, on its own card on both pages. Once its game starts it stays number one, whatever is posted later.
- **What's in it:** every league's ★ best bets, games and props. Tracked picks and leads never get in. If a day has only 5 ★ bets, the list has 5.
- **Order:** stars first, then the rule's return per bet with one standard error taken off, then start time. The rule is graded, not the single game.
- **One bet per player, per game side and per total.** Two rules just as strong on opposite sides drop out together.
- **1 unit each.** Rank is strength, never stake.

## Does the order mean anything? (this season, April 7 to December 27, 250 days with a result)

| Rank that day | Record | Units | Return |
|---|---|---|---|
| **1 (bet of the day)** | 159-89 | +56.2 | +22.7% |
| 2 | 129-96 | +21.6 | +9.6% |
| 3 | 124-77 | +31.5 | +15.7% |
| 1 to 3 | 412-262 | +109.2 | +16.2% |
| 4 to 10 | 475-356 | +56.6 | +6.8% |
| 11 to 20 | 440-330 | +47.1 | +6.1% |
| 21 and lower | 936-678 | +116.1 | +7.2% |

By stars: ★★★ 807-478, +216.7u, +16.9%. ★★ 941-679, +136.2u, +8.4%. ★ 515-469, -23.9u, -2.4%.

**Correction:** the first count missed most NHL props (the schedule hadn't loaded): top 3 404-258, top 10 859-595.
The table above matches the page.

- The order was fixed before these results were looked at. No other order was tried.
- **It flatters the list:** stars and returns come from records that include this season, and many days are backtests.
- The top 3 stands out; ranks 4 to 10 did no better than 11 to 20.
- Not capped per game: on some days several picks are from one game, and they can lose together.

**Since then** the page also counts January to April 2026 and lacrosse: 2026 is 209-128 (+62.3u) for the bet of the day, 572-350 (+164.7u) for
the top 3 and 1278-839 (+295.9u) for the top 10. Every year since 2022 is on the calendar: `research/calendar/README.md`.

## Saved lists

`.github/workflows/top-bets.yml` opens the published page about every two hours from 8 AM to 10 PM ET and saves each day's list to props-site
`picks/top/<year>.json`. A bet can join or leave only until its game starts; after that the list, the order and the
stars stay. Days without a saved list are labeled Backtest. The job starts working once the page is published.

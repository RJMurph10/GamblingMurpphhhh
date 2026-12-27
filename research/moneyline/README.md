# Moneyline best bets (December 26, 2026)

Owner: "Can we do money line best bets". Earlier work found plain moneyline models don't beat the price (NBA, MLB, NFL coaches). So every spread rule was graded again with the same teams bet to win outright, 1 unit at saved prices. Backtests, not live results. About ten rules, each cut by underdog and favorite, so some of this is luck.

| Rule (same teams, moneyline) | Record | Units | Return | Seasons up | Same teams' spread |
|---|---|---|---|---|---|
| **Women's college, underdog vs a short-handed team, ratings agree** | 76-82 | +91.4 | +57.8% | 5 of 6 | +44.4u |
| Same rule, favorites | 130-24 | +28.0 | +18.2% | 6 of 6 | +57.9u |
| **NHL, rested home team vs a team on a back-to-back, opener** | 1727-1153 | +89.7 | +3.1% | 11 of 15 | |
| NHL, road team with 2+ days off vs a home back-to-back, opener | 159-124 | +31.2 | +11.0% | 9 of 15 | |
| NFL road team off a 28+ loss | 65-99 | +24.1 | +14.5% | 15 of 21 | +12.6u |
| NFL home underdog 7+ | 89-304 | +5.9 | +1.5% | 13 of 21 | +25.3u |
| College football, cross-country home team | 90-59 | +20.4 | +13.7% | 6 of 12 | +17.3u |
| College football, road team in a rivalry | 264-285 | -4.1 | -0.8% | 4 of 12 | +49.3u |
| College football, road bounce-back | 186-440 | -61.2 | -9.8% | 5 of 12 | +53.1u |
| WNBA, 6+ game losing streak | 47-128 | -14.5 | -8.3% | 2 of 9 | +26.5u |
| Men's college spreads 6+ off, line 20 or less | 22-81 | -15.3 | -14.9% | 1 of 4 | +38.3u |
| College lacrosse, home underdog | 238-582 | -50.4 | -6.1% | 1 of 4 | +120.1u |
| NLL road underdog (one season of prices) | 19-19 | +7.9 | | | +11.6u |

Spreads are at -110. Lacrosse, NFL and college football rows leave out games with no moneyline.

## Added
- **★ Women's underdog moneyline** (`wcbb-short-ml`). Last five seasons 55-68, +71.6u, up in 4 of 5; down 3.0u on 3 bets in 2026-27. Without its 10 biggest wins it's still +40.8u, every price agrees with that game's spread, and each book with 10+ of the rule's bets made money. Most of it is 2022-23 and 2023-24: books posted far more of these games then, so expect about 5 to 8 bets a season. Capped at ★. It wins and loses with the spread pick on the same team. The underdog cut was chosen after seeing the results. Counted from December 27, 2026; earlier games show as backtests.
- **NHL rested home team** (`nhl-rest`, logged with the tag "rested"): tracked. Up in each of the last five seasons that have openers (2021-22, 2023-24 to 2026-27: 536-334, +54.7u, +6.3%), but 2022-23 has only closing prices (-6.9u) and it lost in 4 of the 10 seasons before 2021-22 (2013-14, 2015-16, 2016-17, 2019-20). At the close it's +1.2%, so the price has to be taken early. It becomes a ★ by itself once it's ahead on 50 live picks. When the model's pick is on the other team, the model's shows.

## Not added
- **NFL bounce-back moneyline:** without its 3 biggest wins it's +2.6u on 166 bets. Keep the spread.
- **NHL rested road team:** up in only 3 of the last 5 seasons with openers, on about 20 bets a season. Recheck in April.
- Every other rule: the edge is in the points, not in winning outright.

## Already on the site
PLL home underdog (23-9, +19.4u) and PLL faceoff edge (20-5, +13.3u) are moneyline best bets.

Data: nflverse and CollegeFootballData moneylines; ESPN lines (`lines-history` branch); sportsbookreview archive (NHL 2011-12 to 2021-22). In 2022-23 and 2023-24 several books' NHL moneylines are three-way (the two sides add up to under 100%), so only two-way prices are used, the middle one.

# Moneylines in every sport (December 26, 2026)

Owner: "can we look into all sports money line wise wnba nfl lacrosse mlb etc". The bar: a winning record and a profit, across several seasons. Backtests at saved moneyline prices, 1 unit.

**Data:** NFL 2006-2026, college football 2013-2026, NBA 2007-08 on, NHL 2011-12 on, MLB 2022-2026 (2011-2021 kept apart, about half its prices don't add up), men's college 2019-20 on, women's college 2021-22 on, WNBA 2018-2026, college lacrosse 2023-2026, college baseball 2024-2026 (openers; the saved closes before 2026 are wrong). PLL and NLL have too few games to search; their rules are in `README.md`.

**Search (`all_scan.py`):** about 70 spots a sport (rest, streaks, blowouts, upsets, rematches, records, our rating or past prices against today's price), alone and in pairs, at six price ranges: 1,000 to 10,000 rules a sport. The same search was rerun 25 times on made-up results drawn from the prices, to show what luck finds.

| Sport | Rules that passed | By luck (average, top 5%) |
|---|---|---|
| NFL | 50 | 61, 84 |
| College football | 33 | 37, 58 |
| MLB | 47 | 43, 72 |
| WNBA | 34 | 40, 67 |
| NBA | 58 | 39, 54 |
| Men's college | 100 | 69, 81 |
| Women's college | 31 | 15, 31 |
| NHL, opener | 64 | 37, 52 |
| **College lacrosse** | **35** | **11, 21** |

**Strict check (`all_strict.py`):** the 15 best rules picked on older seasons only, then bet once on the newer ones. NFL 477-470 (-45.8u), college football 414-435 (-65.9u), MLB 242-248 (-32.2u), WNBA 162-130 (-3.0u), NBA 559-561 (-12.5u), NHL opener 702-698 (-44.8u), men's college 536-423 (-24.8u), women's college 220-182 (+12.2u), lacrosse 97-70 (+6.8u), college baseball 281-225 (-0.6u). Rules found by searching don't last, so only ones with a reason behind them were kept.

## Worth adding
- **College lacrosse: a home team our ratings like 6+ points more than the price does, -250 to +150.** 96-64, +31.7u, +19.8%. Every season won and made money: 22-18 +4, 25-18 +7, 30-12 +16, 19-16 +4. The rating is the average of two: results so far, and the prices teams have been given so far. Cutoffs of 4 to 8 points and every price range tried up to +200 made money too. Underdogs 46-39 (+17.1u), favorites 50-25 (+14.6u). Without its 10 biggest wins, +17.1u. The same teams' spreads made +22.4u. Road teams lose (276-305 at these prices), and home underdogs longer than +150 lose badly (80-337, -69.9u): bet those on the spread. The averaging and the cutoff were picked after seeing all four seasons, so it should be tracked first. About 40 bets a season, from February.

## Worth tracking
- **NBA road team that has lost 5+ straight, -250 to +150.** 150-99, +45.4u, +18.2%, up in 15 of 20 seasons and each of the last five (38-21, +15.4u). At home the same spot is even (272-254, -4.3u), and streaks of 3 or 4 games make nothing, so it may be luck. A losing streak doesn't pay on the moneyline in the WNBA, NHL, MLB, NFL or college football. About 12 bets a season.

## Nothing found
NFL, college football, MLB and WNBA: no more winning rules than luck gives. In the NHL the rest rule already being tracked is the best one. Men's college looked slightly better than luck, but its picks lost on the newer seasons.

**A trap:** NBA openers that look cheap against the spread went 1073-571 (+225.9u), but the saved spread is the closing one, so it knows where the line went. Removed.

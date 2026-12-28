# Soccer, tennis and UFC edge research (December 27, 2026)

Owner asked whether to add soccer, then to test it along with tennis and UFC. All results are backtests at saved prices, 1 unit flat. Nothing was added to the site. Scripts: branch `soccer-tennis-ufc-research` (`research/soccer`, `research/tennis`, `research/ufc`; paths inside point at the workspace).

## Verdict
| Sport | Result | Decision |
|---|---|---|
| UFC | Fighter 8+ years younger, lightweight (155) and below: 345-135, +49.5u, +10.3% | Real lead. Track it |
| Soccer | Goal totals 0.35+ goals off our number: 331-238, +20.5u, +3.6%, could be luck | Not worth a section |
| Tennis | Nothing beats the opening price | No |

## UFC
- **Data:** results, ages and fight stats from Greco1899/scrape_ufc_stats (GitHub). Prices from shortlikeafox/ultimate_ufc_dataset (2010-2026) and our `lines-history` branch (US books 2019 on, openers from late 2023). 7,021 priced fights; 2026 has only about 200.
- **Our ratings** (Elo, striking, takedowns, layoffs, streaks, age, reach on top of the price; trained on earlier years only): bets with any edge 2,056-1,656, +59.7u, +1.6%. Too thin.
- **Age is what the price misses.** 8+ years younger, all weights: 604-295, +40.5u, +4.5% (95% range -0.9% to 10.0%). The price implied 62.2% wins; they won 67.2% (z 3.3).
- **By weight:** heavyweight and light heavyweight lose (110-76, -13.3u), so they're out. Middleweight and welterweight 149-84, +4.4u. 155 and below (women included) 345-135, +49.5u, +10.3%, 95% range 3.3% to 17.6%.
- **155 and below by season, units:** 2010 -1, 11 +8, 12 +1, 13 +7, 14 +5, 15 -7, 16 +5, 17 +3, 18 +8, 19 -5, 20 +4, 21 +2, 22 +1, 23 +3, 24 +3, 25 +9, 26 +4. 2010-20 +11.7%, 2021-26 +8.9%.
- **Nearby cutoffs also win** (155 and below): 5+ years +5.1%, 6+ +5.1%, 7+ +8.1%, 9+ +8.5%, 10+ +4.9%.
- **At US books only, 2019 on:** 204-73, +22.6u, +8.1%.
- **At the opener (2023 on):** 78-22, +23.0u, +23.0%. The opener beat the close in 69% of the all-weights fights. Bet early.
- **Betting the older fighter:** 135-345, -137u, -28.6%.
- **Cautions:** about 28 spots were looked at, and the weight cut was made after seeing results. If every price were fair, some spot would look as good as the all-weights age rule 8% of the time. Track before calling it a star. About 45 bets a season, mostly favorites.
- **Losing spots:** big underdogs (+300 and up) -29%; blue corner -10.7%; method-of-victory bets -9% to -38%; fighters back from a year off -12.6%. Round totals and 2025-26 method prices look unreliable in the source.

## Soccer
- **Data:** ESPN lines for the five big European leagues, Liga MX, Champions and Europa League; openers from November 2023 (6,278 games). Ratings blend goals with earlier closing lines (the method behind the college basketball and football totals).
- **Vig is heavy:** openers cost about 7% to 10% a bet.
- **Totals 0.35+ goals off the opener:** 2023 -6.7u, 2024 +8.3u, 2025 +22.8u, 2026 -3.8u. At 0.5+: 128-78, +18.2u, up 3 of 4. At 0.6+: +1.8u. For 0.4+, the 95% range is -5.9% to +12.2%. Liga MX and the European cups lose.
- **Handicaps and match winner:** no steady profit. Rest spots, underdogs and draws lose at the close, 2019-2023; favorites break even at best.
- Recheck totals after the 2026-27 season.

## Tennis
- **Data:** Valuebetennis (CC BY 4.0, credit required), Pinnacle opening and last prices, 480,000 men's and women's matches 2021-2026. Tennis-Data.co.uk was not used: its terms rule out model building.
- Neither our ratings nor market-based ratings add anything to the opening price on the main tours. Their +EV bets: men 748-357, -42.2u; women 269-576, -132.4u.
- Every price range loses at every level. Opponents of players off 30+ days: +2.6%, up 2 of 5 seasons.

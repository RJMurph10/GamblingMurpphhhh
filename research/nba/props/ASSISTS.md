# NBA assist props model (Dec 25, 2026)

**Corrected later the same day: these results knew who actually played while betting opening lines. Without that, points and 3s have no edge and assists did not hold at lines we could catch. Use `nba-props-no-hindsight` instead.**

## Method
Scripts: `research/nba/props` (`astm.py` model, `astbet.py` grading, `card.py` full card).
- Each player's assists per minute (long and recent) and his share of teammates' makes; projected minutes; how well tonight's teammates shoot; what the defense allows; team expected points.
- Who he feeds: 300,000 assists from play-by-play linked passer to shooter, so it knows how much of his passing went to someone who is out.
- Also tried: arena scorekeeper lean and a ball handler coming back. Neither helped the projection.
- Average miss 1.934 to 1.910; better in all three test seasons (1.936 to 1.919, 1.946 to 1.915, 1.895 to 1.873).

## Results at flat 1 unit (backtest, earlier seasons train later ones)
| Assists only, edge | Bets | Hit | Need | ROI | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|---|
| 5+ | 1,250 | 58.2 | 52.1 | +11.8% | +81u | +13u | +54u |
| 3 to 5 | 1,159 | 55.7 | 52.5 | +6.2% | +61u | -16u | +26u |
| 1 to 3 | 1,982 | 53.7 | 52.7 | +2.0% | +23u | +1u | +14u |

- Unders 2+: 1,873, 57.4%, +9.8% (+119u, -11u, +75u). Overs 2+: 1,421, 55.2%, +5.5% (+57u, +1u, +19u).
- Only 5+ was clearly positive every season for assists alone; 1 to 3 was flat in 2025-26 and 3 to 5 lost.
- 2025-26 has lines from Oct 21 to Dec 1 only (195 Oct bets -13u, 375 Nov bets +4u); in that season the model was slightly worse than the book's price (log loss 0.6936 vs 0.6911). Other two seasons it was better.
- Combos with the new assist number: pts+reb+ast under 2+ 783, +8.0% (2 seasons, both positive); over 216, 61.6%, +15.1% (both positive); reb+ast under 3+ 833, 58.5%, +8.2% (this season only); pts+ast 2+ under 391, +5.5%, uneven.
- Pockets, watch only: unders on 8+ point underdogs 361, 62.3%, +18.7% (+/+/+); overs on 8+ favorites 257, 59.9%, +14.8% (+/+/+); overs on lines 3.5 to 5.5 458, 58.5%, +13.4% (+/+/+). Weak: overs for bench players -1.9%, overs when nobody is out -1.2%.
- By themselves these are not bets: favorite target out, hot or cold teammates, hot last 3 games.

## Full card: points, 3s, assists and combos, best single bet per player, flat 1 unit
| Stars (proposed) | Edge | Bets | Hit | ROI | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|---|
| 3 | 5+ | 2,197 | 59.1 | +12.4% | +116u | +55u | +102u |
| 2 | 3 to 5 | 2,393 | 57.1 | +7.6% | +88u | +21u | +72u |
| 1 | 1 to 3 | 4,406 | 55.0 | +3.5% | +84u | +34u | +38u |
| All | 1+ | 8,996 | 56.6 | +6.8% | +287u | +110u | +212u |

That is roughly 45 bets a day this season, about 10 of them at 5+. Before assists: 5,114 bets, +135u, +94u, +124u. Nobody missing, 3+: 1,711, +8.4%, all three seasons positive.

## Limits
Past lines and prices that may not be available when betting; the test knew who sat out. Season coverage is uneven (2025-26 is Oct 21 to Dec 1 only; 2024-25 is thin in January).

## Next
Daily job for the full card with 1-unit tracking by star level.

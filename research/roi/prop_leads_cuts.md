# Fine-tuning the other prop rules (December 26, 2026)

Owner: "Could we fine tune edges like this for other props", after the QB carries split. Backtests at 1 unit, saved prices, 2024 to 2026 week 15. Each tracked rule was split by home / road, line vs season average, price, spread, total, short week, division, line size, part of season. A cut had to win on 2024-25, beat what it leaves behind on 2026, hold at nearby settings, and leave behind bets that lose or break even. Scripts: `prop_leads_cuts.py` (splits), `prop_leads_cuts2.py` (nearby settings and the NFL-wide scan), `prop_leads_oline.py`, `prop_scan_all.py` (other sports).

## Changed
| Rule | Before | After | Left behind |
|---|---|---|---|
| First game back, receptions under: price -130 or better | 83-52, +19.6% | 57-29, +32.8u, +38.1% (+38 / +35 / +42) | 26-23, -6.4u, dropped |
| Running QB rush yards under, line 30+: road | 97-59, +12.4% | 53-25, +18.2u, +23.4% (+14 / +24 / +34) | home 44-34, +1.5%, tracked apart |
| 3+ underdog's kicker, field goals over: price -130 or better, 6+ days' rest | 206-175, +7.4% | 179-138, +43.8u, +13.8% (+6 / +8 / +23) | 27-37, -15.7u, dropped |

- 2026 replayed with the live job: 21-8 (+13.7u), 18-7 (+9.2u), 86-54 (+32.2u).
- First game back holds at -110, -120, -125 and -130 (+38% to +40%) and falls to +28% at -140. Without its five best players, +30%.
- Kicker without its five best: +8.6%. Running QB on the road without its five best: +5.6%, so it leans on a few quarterbacks. It overlaps QB carries: one bet per quarterback.

## Corrected: O-line starter out
The old record (229-161, +9.0%) counted any starter who played no snaps, which isn't always known before the game. With only starters listed out or on injured reserve, what the live job sees, it's **164-107, +34.1u, +12.6%** (+17 / +3 / +14).

A cut to 3+ underdogs looked good on the old grading (115-63, +19.9%) but not on the right one: 85-45, +21.8%, down in 2025, and the rest still wins (79-62, +4.1%). Not used.

## Looked good, not used
| Split | Record | Why not |
|---|---|---|
| First game back in a division game | 32-10, +49.2% | 42 bets, and the rest still wins (+6.2%) |
| Tackles under, game total below 45 | 53-24, +25.3% | The rest won 17% in 2026 |
| Big back, total below 45 | 31-13, +31.3% | The rest did better in 2026 (+38% vs +26%) |
| West early, line at or below average | 29-14, +28.8% | 43 bets, and the rest still wins (+6.2%) |
| 100+ yards last game, road | 69-39, +17.2% | +6% in 2026, while home made +32% |

About 200 splits were looked at, so expect less than these numbers live.

## Every other prop
The same splits run on every prop type, found on older seasons and graded on newer ones:
| Sport | Rules tried | Passed on old seasons | Those on new seasons |
|---|---|---|---|
| NFL | 2,419 | 11 | -0.3% |
| NBA | 1,897 | 45, nearly all rebound unders we already have | +0.8% |
| MLB | 1,526 | 3 (pitcher walks and earned runs unders) | +4.4% |
| NHL | 382 | 1 (goalie saves under) | +4.3% |

NBA rebounds + assists under after a line jump: no split beat the rule on new seasons. College football has too few bets per split. WNBA has one clean season of two-way lines. So a split helps a rule that already has a reason behind it; it doesn't create one.

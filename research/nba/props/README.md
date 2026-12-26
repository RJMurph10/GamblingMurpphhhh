# NBA scoring props model: points and 3s (Dec 25, 2026)

**Corrected later the same day: these results knew who actually played while betting opening lines. Without that, points and 3s have no edge and assists did not hold at lines we could catch. Use `nba-props-no-hindsight` instead.**

## Method
- Shots, not points: each player's 2-point, 3-point and free-throw attempts per minute (long and recent), his true shooting pulled toward league average so hot and cold streaks settle, projected minutes, the opponent's shots allowed by type, regulars missing, and his team's expected points from the spread and total.
- Blended with the book's no-vig price. Trained on earlier seasons only. Scripts: `research/nba/props` (`sco.py`, `scobet.py`, `scochk.py`).
- Average miss: points 6.34 to 6.28, 3s 1.324 to 1.317, better in all three test seasons.

## Results, 2+ point edge
| | Bets | Hit | Need | ROI | 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|---|
| Points under | 1,185 | 58.1 | 53.1 | +9.8% | +12 | +3 | +16 |
| Points over | 417 | 57.1 | 53.2 | +7.6% | +5 | +12 | +9 |
| 3s under | 1,244 | 55.0 | 53.2 | +3.6% | +2 | +7 | +7 |
| 3s over | 375 | 58.7 | 52.3 | +12.3% | +7 | +11 | +30 |
| Pts + reb under (2 seasons) | 711 | 61.6 | 53.8 | +14.7% | | +14 | +15 |
| Pts + reb over (2 seasons) | 235 | 61.3 | 53.7 | +14.1% | | +17 | +14 |
| Pts + reb + ast under (2 seasons) | 608 | 57.7 | 53.7 | +7.6% | | +3 | +15 |
| **All, one bet per player** | 3,230 | 57.6 | 53.2 | **+8.5%** | +101u | +71u | +101u |

- By edge, one per player: 1+ +6.9% (5,114), 3+ +10.7% (2,099), 5+ +14.9% (863), 7+ +17.2% (391). Every season positive at every cutoff.
- Nobody missing on his team: 1,181 bets, +8.0%, so it does not lean on injury news. Regulars missing: 2,049, +8.7%.
- Best pockets (watch, not filters): starters' 3s over 250 bets, 62.4%, +20.2%; points under with lines below 10, 466, 60.5%, +14.4%; 7-8+ point underdogs' points under 208, 61.1%.
- Weak pockets: 3s under at 2.5 (349, -3.1%); bench 3s over (125, -3.5%); 3s over at 0.5 (135, -1.9%).
- Hot or cold shooting alone is not a bet: hot players' unders lose 1-3%, their overs lose 9-12%.
- Pts + ast: +3.8% on 229, uneven.
- Whole card with rebound and assist unders, best bet per player: 4,892 bets, 57.2%, +7.8%; +196u, +60u, +124u.

## Units and stars (owner decision, Dec 25, 2026)
Every bet is 1 unit risked, always. Stars show how strong the bet is; they never change the stake.

Proposed star levels (one bet per player, separate groups, backtest):

| Edge | Stars | Bets | Hit | ROI | Units 24-25 | 25-26 | 26-27 |
|---|---|---|---|---|---|---|---|
| 5+ | 3 | 863 | 60.7 | +14.9% | +44 | +38 | +46 |
| 3 to 5 | 2 | 1,236 | 57.6 | +7.8% | +28 | +33 | +36 |
| 1 to 3 | 1 | 3,015 | 55.4 | +4.3% | +63 | +24 | +42 |

Edge 2 to 3 alone was flat in 2025-26. A third star is new: the site rule today stops at two (positive every season). Owner has not confirmed the cutoffs yet.

## Limits
2025-26 lines cover Oct 21 to Dec 1 only, so that column is about six weeks, not a full season.
Backtest at saved lines and prices, which may not be available when betting. It knew who sat out. No lines saved for shots attempted, 3s attempted or free throws made; field goals made only in 2024-25.

## Next
Daily job (projections from sportsdataverse files, lines from `nba/upcoming.json`, no odds requests), tracked at the first price seen; add shot-attempt lines if a free feed has them.

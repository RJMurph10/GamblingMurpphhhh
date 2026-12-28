# The number you can really bet (December 28, 2026)

Found while checking why men's college is behind its backtest. The totals models look for games far off the **opening** line, and both the backtests
and the pick log graded them at the opener. But the opener was often gone when a pick went out.

## Live ★ game picks, the opener vs the number still on the board when posted
| | At the opener (as logged) | At the number there when posted | Average slip |
|---|---|---|---|
| NBA totals | 20-9, +9.2u | **16-13, +1.5u** | 3.4 points |
| Men's college totals | 82-72, +2.5u | **80-74, -1.3u** | 0.6 |
| Men's college spreads | 34-36, -5.1u | 34-36, -5.1u | 0.1 |
| Football | same | same | 0 |
| All ★ spreads and totals checked | 231-199, +11.0u | **225-205, -0.5u** | |

So the live game record is about even, not +11u, and part of "lines move our way" had happened before we posted (from the posted number on: 198 toward, 133 against).

**The saved log still has the opener for picks made before this change.** `fix_logged_lines.py` can correct 191 of them from the first saved copy of each
file (the opener kept beside it as `opener`). It has not been run on the published log: that needs the owner's yes.

## How much a worse number costs (backtests)
| Points worse than the opener | 0 | 0.5 | 1 | 2 | 3 | Close |
|---|---|---|---|---|---|---|
| NBA totals 8+ (own replay: 330-224) | +13.7% | +12.7% | +11.3% | +8.5% | +2.7% | +1.3% |
| Men's college ★★★ totals | +21.0% | +18.0% | +13.3% | +7.8% | +2.4% | +3.4% |
| Women's college totals 4+ | +12.5% | +9.6% | +6.0% | +2.6% | -2.2% | +7.9% |

- **NBA:** games whose line then moved 3+ points our way were 178-68. All the others were 152-156. The profit is being early, nothing else.
  At 3 points worse the seasons are +2.5, +18.2, -6.3, +0.5: three of four up, so the rule keeps one ★, not three.
- Taking only games still 8+ off at the close loses (126-128), so a filter on the edge that's left doesn't help. Speed does.
- **Men's college** slips half a point on average, so its stars stay. **Women's:** the first saved number was about the same as the opener (42-29 both), but
  45 of 116 games had no saved line in time, and lines appear a median 4 hours before tip. Now logged, so we'll know.

## Changed
- Loggers save the number that can be bet at that moment (opener beside it). Dashboards, the calendar and home use the logged number for logged NBA and men's
  college picks (`posted-lines.ts`). Games from before the log stay at the opener.
- The picks job checks every 10 minutes from 8 AM to midnight Central instead of a few times a day.
- Alerts show the opener too, and when to skip.

# Best bets on finished games (December 26, 2026)

Owner: "could we also backfill the best bets in every sport such as nba lacrosse etc" for the card on finished game pages.

`build_1.py` and `build_2.py` (workspace data) write props-site `backfill/<league>.json`: what the rules of December 26, 2026 would have picked at the line and price saved back then. The site marks them "Backtest" and a pick that was really posted always wins over one of these. They're never added to a live record.

| Sport | Filled in | Record |
|---|---|---|
| NBA 2026-27 | Model rebound and block unders | 446-304, +81.6u |
| NBA 2026-27 | Blocks on a back-to-back 30-12; line jump 338-256; long absence 9-2 road, 7-3 home | |
| NHL 2026-27 | Blocked shots 161-116, +7.1u (★★); shots 133-78, +31.1u (tracked) | |
| NFL 2026 | Prop leads, all 11 | 366-203 |
| NFL 2026 | Wind 25-22, strong wind 5-1, home underdogs 7-8-1, bounce-back 2-2, calm Linc 1-2 | |
| WNBA 2025 and 2026 | Rebound unders 308-210, +70.0u; 6+ game losing streaks 28-18, +7.5u | |
| College football 2026 | Prop unders already graded in `cfb/prop-unders-2026.json` | 306-196 |
| MLB 2026 | Wasteful road starters, hits allowed (tracked) 126-92, +16.8u | |

- Already there: college basketball, college football game rules, NBA totals and ★ rebound unders, WNBA totals, PLL and college lacrosse (all seasons in the model file). Lacrosse, PLL and WNBA totals are now marked as backtests too, since those rules were built after the 2026 seasons.
- **Not filled in:** MLB ★ unders. They need the first-pitch forecast for each game, and 2026 weather isn't saved. NLL and college baseball have no best bets.
- NBA lines run through December 23, NFL through week 15.
- Refresh the NFL and NBA leads with `prop-leads.mjs --replay --out picks.json`.

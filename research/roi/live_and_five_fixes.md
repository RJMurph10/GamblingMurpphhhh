# Live record and the five improvements (December 28, 2026)

Owner asked how good the model is and what to improve, then "let's do all of them".

## Live so far, by rule (review job run on December 28's files)
| Rule | Live | Units | Line moved our way / against |
|---|---|---|---|
| Men's college totals ★★★ | 82-72 | +2.6 | 76 / 56 |
| Men's college other spreads ★★ | 33-33 | -3.0 | 36 / 14 |
| Men's college strong spreads ★★★ | 1-3 | -2.1 | 2 / 1 |
| College football total 4+ off | 32-24 | +5.1 | 30 / 15 |
| College football rivalry road team | 10-13 | -3.9 | 13 / 9 |
| College football road bounce-back | 9-3 | +5.2 | 0 / 9 |
| College football prop unders | 31-11 | +15.2 | |
| NBA totals 8+ ★★★ | 20-9 | +9.2 | 23 / 4 |
| NFL wind unders (10 to 15 mph) | 15-4 | +9.6 | 11 / 2 |
| NFL home underdog 7+ | 4-6 | -2.4 | 4 / 2 |

Men's totals before December's changes were picked under the older, wider rule.

## What was built
1. **Live record page (`/live`)**, linked from the footer, the stars page and Top Bets. Each rule's live picks beside its backtest. Under 50 bets says "Too
   early". The daily review now covers men's and women's college, college football and hockey too, so the existing rule (50+ live bets, losing by more than
   bad luck explains: a star comes off by itself) reaches every logged league. **Women's college picks weren't logged at all**; they are now (`wcbb-picks.ts`).
   Caution: early NFL prop picks (rushing and next-man-up from November 8) count from the day the rule was set and were worked out from saved lines, not posted.
2. **Best price:** the Top Bets list and bet of the day show the best big book for games still to start. Each logged pick also saves the best book and DraftKings
   from the same moment (`best-price.ts`), and both get graded, so the page will show what shopping is really worth. Saved lines only, no odds requests.
   Men's college lines are pulled once a day (3:33 PM Central), so most of those prices show late in the day.
3. **Faster news:** the injury job was set for every 10 minutes, but GitHub ran it every 4 to 6 hours. Each run now stays up about 3 hours and checks every
   5 minutes, 9 AM to 11 PM Central. New NBA watch: a 20+ point scorer newly ruled out logs the other side and the under at that moment
   (`nba-news.mjs`, tracked, rules fixed before the first pick). **Replayed later that day: it lost (21-35), so it only logs** (`backfill_dec_28.md`).
4. **MLB under loses its star** from the 2027 season (984-874, +8.3u at real prices, up 3 of 5). Still logged as tracked; picks up to 2026 keep theirs. The other
   losing spreads (men's college, NFL underdogs) stay: too few bets to cut. The NBA ★ spread was already gone on December 7.
5. **One-game limit:** bets on one game barely move together (`one_game_limit.md`). At most two per game in places 4 to 10 of the top ten, from December 29.

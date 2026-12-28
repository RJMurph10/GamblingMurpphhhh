# What could be backfilled for the new features (December 28, 2026)

Owner: "Can we backfill anything with the current information".

## 1. Best price on picks already logged: done, 201 picks
From the line pulls saved since November (`extra-lines/`). For each graded pick: the first pull with it in the 6 hours after it was logged, else the 3 hours before.
Best big book and DraftKings come from the same pull. Marked `later: true` in the pick files. `scripts/picks/best-price-backfill.ts`.

| Picks | Best book | DraftKings | Gain a bet |
|---|---|---|---|
| All 201 | +3.3u | +0.9u | +1.2 points |
| ★ 56 | +5.1u | +5.0u | 0.0 |

- A better line on 43, the same line at a better price on 95. The better line changed only **1** result. DraftKings was already the best on about a quarter.
- So shopping has been worth less than the +4 points in the one-season college test, but 201 picks can't settle it: one or two results flipping would double or erase the gain.
- Not covered: most pulls start December 5, so November football and most college picks have no second book.

## 2. NBA star ruled out: replayed, and it loses
The rule was fixed earlier the same day, before this was looked at. 275 saved injury reports, November 6 to December 28; 87 stars newly ruled out,
56 with a graded game, at the first DraftKings line saved after the report. `research/nba/scripts/news_replay.py`.

| Bet | At the news | At the opener | At the close |
|---|---|---|---|
| Other side, spread | 21-35, -15.9u | 23-33, -12.1u | 20-33, -14.8u |
| Under | 28-28, -2.5u | 29-27, -0.6u | 27-26, -1.5u |

- The spread had already moved 1.5 points on average by the time we saw it, and then moved against the pick (14) more than toward it (6).
- Even the opener lost, so being faster wouldn't have saved it. The teams missing a star covered 35 of 56. That's hindsight and could be luck: **don't flip the rule**.
- Reports were saved every 3 to 4 hours, a median 2.7 hours before tip. The 5-minute check still logs, with no phone alert and no bet.

## 3. NFL injury news log (from November 8): nothing there
Betting the other team at the spread saved with the news: valued players 39-37-1, -1.5u; quarterbacks 3-4-1, -1.3u.

## 4. Not backfilled on purpose
Women's college picks. A replay is already on the calendar as a backtest. Calling it live would defeat the live record page, so it starts at zero.

## Found on the way
The saved injury reports carry ESPN's injury id, not the player's id. Match players by name and team.

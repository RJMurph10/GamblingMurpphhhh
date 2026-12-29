# MLB pitching rules (December 28, 2026)

Every start since 2010 rebuilt as a box score line (`box.py`), so the rules could be graded on complete data and in the years before
there were prop lines. 1 unit a bet, only what was known before each game.

| Rule | Record | Units | By season |
|---|---|---|---|
| Day game, total 8.5 or lower, better-than-average bullpen: starter's earned runs under | 476-327 | +93.5 (+11.6%) | 2024 +15.6, 2025 +40.4, 2026 +37.5 |
| New home starter (10 or fewer career starts), day after a night game, total 8.5+: under | 157-104 | +37.1 (2022-26) | up 4 of 5; 442-310, +90.0 since 2011 |
| Wrigley, wind in 5+ mph, June on: under | 53-30 | +17.7 (2022-26) | up 5 of 5; 154-103, +36.2 since 2011 |

- Bullpen rule: +11.0% at the closing line; worse-than-average bullpens in the same spot +0.6%; nearby settings +11% to +14%. Good-bullpen
  starters gave up about 0.15 fewer earned runs than expected by day in 2011-17, 2018-23 and 2024-26. The day split and the total cut were
  chosen after looking.
- **Retired: wasteful starter, hits allowed under.** 473-329, +10.4% on the saved box scores, but those missed a third of 2024's games and
  counted relief outings as starts. On complete data: 497-403, +3.0%, about -1% in 2026, 95% range -3% to +9%.
- Live code (`src/lib/mlb/spots.ts`) replayed on all 39,000 games: the same side of average for 98.7% of bullpen grades.
- The site's old day/night test called 6:10 PM starts in Cincinnati and Detroit day games; these rules use the 4 PM solar cutoff, which
  matches the official scorer in 2,424 of 2,428 games of 2026.

`check.py` holds the first pass, `pen2.py` the live grade, `game.py` the two totals rules (needs the opening_totals workspace),
`past_bets.py` the calendar rows, `seed.py` the live job's starting file.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties
may contact Retrosheet at "www.retrosheet.org".

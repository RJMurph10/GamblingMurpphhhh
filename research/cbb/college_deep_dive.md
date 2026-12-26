# College basketball deep dive, men's and women's (Dec 26, 2026)

All results are backtests at a flat 1 unit, games before Dec 24, 2026. Scripts: `research/cbb/roster_prior.py`, `deep_dive_base.py`, `deep_dive_model.py` (run in a sandbox against the `cbb-history` / `wcbb-history` branches and sportsdataverse player boxes, 2019-20 on). Break-even at -110 is 52.4%.

## Shipped

### 1. Ratings that start from the roster (transfers included)
Last season's minutes, box-score value and team strength for every returning player and transfer, fit on earlier seasons only. Average miss on a team's season rating (points per 100 possessions):

| | 2022-23 | 2023-24 | 2024-25 | 2025-26 | 2026-27 |
|---|---|---|---|---|---|
| Men, old → roster | 5.43 → 4.91 | 5.58 → 4.49 | 5.83 → 4.54 | 5.99 → 4.94 | 5.59 → 4.46 |
| Women, old → roster | 7.42 → 6.06 | 6.80 → 5.37 | 6.96 → 5.56 | 7.41 → 6.39 | 6.78 → 5.10 |

| At the opener | 2023-24 | 2024-25 | 2025-26 | 2026-27 | All |
|---|---|---|---|---|---|
| Women ★ totals, old | 162-127 | 204-138 | 121-87 | 48-37 | 535-389, 57.9%, +97u |
| Women ★ totals, roster | 185-130 | 207-138 | 132-95 | 54-40 | 578-403, 58.9%, +122u |
| Men ★ spreads, old | 73-52 | 139-107 | 140-110 | 170-139 | 522-408, 56.1%, +67u |
| Men ★ spreads, roster | 46-33 | 107-71 | 124-79 | 136-106 | 413-289, 58.8%, +86u |
| Men ★ totals, old | 135-90 | 125-95 | 249-163 | 77-61 | 586-409, 58.9%, +124u |
| Men ★ totals, roster (not used) | 127-84 | 117-93 | 243-168 | 75-62 | 562-407, 58.0%, +104u |

Women use it for everything; men for margins only. (Men's spreads here have no home edge; the site adds it.) The roster is read from each team's first three box scores, which is public before the season but slightly generous to games 0-2.

### 2. Women's ★ short-handed
Bet against the team missing 35+ more minutes a game of regulars. Regular = 15+ minutes a game over the team's last 10; missing = also sat out its last game. At the closing spread:

86-35, 250-176, 137-86, 42-37, 30-23, 17-12 (2021-22 to 2026-27) = **562-369, 60.4%**; +142u at -110, **+118u (+12.7%) at the saved prices**. 40+ minutes 60.1-60.5%, 50+ 62%. Works for favorites, underdogs, home, road, conference and non-conference; weakest with spreads over 14 (about even). When the roster model agrees: 286-152 (65.3%). Shuffling the missing minutes between games 2,000 times never got above 56.5% (real: 60.1% at 40+).
Caveats: 473 of the 562 wins are before 2024-25. Since then it is 89-72 (55.3%), and ESPN/Betfair lines covered more games in 2022-24. 177 women's games with flipped or suspect spreads were left out; the live record keeps them, so it shows 19-13 this season.

### 3. Women's ★ conference tournament unders
March, neutral site, conference game: 110-78, 142-98, 123-85, 93-68, 54-36 = **522-365 (58.9%), +110u at the closing total**, every season. NCAA tournament games: 89-91, no edge. Men's version: 864-759 (53.2%), not enough.

### 4. Two bugs
- Women's site: ESPN's conference list stops after the SEC, so Southern, Southland, SWAC, Summit, Sun Belt, WCC and WAC teams counted as non-Division I (70 games with openers skipped, quarter weight in ratings). Added back.
- Men's site: ESPN now calls the MAAC "Metro", so the ★ MAAC under never fired this season. Fixed (6-4 on the replay).

## This season on the site's own code
Women ★ 58-33 (+19.7u) → 87-60 (+19.1u): totals 68-47, short-handed 19-13. Men ★ 244-200 (+21.8u) → 221-178 (+22.9u). So this season's units barely move; the gain is in the multi-year tests.

## Tested, not used
- **Men missing regulars:** real but small. The spread moves with it, and 40+ minutes is 1670-1471 (53.2%), +1.5% at saved prices.
- **Women's spreads in a team's first 3 games (roster ratings, 5+ off):** 154-89 (63.4%) at the opener since 2023-24, but 72-74 in 2022-23 at the close and 11-11 this season. A lead for November 2027.
- **Women's games 0-2 totals 6+ off:** 103-57 (64.4%), but 82-39 of it is 2023-24, and 3-7 this season.
- **Shooting luck** (pulling 3-point and free-throw shooting back to average): more bets, same or lower hit rate.
- **Women's totals against the closing number:** 187-194 and 239-249 in 2021-23, better since. Bet the opener.
- **Situations and conferences:** 220 angles per league, both sides, picked on seasons through 2023-24 and graded after. Survivors lost 163u (men) and 46u (women) on the later seasons. Rest, revenge, bounce-back, streaks and conference trends are priced. The exceptions were women's March neutral unders (187-129) and men's MAAC unders (163-115), both now ★.

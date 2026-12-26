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
(Superseded by the ROI tuning section at the end.)
Women ★ 58-33 (+19.7u) → 87-60 (+19.1u): totals 68-47, short-handed 19-13. Men ★ 244-200 (+21.8u) → 221-178 (+22.9u). So this season's units barely move; the gain is in the multi-year tests.

## Tested, not used
- **Men missing regulars:** real but small. The spread moves with it, and 40+ minutes is 1670-1471 (53.2%), +1.5% at saved prices.
- **Women's first three games:** see the follow-up at the end. No pick.
- **Shooting luck** (pulling 3-point and free-throw shooting back to average): more bets, same or lower hit rate.
- **Women's totals against the closing number:** 187-194 and 239-249 in 2021-23, better since. Bet the opener.
- **Situations and conferences:** 220 angles per league, both sides, picked on seasons through 2023-24 and graded after. Survivors lost 163u (men) and 46u (women) on the later seasons. Rest, revenge, bounce-back, streaks and conference trends are priced. The exceptions were women's March neutral unders (187-129) and men's MAAC unders (163-115), both now ★.

## Follow-up: women's first three games, and how solid the roster gain is (Dec 26, 2026)
Ratings rebuilt from each team's first box score only (nothing from later games), trained with two more seasons (2019-20 and 2020-21, built from player boxes). "First three games" = either team has played fewer than 3. Suspect lines (opposite favorite, or 20+ points off) left out.

| 1u at the close | 2021-22 | 2022-23 | 2023-24 | 2024-25 | 2025-26 | 2026-27 | All |
|---|---|---|---|---|---|---|---|
| Spreads 5+ off | 11-5 | 65-55 | 74-50 | 17-9 | 13-10 | 9-15 | 189-144, 56.8%, +28u (+16.5u at saved prices) |
| Totals 6+ off | 4-3 | 46-18 | 65-29 | 7-7 | 7-2 | 3-6 | 132-65, 67.0%, +55u (+48u at saved prices) |

- **No future information:** using one box score or three gives the same results.
- **The first report of 154-89 (63.4%) at the opener was too high.** With the longer training it is 117-80 (59.4%). Bad lines were not the reason (dropping them: 151-86); the record just depends on how the ratings are trained.
- **Spreads:** backing the favorite 62-26 (70.5%), up in all six seasons, but only 2 bets in the last two. Backing the underdog 127-118 (51.8%). The last three seasons together: 39-34.
- **Totals:** nearly all from 2022-24; 17-15 since. 125-56 on overs, 7-9 on unders. In those two seasons every over won 54.7-58.7%, so the books were simply low then.
- **Decision:** no pick. Track both in November 2027; lines cover only 55-70 of these games a season now, about 25 bets.
- **Men:** same spot loses (spreads 141-163 at the opener, 324-347 at the close).
- **Shipped women's ★ totals, retrained with the two extra seasons:** 569-409 (58.2%, +108u) vs 578-403 (58.9%, +122u) shipped and 535-389 (57.9%, +97u) before rosters. Positive every season each way, so the pick is solid, but the roster gain is more like +11 to +25u over four seasons. Ratings left as shipped (margin miss 9.62 either way, 9.82 before).

## ROI tuning and the ★★ tier (Dec 26, 2026)
Every ★ rule was cut by edge, spread size, side, missing players, star scorer out, conference, model agreement and games played. Cutoffs were judged on older seasons (women's short-handed and tournament unders through 2022-23, the rest through 2024-25), then graded on the newer ones. Both columns were on screen together and several hundred cells were looked at, so the newer seasons are a consistency check, not a blind test. Expect future results below these. Women's closing-line rules use saved prices; the rest are -110 at the opener. Always 1 unit; stars show strength.

| ★★ rule | Older seasons | Newer seasons | All | ROI | Seasons up |
|---|---|---|---|---|---|
| Women short-handed, spread 14 or less, roster ratings agree | 133-56 | 85-39 | 218-95 (69.6%) | +29.8% | 6 of 6 |
| Men's spreads 6+ off, opening spread 20 or less | 58-22 | 32-15 | 90-37 (70.9%) | +35.3% | 4 of 4 |
| Men's totals 10+ off the opener | 28-12 | 32-14 | 60-26 (69.8%) | +33.2% | 4 of 4 |
| Women's tournament unders, model total under the line too | 133-82 | 112-68 | 245-150 (62.0%) | +16.9% | 5 of 5 |

By season: women's short-handed ★★ 38-11, 95-45, 58-28, 15-6, 9-3, 3-2; men's spreads 22-10, 36-12, 18-6, 14-9; men's totals 13-8, 15-4, 18-12, 14-2.

**Changed**
- **Women's short-handed ★** now needs a spread of 14 or less and ratings no more than 4 points the other way: 562-369 (+12.7%) → 383-207 (64.9%, +21.0%, +124u). The dropped bets were 179-162 (-6u).
- **Men's ★ spreads** start at 5 points off when the opening spread is 20 or less (5 to 6 off: 124-85, 59.3%, all four seasons up). Over 20 stays at 6 (323-252, 56.2%).
- **Men's team home edge removed.** Built from earlier seasons only and used with roster ratings it hurt: 6+ spreads 413-289 (58.8%) without, 396-292 (57.6%) with; the ★★ slice 90-37 without, 99-54 with.

**Tested, not used**
- **Star scorer out (women):** 167-92 (64.5%) vs 395-277 (58.8%) when the missing regulars don't include the top scorer. Real, but agreement with the ratings separates better, and a missing top scorer alone (15+ minutes, no 35-minute rule) went 130-115 since 2023-24.
- **Women's ★ totals:** no slice held. Neutral sites were 108-61 through 2024-25, then 33-45; unders 162-91, then 48-41. Left at 4+.
- **Men's ★ totals:** games with an opening spread over 20 are 42-48 (-10u), but they were 18-15 before 2025-26, so not a rule yet. Totals 9 to 10 off are 32-35, a reminder that 10+ is a small sample. At the closing line the 10+ picks are 48-38; bet the opener.

**This season on the site's code, through Dec 23:** men's ★ +21.8u (244-200) → +33.2u (251-195): spreads 167-127 (★★ 16-9), totals 78-64 (★★ 14-2), MAAC unders 6-4. Women's ★ 75-51, +17.2u: totals 68-47, short-handed 7-4 (it was 58-33, +19.7u before today's changes).

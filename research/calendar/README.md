# Units calendar (December 27, 2026)

Owner: a "massive calendar" next to Home with each day's units, monthly and yearly counts, and past months and years.

- **Page:** `/calendar` (`src/routes/calendar.tsx`, `src/lib/shared/calendar.ts`). Every league's ★ best bets, 1 unit each, on the Eastern date of the game.
- **Current seasons** are graded on the page by the home page's own code (`useAllModels`, `HomeModel.days`). Checked December 27: all ten leagues' days add up to their home page records, same wins and losses, units within 0.05.
- **Past seasons** come from `src/data/shared/calendar-past.json`: today's rules at the lines saved then. `build_past.py` makes the picks from workspace data, `write.py` writes the file.
- **Finished 2026 seasons** (MLB, WNBA, college lacrosse, PLL) are saved in that file too, so they stay when the site moves to 2027. A live season replaces the file from its first day.

| Year                     | Record       | Units   |
| ------------------------ | ------------ | ------- |
| 2024                     | 5061-3648-13 | +749.1u |
| 2026 through December 27 | 2918-2042-29 | +497.3u |

- **Past years are flattering.** They're backtests, and many rules were built from the same seasons. 2023-24 has far more NBA props saved than any other season, so it dominates 2024.
- **Checked against records on file:** college football matches exactly by rule and season; NFL home underdogs and bounce-back match, wind is a few bets off (wind source).
- **Missing:** see "Backfill to 2018" below.

**To do when a league's new season starts:** save its finished season into the file first (run the calendar, take `home-models-v2` from local storage, `write.py <file>`). Football is next, before August 2027; then the winter leagues before October.

## Tabs: Bet of the day, Top 3, Top 10 (December 28, 2026)

- The calendar's totals, days, months and leagues follow the tab. A day opens to its lines and props; All bets has them behind a button.
- **Past bets:** `public/data/past-bets/<year>.json`, every bet behind `calendar-past.json` with its teams, player, line and price. `build_bets.py`
  is `build_past.py` with those details; `write_bets.ts` writes the files. A test checks that all 2,463 past league days still match.
- The Top 10 page reads the same bets (`use-year-bets.ts`), so both pages always agree. Its 2026 record now starts in January.

| Year                | Bet of the day  | Top 3            | Top 10            |
| ------------------- | --------------- | ---------------- | ----------------- |
| 2022 (from August)  | 55-34, +13.5u   | 144-90, +34.8u   | 399-289, +51.3u   |
| 2023                | 154-84, +50.7u  | 405-234, +116.6u | 1076-757, +168.3u |
| 2024                | 202-118, +62.3u | 532-348, +122.3u | 1427-978, +278.2u |
| 2025                | 196-140, +36.3u | 547-380, +113.2u | 1313-908, +266.0u |
| 2026 to December 27 | 209-128, +62.3u | 572-350, +164.7u | 1278-839, +295.9u |

- **All of it is a backtest.** The stars and the order were set on December 26, 2026 from these same seasons. December 2026's bet of the day is 22-4,
  with wins on the first 14 days: checked, ties go by start time and never by result, so it's hindsight and luck.
- **When a finished season is saved** (see above), also add its bets: dump `HomeModel.bets`, add the league to `write_bets.ts`, run it.

## Backfill to 2018 (December 28, 2026)

`build_more.py` makes the picks, `merge_more.py` adds them (a pick already there stays as it is), `build_preseason.py` writes the preseason file.
6,075 regular-season bets and 361 more preseason bets.

| Added                                                   | Seasons          | Record   | Units  |
| ------------------------------------------------------- | ---------------- | -------- | ------ |
| MLB unders (site code, DraftKings openers, real prices) | 2021-25          | 1016-879 | +34.0  |
| NBA totals 8+ off the opener                            | 2018-22, 2023-26 | 490-352  | +93.5  |
| NBA blocks unders on a back-to-back (809 of 1,102 new)  | 2022-25          |          |        |
| College football game rules                             | 2018-21          | 643-478  | +106.6 |
| College football prop unders, at a harsh -150           | 2024-25          | 311-168  | +39.3  |
| NFL wind, home underdogs, bounce-back                   | 2018 to Jan 2022 | 221-173  | +27.9  |
| NFL bad-weather receiver unders                         | 2024-25          | 49-27    | +17.2  |
| Women's college short-handed and tournament unders      | 2021-22          | 177-99   | +64.3  |
| WNBA 6+ game losing streaks                             | 2018-22          | 44-31    | +9.1   |
| Preseason (all four rules)                              | from 2018        | 635-412  | +161.9 |

- **Thin years:** 2018 to July 2022 have only the rules with saved lines, so those totals aren't comparable with later years.
- **Still missing:** NHL 2024-25 (bad lines), NBA and NHL props after early December 2025, NBA totals 2022-23 (no openers),
  college bowls and Heisman bets, NFL calm Linc and week 18 rules, women's short-handed moneylines (same teams as the spreads).

### Two corrections found on the way

- **MLB ★ under:** replayed on five seasons it's 984-874, +8.3u at real prices (+20.5u at -110). Up in 2023, 2024 and 2025; down in 2022 (-5.8u) and
  slightly in 2026 (-0.8u). About even. At real prices it misses the ★ minimum (3 of 5 seasons), so its ★ is now an exception for the owner to decide.
- **NFL bad-weather receiver under:** 71-39, +24.8u, not 79-31, +37.7u. The first study graded 2025 on the wrong lines (27-8; really 16-14).
  Up in 2 of 3 seasons, so ★★ becomes ★. The tracked QB wind under is 59-33, +18.6u (was 46-20).

## Pending results (December 28, 2026)

Owner: Fernando Mendoza's over still said "Pending" hours after the game. Two causes:

- The NFL QB job ran once a day, around 3 PM Central, before the late games ended. It now also runs after every box score refresh, and the site grades
  finished games' picks from ESPN's final box score by itself (`settlePicks`, every league's props).
- The job graded at the closing line (231.5) instead of the posted 219.5. At 231.5 his pick no longer passed the rule, so the win would have
  disappeared. `qb_stars.py` now keeps each posted row and grades at that line, from December 27.

## Preseason (December 28, 2026)

- The four starred exhibition rules (`research/preseason`) count under their own league: NFL, MLB, NHL and NBA rows, days, months and years, with no
  separate section or switch (owner, Dec 28). The bet itself still says preseason. File: `public/data/past-bets/preseason.json`, 1,200 bets from August 2018.
- They rank in the bet of the day, top 3 and top 10 too, on the calendar and the Top 10 page.
- **2026 lines (December 29, 2026):** ESPN had none for spring training or the NHL preseason and only 37 of 94 Summer League games. They now come from
  Action Network's scoreboard feed: the last line most books had before the game, at the middle price (`research/preseason/action_fill.py`).
  - MLB Arizona unders: **63-52-3, +5.2u** (was 59-47, +6.6u at an assumed -110). All 108 earlier bets matched; 10 games the old list missed went 4-6.
  - NHL under 6.5: **7-7, -1.4u** (was 6-6, -1.2u at an assumed -125).
  - Summer League underdogs: 38 games ESPN had no line for went **20-18, +0.2u** (34 of them in 2026). Games that already had a line are unchanged.
- **Arizona means Arizona:** the rule's games played in Texas, California, Nevada or Wisconsin came off (23-22, -1.5u in 2020-25). Whole rule: 383-275, +76.7u.
- **All backtest**, from rules found in these same games. Nothing was bet live, and no job posts these picks yet.

| Year, everything on | All bets           | Bet of the day | Top 3   | Top 10  |
| ------------------- | ------------------ | -------------- | ------- | ------- |
| 2018                | 295-231, +37.3u    | +5.2u          | +6.7u   | +1.9u   |
| 2019                | 349-253, +64.0u    | +31.2u         | +44.2u  | +65.8u  |
| 2020                | 170-119, +36.2u    | +24.4u         | +29.1u  | +39.3u  |
| 2021                | 630-464, +107.2u   | +22.3u         | +73.3u  | +97.2u  |
| 2022                | 1822-1273, +343.5u | +52.5u         | +84.6u  | +185.7u |
| 2023                | 3957-2997, +472.9u | +38.2u         | +123.4u | +178.3u |
| 2024                | 5868-4215, +878.5u | +69.6u         | +116.0u | +312.6u |
| 2025                | 2966-2178, +446.2u | +33.5u         | +123.0u | +267.0u |

The ranked columns were run before those two MLB changes, so they can be a few units off.

## NHL shot model (December 28, 2026)

`build_nhl_shots.py`, then `merge_more.py`: 1,707 bets on past seasons, and 396 from this season in `public/data/past-bets/this-season.json`.

| Rule                             | Record  | Units  | Shown as |
| -------------------------------- | ------- | ------ | -------- |
| Moneyline, both models 5+ points | 408-273 | +110.5 | Tracked  |
| Total worth 5%+                  | 362-215 | +107.2 | ★        |
| Saves unders, 2+ points          | 488-352 | +80.2  | Tracked  |

- **Unseen test:** openers from November 14 to December 27, 2026 weren't in the backtest that chose the rules. Totals went 49-22 (+22.3u),
  moneylines 15-13 (-2.2u). That gives totals their star, capped at ★ until it has live picks.
- **Tracked rules** are counted and listed on the calendar but kept out of the bet of the day, top 3 and top 10 (`unranked`).
- **`this-season.json`** adds to the live season; a bet really posted wins over the same one there (`notLive`). When 2026-27 is saved into the
  past files, move these rows in and empty it.
- Games with a ★ moneyline already posted (December 17 on) have no backtest moneyline.
- The same 383 bets are on finished game pages (props-site `backfill/nhl.json`).
- No opening lines exist for 2022-23, no totals with prices before 2023-24, and saves lines start in February 2024.

## WNBA totals, new model (December 28, 2026)

`build_wnba_totals.ts` runs the site's own model and swaps the old rule's 271 rows for the new one's 497: 88-64 (+16.0u) in 2024, 108-70
(+28.2u) in 2025, 99-68 (+22.0u) in 2026. The old rule made +44.1u. 2025 and 2026 come from the site's season files, so the WNBA pages and the
calendar match. All of it is a backtest: no WNBA pick had been posted.

Each winter: run `research/wnba/open_model/site_dump.ts` and `site_fit.py` on the finished season to write the next one's start into
`src/data/wnba/total-start.json` (2027's is in).

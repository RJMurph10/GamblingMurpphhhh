# Units calendar (December 27, 2026)

Owner: a "massive calendar" next to Home with each day's units, monthly and yearly counts, and past months and years.

- **Page:** `/calendar` (`src/routes/calendar.tsx`, `src/lib/shared/calendar.ts`). Every league's ★ best bets, 1 unit each, on the Eastern date of the game.
- **Current seasons** are graded on the page by the home page's own code (`useAllModels`, `HomeModel.days`). Checked December 27: all ten leagues' days add up to their home page records, same wins and losses, units within 0.05.
- **Past seasons** come from `src/data/shared/calendar-past.json`: today's rules at the lines saved then. `build_past.py` makes the picks from workspace data, `write.py` writes the file.
- **Finished 2026 seasons** (MLB, WNBA, college lacrosse, PLL) are saved in that file too, so they stay when the site moves to 2027. A live season replaces the file from its first day.

| Year | Record | Units |
|---|---|---|
| 2024 | 5061-3648-13 | +749.1u |
| 2026 through December 27 | 2918-2042-29 | +497.3u |

- **Past years are flattering.** They're backtests, and many rules were built from the same seasons. 2023-24 has far more NBA props saved than any other season, so it dominates 2024.
- **Checked against records on file:** college football matches exactly by rule and season; NFL home underdogs and bounce-back match, wind is a few bets off (wind source).
- **Missing:** MLB before 2026, NBA totals 2022-26, NFL weather and college football player props, NHL 2024-25, NBA and NHL props after early December 2025, NFL calm Linc and week 18 rules, football bowls and playoffs.

**To do when a league's new season starts:** save its finished season into the file first (run the calendar, take `home-models-v2` from local storage, `write.py <file>`). Football is next, before August 2027; then the winter leagues before October.

## Tabs: Bet of the day, Top 3, Top 10 (December 28, 2026)

- The calendar's totals, days, months and leagues follow the tab. A day opens to its lines and props; All bets has them behind a button.
- **Past bets:** `public/data/past-bets/<year>.json`, every bet behind `calendar-past.json` with its teams, player, line and price. `build_bets.py`
  is `build_past.py` with those details; `write_bets.ts` writes the files. A test checks that all 2,463 past league days still match.
- The Top 10 page reads the same bets (`use-year-bets.ts`), so both pages always agree. Its 2026 record now starts in January.

| Year | Bet of the day | Top 3 | Top 10 |
|---|---|---|---|
| 2022 (from August) | 55-34, +13.5u | 144-90, +34.8u | 399-289, +51.3u |
| 2023 | 154-84, +50.7u | 405-234, +116.6u | 1076-757, +168.3u |
| 2024 | 202-118, +62.3u | 532-348, +122.3u | 1427-978, +278.2u |
| 2025 | 196-140, +36.3u | 547-380, +113.2u | 1313-908, +266.0u |
| 2026 to December 27 | 209-128, +62.3u | 572-350, +164.7u | 1278-839, +295.9u |

- **All of it is a backtest.** The stars and the order were set on December 26, 2026 from these same seasons. December 2026's bet of the day is 22-4,
  with wins on the first 14 days: checked, ties go by start time and never by result, so it's hindsight and luck.
- **When a finished season is saved** (see above), also add its bets: dump `HomeModel.bets`, add the league to `write_bets.ts`, run it.

## Preseason (December 28, 2026)

- The four starred exhibition rules (`research/preseason`) are on the calendar as their own rows, with an "Include preseason" switch, on by default.
  File: `public/data/past-bets/preseason.json`, 703 bets from August 2022, written by `build_preseason.py`. The calendar starts in August 2022, so
  the Summer League of July 2022 and Arizona unders before 2023 aren't in it.
- They rank in the bet of the day, top 3 and top 10 too (the Top 10 page as well). The switch turns them off on the calendar.
- **All backtest**, from rules found in these same games. Nothing was bet live, and no job posts these picks yet.

| Year | Preseason adds | Bet of the day, before → after |
|---|---|---|
| 2022 (from August) | 27-15, +9.8u | +13.5u → +17.7u |
| 2023 | 118-82, +24.7u | +50.7u → +55.4u |
| 2024 | 141-91, +35.4u | +62.3u → +71.9u |
| 2025 | 112-72, +25.9u | +36.3u → +35.1u |
| 2026 | 28-11, +14.3u | +62.3u → +58.2u |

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

# Props, the calendar, WNBA and MLB at numbers that could be bet (December 28, 2026)

Owner: "let's do all 3 and could you tell me the unit difference". Follows `bettable_lines.md`.

## 1. Live props: mostly real
266 live prop picks, each next to every prop board saved since. `research/props/live_props_at_board.py`.

| | Logged | Checked at |
|---|---|---|
| Picks saved with a time (NBA, NHL, college, leads), next board about 3 hours later | 64-35, +18.8u | 64-35, +17.7u |
| All 253 with a board before the start, at the last one | 164-89, +51.5u | 160-93, +44.4u |

118 of 120 picks with a time carried exactly the line and price on the board they came from. So props don't have the totals' problem, with one exception:

**NFL wind and quarterback jobs read the opening line as the current one.** `upcoming.json` has the line now in column 4 and the opener in column 7; `weather_unders.py`
and `qb_stars.py` had them the wrong way round. `nfl_opener_mixup.py`.

| Rule | As saved | At the line there when saved |
|---|---|---|
| Quarterback unders in 15+ mph wind (tracked) | 13-8, +3.7u | 12-9, +1.8u |
| Big-play receivers in bad weather ★ | 13-12, -0.4u | 13-12, -0.4u |
| Quarterback overs ★, December 27 on | Mendoza over 219.5, won | **no pick**: the line was 231.5, 7% under our number, not 12% |

(Mendoza threw for 241, so over 231.5 would have won too, but the rule wouldn't have picked it.) Fixed from the next run. Rows already saved are not rewritten.

**Quarterback overs, past seasons:** at the opener 62-30, +15.2u (2024-25). At the last line before kickoff the same picks are 57-35, +6.7u. 2026's 20-4 was already mostly at late lines.
The rule goes from ★★★ to ★★.

## 2. The calendar's past years
NBA totals 3 points worse than the opener, men's college totals half a point worse, quarterback overs at the last line. `research/calendar/bettable.py`; every score on file
reproduced the saved result first.

| Rule | Before | After | Difference |
|---|---|---|---|
| NBA totals | 490-352, +93.5u | 442-394, +7.8u | **-85.6u** |
| Men's college totals | 474-315, +115.9u | 451-316, +94.0u | **-21.9u** |
| NFL quarterback overs | 62-30, +15.2u | 57-35, +6.7u | **-8.5u** |
| **All** | | | **-116.1u** |

By year: 2018 -8.6, 2019 -10.4, 2020 -4.7, 2021 -14.2, 2022 -8.6, 2023 -3.8, 2024 -35.1, 2025 -14.8, 2026 -15.8. Regular-season total 2018 to 2026: +2,443.8u to +2,327.7u.

**This season's dashboards** (games never logged count at the same distance; logged ones at the logged number):

| | Before | Now | If the old log is corrected too |
|---|---|---|---|
| NBA ★ totals | 33-25, +5.0u | 32-26, +3.1u | 29-29, -2.6u |
| Men's college ★ totals | 70-48, +15.6u | 68-48, +13.8u | 65-51, +8.1u |

The slip used is this season's average. Before there were frequent checks nobody knows what it would have been, so past years are an estimate.
Not regraded: women's college (the first saved number matched the opener this season), WNBA and MLB totals (no record of when a pick could have gone out), college football totals (posted days ahead).

## 3. WNBA and MLB, ready for spring
- WNBA ★ totals are logged before games for the first time (`wnba-picks.ts`), MLB's tracked unders too, both at the number there at that moment with the opener beside it.
- One job looks for new lines once a minute, March through October. "Before the lines are up" is on both model pages (MLB: the lowest total that's an under).
- Both count in the live record.

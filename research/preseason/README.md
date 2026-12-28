# Exhibition games: NFL, NBA and NHL preseason, MLB spring training (December 28, 2026)

Owner's ask: are there edges in NBA Summer League, NFL preseason and MLB preseason?
Backtests, 1 unit a bet at saved prices (-110 where a price is missing), closing lines unless it says open.
Data: ESPN's saved lines in `lines-history` (`main/<league>`, season type 1). NFL 2022-26, 244 games with lines; NBA 2022-26, 345;
MLB spring 2023-25, about 970 (none saved in 2026); NHL 2022-25, about 410. 2022 and 2023 have no opening lines.
Check: the 2024 NFL records here (underdogs 32-17, unders 31-18) match VSiN's published ones.

## Leads
| Lead | Record | Units | Return | By season |
|---|---|---|---|---|
| **NFL preseason underdogs of +3 or less** | 70-38 | +26.0 | +23.9% | 12-9, 11-7, 14-5, 11-7, 22-10 |
| same, each team's first two games | 54-21 | +28.5 | +37.5% | 9-5, 9-5, 13-2, 7-4, 16-5 |
| same, taken at the opener (2024 on) | 65-34 | +24.7 | +25.0% | 14-5, 24-12, 27-17 |
| **NHL preseason under, total 6.5** | 76-42 | +22.5 | +19.0% | 18-10, 7-3, 31-20, 20-9 |
| **MLB spring training under, total 11+** | 113-73 | +28.5 | +15.1% | 42-28, 31-27, 40-18 |
| NBA preseason underdogs of +6.5 or less | 154-114 | +23.6 | +8.8% | 33-23, 29-28, 34-23, 30-23, 28-17 |

- **NFL** is the strongest because it was published first, though those counts overlap 2022-25 here: VSiN has underdogs of +1 to +3 at 190-128 since 2015, and road underdogs of +2.5 or less at
  84-43. The 2026 preseason came after both were in print and went 22-10. 95% range +5.7% to +40.8%. Week 3 is 16-17, so skip it.
  Every underdog in the first two games: 95-56, +19.8%. Bigger underdogs on their own: about even.
- **NHL:** 95% range +2.4% to +34.7%. At the open 63-30 (2024-25 on). Totals of 5.5 and 6 are about even. No lines saved for 2026.
- **MLB:** 95% range +1.1% to +28.5%. Both states, but mostly Arizona (82-49; Florida 31-24). At the open 85-50, +11.0%. Totals of 9 to 10.5 are flat.
- **NBA:** 95% range -2.5% to +19.8%, so it could still be luck.

## Didn't hold up
- NFL overs on totals under 37: 64-38 (+18.3%) at the close, but 40-31 at the open, 12-18 in 2024 and 12-9 in 2026.
- NFL unders at 37+: 75-67, flat. Published at 565-436 since 2010, but it stopped working (2025 went 17-10 over).
- Famous coaches: John Harbaugh is 7-8 against the spread since 2022. Andy Reid 7-8.
- NBA totals, MLB underdogs overall, spring split squads (too few with lines), NHL underdogs.

## Cautions
- About 170 rules were looked at, on small samples. The NFL one has outside support; the NHL and MLB ones were found here and need new seasons.
- Limits are low on these games, and lines move on news about who's playing.
- All would start tracked, no star.

## NBA Summer League: no lines saved yet
- Action Network published underdogs at 171-108-7 against the spread from 2016 to July 2019, and overs in Las Vegas at 128-100-4 up to an undated article.
  Nothing newer was found, so it can't be trusted yet.
- `.github/workflows/summer-league-lines.yml` collects every Summer League game ESPN has from 2018 on, with whatever lines it kept. It runs once when merged.

## Dates to be ready for
MLB spring training starts in late February 2027, Summer League in July, NFL preseason in early August, NHL and NBA preseason in late September and October.

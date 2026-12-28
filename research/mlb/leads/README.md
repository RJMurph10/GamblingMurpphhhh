# MLB leads, the NFL way (Dec 27, 2026)

Owner's ask: does the logic behind the NFL leads work for MLB, and how many edges can we find?
Backtests, 1 unit a bet, only what was known before each game. Weather is recorded, not forecast. Not on the site yet.

## What was new
Earlier work had already tried 58 NFL-style situations, 8,622 paired prop rules, home run matchups, platoons,
star absences and park shapes. This round added:
- **Traits on props** (like big back vs light front): ground balls, whiffs, pitches per batter, walks, handedness,
  bullpen quality, umpire strikeouts and walks, park, weather, line vs average. 57,692 rules, picked on 2024-25, judged on 2026.
- **Situations at the opening game lines** (totals, moneylines, run lines): streaks, travel, rest, series game,
  last game's score, starter workload, day after night, weather, month. 60,458 rules, picked on 2021-23, judged on 2024-26.

## As a whole, both scans fail
| Scan | Rules picked (t > 2) | On later seasons |
|---|---|---|
| Traits on props | 181 | -2.5%, 42% won |
| Unders at the open | 54 | -0.8%, 41% won |
| Overs at the open | 27 | -2.2%, 44% won |
| Home / road moneylines | 37 / 18 | -3.7% / -7.6% |
| Home / road run lines | 70 / 13 | -4.9% / -4.0% |

So a rule needs more than a good record. The game leads were rechecked on **2011-20 closing totals at -110** (22,688 games
that took no part in either scan). Of 120 game rules good in both newer periods, 23% won there.

## Sharpened (December 28, 2026): use these versions

A cut was kept only if the bets it drops broke even or lost (owner's rule) and what's left was up in every group of
seasons. About 80 cuts were tried, so expect less than these numbers.

| Lead | Before | After | Bets dropped |
|---|---|---|---|
| 1. New home starter (10 or fewer career starts), day game after a night game, **total 8.5+**: under | 659-515, +82.4u, +6.7% | **442-310, +90.0u, +11.5%** | 217-205, -7.7u |
| 2. **Better-half bullpen**, day game, **total 8.5 or lower**: starter's earned runs under | 346-252, +55.2u, +9.2% | **441-289, +103.6u, +14.2%** | best half, total over 8.5: 229-198, +1.2u |
| 3. Wasteful starter, hits allowed under, **line 4.5+** | 491-357, +75.9u, +9.0% | **473-329, +83.6u, +10.4%** | 18-28, -7.6u |
| 4. Strong road bats under 65F, **totals model leans under too**: under | 589-464, +70.7u, +6.4% | **484-365, +74.1u, +8.3%** | 105-99, -3.4u |
| 5. Wrigley wind in 5+ mph, **June on**: under | 225-173, +30.3u, +7.2% | **154-103, +36.2u, +13.1%** | 71-70, -5.9u |

- **1:** 2011-15 +12%, 2016-20 +9%, 2021-26 +13%. Up 14 of 16 seasons, four of the last five. Also +12.4% at the 2021-26 close and
  +12.7% at FanDuel. Nearby limits hold (3 to 15 career starts: +9.7% to +12.6%). Experienced starters in the same spot: +0.5%. New
  starters without the day-after-night: -3.8%. So it takes both. 95% range +4.8% to +17.9%.
- **2:** 2024 +17%, 2025 +17%, 2026 +11%; +13.2% at the close. The bullpen grade is now the average of three box score measures (hits, walks
  and homers; FIP; ERA), so the site can work it out live. Weaker bullpens, same spot: 349-307, -6.5u. Night games still don't work.
  The total is the closing total adjusted for its price.
- **3:** 2024 +13%, 2025 +12%, 2026 +9%; +8.4% at the close. Low-strikeout pitchers do better (+13.3%), but the bets that cut would drop still
  made +4.7%, so it stays out.
- **4:** still the shakiest: +2% in 2011-15, 0% in 2016-20, +19% since. With forecast error, 2021-26 drops from about +67u to +65u.
- **5:** about 17 bets a season; +2% in 2011-15, then +19% and +20%. With wind forecast error, +31.3u.
- Leads 1, 4 and 5 rarely overlap (26 games in 16 seasons).

## Leads worth following (as first found)
### 1. Inexperienced home starter, day game after a night game: under (opening total)
Home starter has 10 or fewer career starts (counted from 2010) and it's a day game the day after a night game.

| | Record | Units | Return |
|---|---|---|---|
| 2021-26, DraftKings open | 265-208 | +31.2 | +6.4% |
| 2011-20, close at -110 | 394-307 | +51.2 | +7.0% |

- By season from 2011: +6 +8 +1 +7 -6 +5 +7 +5 +8 +10 | +3 +8 +12 +6 -4 +6. Up 14 of 16.
- It first showed up as "little recent workload" (623 bets, +6.2%; older 816, +6.8%; still +5.2% at the 2021-26 close). The
  career-starts wording was picked afterwards because it is easy to count live. 5 or fewer: +3.8% / +7.8%. 20 or fewer: +3.4% / +3.4%.
- The over in the workload version's spot lost 13%.
- Caution: the same spot with an inexperienced ROAD starter does not win (-1.6% / -5.4%), so the reason isn't clear.
- Meets the star rule on paper (up four of the last five seasons).

### 2. Good bullpen behind him, day game: starter's earned runs under
Pitcher's team has a top-quarter bullpen (results so far, only earlier games). Two versions of "good bullpen":

| | Record | Units | Return | 2024 / 2025 / 2026 | At the close |
|---|---|---|---|---|---|
| Full play-by-play, all games | 775-585 | +103.6 | +7.6% | +26 / +42 / +35 | +6.9% |
| Same, day games | 309-194 | +79.4 | +15.8% | +14 / +40 / +25 | +14.2% |
| Same, night games | 466-391 | +24.2 | +2.8% | +12 / +2 / +10 | +2.7% |
| **Box score stats (live version), day games** | 338-240 | +59.6 | +10.3% | +15 / +21 / +23 | +10.1% |
| Box score stats, night games | 504-465 | -19.0 | -2.0% | +6 / -3 / -22 | -1.5% |

- Why it could work: a good bullpen strands the runners he leaves and lets the manager pull him early.
- 95% range for all games, resampling whole team-seasons: +3.3% to +12.3%. The over loses 20.5%. Worst-quarter bullpens lose 2.5%.
- Caution: the day-game split was chosen after looking. The very best 10% of bullpens did only +4.1%.

### 3. Wasteful starter, hits allowed under (already on the site as tracked)
Now 491-357, +75.9u, +9.0%, up all three seasons. Below-median strikeout pitchers: 250-165, +13.5%. Above: +4.6%.

### 4. Strong road lineup in cool weather: under (opening total)
Below 65F outdoors, road team's bats well above average (0.84 standard deviations).
2021-26: 241-151, +67.3u, +16.5%, up five of six, and +14.6% at the close. **2011-20: 348-313, +3.4u, +0.5%.** The older seasons don't back up the size
of it, so follow it, don't trust it.

### 5. Wrigley, wind blowing in 5+ mph: under (opening total)
2021-26: 93-62, +21.3u, +13.3%, no losing season. 2011-20 close: 132-111, +9.0u, +3.4%. At 10+ mph alone it's flat (48 bets).
About 25 bets a season.

## Dead ends
- **Hitter props:** hits, singles, total bases, runs, RBIs, hits + runs + RBIs. No trait held up. The book's cut is too big.
- **Moneylines and run lines** in every situation.
- **Cold-weather unders alone:** +3.2% at the open since 2021, but -3.6% in 2011-20 and down in 2025 and 2026.
- **Heat overs:** +1.1% at the open. Wind blowing out in general: -2.0%.

Files: `t1.py`, `t2.py` traits on props; `t3.py` opening game lines; `t4.py` to `t9.py` follow-ups; `t10.py` to `t13.py` sharpening. Paths are local.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties
may contact Retrosheet at "www.retrosheet.org".

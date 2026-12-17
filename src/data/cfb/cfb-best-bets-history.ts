/**
 * ★ best bets on past college seasons: [wins, losses, pushes] per rule, FBS vs FBS regular
 * season, graded at the consensus closing line (lines: sportsdataverse cfbfastR-data; scores:
 * CollegeFootballData). Rebuilt on 2013–2025 with python/cfb_angle_lab.py --emit-site, one source
 * for every rule (2009–2012 dropped: those lines came from a different source). Bounce-back counts
 * a 28+ point loss; a game where bounce-back and cross-country both fire is bet by neither.
 * "rivalry": road team in a traditional rivalry (src/data/cfb/cfb-rivalries.ts), true home/road, trip < 800 mi
 * (research: claude/cfb-rivalries.md); takes precedence over bounce-back.
 * "rivalry" and "academy" are graded at the consensus OPENING line, as the site bets them (football.csv;
 * closing line where there's no opener); at the close they were 333-244-17 and 30-8-1, 2013–25.
 * "travel" from 2020 on counts 2,500+ mile trips, as the site bets them (football.csv; its 2,000+ counts match
 * this file exactly for 2020–25); 2013–19 stay at 2,000+ (football.csv has few trip distances before 2020).
 * "early" from 2020 on is graded at the consensus OPENING total, as the site bets it (football.csv; the
 * closing counts it replaces match this file exactly for 2020 and 2022–25); 2013–19 stay at the close
 * (this file's source differs from football.csv there).
 * "open-total" is graded at the consensus OPENING total (research/football/scripts/cfb_totals_open.py, week 3 on;
 * no 2020 openers).
 * "snow-wind": under when 0.1+ in of snow falls during the game with 10+ mph wind or 20+ mph gusts (Open-Meteo,
 * research/football/scripts/fetch_cfb_weather.mjs), graded at the opener (closing total when there's none);
 * research: claude/cfb-weather.md.
 * "heisman": the team of a Heisman top-10 vote-getter (2024–25; the live rule uses the odds the week
 * before) in its last regular-season game, team total over (its share of the closing spread and total)
 * plus the spread, both counted; not when both teams had one (Miami–Syracuse 2024, Georgia–Georgia
 * Tech 2025). Rivalry counts are left as bet (the Heisman rule takes the spread from 2026 on).
 * research: claude/cfb-heisman-last-game.md.
 * "bowl-cold" / "bowl-title-loser": non-playoff bowls (2006–25 bowl lines from cfbfastR-data postseason rows, scores
 * from its ESPN schedules), graded as the site bets them: when the two point at different teams neither is
 * bet; when they agree the pick counts under "bowl-cold". Research: claude/cfb-bowls.md.
 */
import type { CfbRuleId } from "@/lib/cfb/cfb-model";

export const CFB_HISTORY: Record<number, Partial<Record<CfbRuleId, [number, number, number]>>> = {
  2013: {
    bounce: [37, 35, 0],
    travel: [12, 9, 0],
    early: [42, 41, 1],
    academy: [2, 1, 0],
    "open-total": [102, 103, 3],
    rivalry: [24, 22, 0],
    "snow-wind": [1, 0, 0],
    "bowl-cold": [1, 2, 0],
    "bowl-title-loser": [1, 0, 0],
  },
  2014: {
    bounce: [27, 31, 0],
    travel: [11, 10, 1],
    early: [39, 43, 1],
    academy: [3, 0, 0],
    "open-total": [93, 74, 0],
    rivalry: [23, 19, 1],
    "snow-wind": [1, 0, 0],
    "bowl-cold": [1, 0, 0],
    "bowl-title-loser": [0, 1, 0],
  },
  2015: {
    bounce: [33, 24, 1],
    travel: [7, 12, 0],
    early: [45, 45, 0],
    academy: [3, 0, 0],
    "open-total": [89, 93, 1],
    rivalry: [27, 14, 0],
    "bowl-cold": [1, 0, 0],
    "bowl-title-loser": [1, 0, 0],
  },
  2016: {
    bounce: [35, 22, 0],
    travel: [6, 7, 0],
    early: [49, 37, 1],
    academy: [3, 0, 0],
    "open-total": [99, 87, 2],
    rivalry: [27, 15, 0],
    "snow-wind": [3, 0, 0],
    "bowl-cold": [2, 0, 0],
    "bowl-title-loser": [0, 1, 0],
  },
  2017: {
    bounce: [33, 30, 2],
    travel: [5, 9, 0],
    early: [50, 38, 2],
    academy: [2, 1, 0],
    "open-total": [89, 93, 0],
    rivalry: [25, 19, 1],
    "snow-wind": [1, 0, 0],
    "bowl-cold": [0, 1, 0],
    "bowl-title-loser": [2, 1, 0],
  },
  2018: {
    bounce: [35, 23, 1],
    travel: [7, 6, 2],
    early: [48, 46, 0],
    academy: [3, 0, 0],
    "open-total": [74, 59, 1],
    rivalry: [27, 17, 0],
    "snow-wind": [3, 0, 0],
    "bowl-cold": [1, 0, 0],
    "bowl-title-loser": [1, 0, 0],
  },
  2019: {
    bounce: [33, 24, 2],
    travel: [8, 7, 0],
    early: [48, 42, 1],
    academy: [2, 1, 0],
    "open-total": [82, 67, 0],
    rivalry: [26, 16, 1],
    "snow-wind": [1, 2, 0],
    "bowl-cold": [1, 0, 0],
  },
  2020: {
    bounce: [23, 19, 2],
    travel: [4, 2, 0],
    early: [13, 6, 0],
    academy: [2, 1, 0],
    rivalry: [20, 15, 0],
    "snow-wind": [1, 0, 0],
    "bowl-cold": [2, 0, 0],
    "bowl-title-loser": [2, 0, 0],
  },
  2021: {
    bounce: [29, 30, 0],
    travel: [8, 3, 1],
    early: [57, 36, 1],
    academy: [3, 0, 0],
    "open-total": [78, 63, 2],
    rivalry: [29, 25, 0],
    "bowl-cold": [0, 1, 0],
    "bowl-title-loser": [2, 0, 0],
  },
  2022: {
    bounce: [31, 30, 1],
    travel: [6, 4, 0],
    early: [54, 44, 2],
    academy: [2, 1, 0],
    "open-total": [84, 76, 1],
    rivalry: [29, 18, 4],
    "snow-wind": [1, 0, 0],
    "bowl-cold": [3, 0, 0],
    "bowl-title-loser": [1, 1, 0],
  },
  2023: {
    bounce: [37, 24, 1],
    travel: [6, 2, 0],
    early: [55, 44, 0],
    academy: [3, 0, 0],
    "open-total": [87, 74, 1],
    rivalry: [28, 24, 0],
    "bowl-cold": [6, 1, 0],
    "bowl-title-loser": [1, 1, 0],
  },
  2024: {
    bounce: [28, 24, 1],
    travel: [9, 1, 1],
    early: [56, 32, 0],
    academy: [1, 2, 0],
    "open-total": [93, 46, 1],
    rivalry: [28, 18, 2],
    heisman: [10, 2, 0],
    "bowl-cold": [4, 0, 0],
    "bowl-title-loser": [2, 0, 0],
  },
  2025: {
    bounce: [41, 16, 1],
    travel: [9, 2, 0],
    early: [55, 43, 0],
    academy: [2, 1, 0],
    "open-total": [73, 52, 0],
    rivalry: [26, 23, 1],
    "snow-wind": [4, 2, 0],
    heisman: [11, 1, 0],
    "bowl-cold": [3, 0, 0],
    "bowl-title-loser": [2, 0, 0],
  },
};

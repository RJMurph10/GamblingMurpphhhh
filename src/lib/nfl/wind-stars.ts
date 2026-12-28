/**
 * The strong version of the NFL wind under: 15+ mph from week 9 through the playoffs. Chosen on the regular seasons of 1999
 * to 2021 (219-150), then 34-17 on 2022 to 2026, up in every season. The playoffs took no part in that and went
 * 23-9-3 since 1999. In weeks 1 to 8 the same wind is a loser (124-122). research/roi/nfl_three_stars.md, nfl_playoffs.md
 */
export const STRONG_WIND_MPH = 15;
export const STRONG_WIND_WEEK = 9;
const DAY = 86_400_000;

/** The Tuesday that starts week 1: two days before the Thursday after Labor Day. */
function weekOneTuesday(season: number): number {
  const sept1 = new Date(Date.UTC(season, 8, 1));
  const laborDay = 1 + ((8 - sept1.getUTCDay()) % 7);
  return Date.UTC(season, 8, laborDay + 1);
}

/** The NFL week a kickoff falls in (19+ = playoffs). */
export function nflWeekOf(kickoff: string): number {
  // night games end after midnight UTC, so count from Tuesday 10:00 UTC
  const t = Date.parse(kickoff) - 10 * 3_600_000;
  const d = new Date(t);
  const season = d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return Math.floor((t - weekOneTuesday(season)) / (7 * DAY)) + 1;
}

export function isStrongWind(mph: number | null | undefined, kickoff: string | undefined): boolean {
  if (mph == null || !kickoff || Math.round(mph) < STRONG_WIND_MPH) return false;
  const week = nflWeekOf(kickoff);
  return week >= STRONG_WIND_WEEK;
}

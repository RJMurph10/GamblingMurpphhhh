/**
 * Playoff teams resting their starting QB in week 18, for the ★ "Resting team → over" rule
 * (claude/nfl-final-week-rest.md). Team abbreviations as on the site.
 *
 * From 2026 the week 18 check (scripts/nfl/final-week.mjs) finds them by itself; add one here only
 * if it misses a team. 2022–25 are the confirmed rests (the usual QB started the team's first playoff game),
 * so the replayed seasons grade the rule.
 */
export const NFL_RESTING: Record<number, { team: string; qb: string; for: string }[]> = {
  2022: [
    { team: "TB", qb: "Blaine Gabbert", for: "Tom Brady" },
    { team: "NYG", qb: "Davis Webb", for: "Daniel Jones" },
  ],
  2023: [{ team: "KC", qb: "Blaine Gabbert", for: "Patrick Mahomes" }],
  2024: [
    { team: "BUF", qb: "Mitchell Trubisky", for: "Josh Allen" },
    { team: "PHI", qb: "Tanner McKee", for: "Jalen Hurts" },
    { team: "HOU", qb: "Davis Mills", for: "C.J. Stroud" },
    { team: "KC", qb: "Carson Wentz", for: "Patrick Mahomes" },
    { team: "LAR", qb: "Jimmy Garoppolo", for: "Matthew Stafford" },
  ],
  2025: [
    { team: "GB", qb: "Clayton Tune", for: "Jordan Love" },
    { team: "BUF", qb: "Mitchell Trubisky", for: "Josh Allen" },
    { team: "LAC", qb: "Trey Lance", for: "Justin Herbert" },
    { team: "PHI", qb: "Tanner McKee", for: "Jalen Hurts" },
  ],
  // Found automatically; anything here is added to that.
  2026: [],
};

/** Season (start year) of an NFL game: Jan/Feb games belong to the year before. */
export function nflSeasonOfGame(iso: string): number {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  return month <= 2 ? year - 1 : year;
}

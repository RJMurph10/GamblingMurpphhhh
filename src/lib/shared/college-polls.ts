/**
 * Browser-safe AP poll helpers for the college basketball pages: which rank a team had when a game was
 * played. Polls come from the server (college-hoops-history.server.ts), oldest first.
 */

export interface ApPoll {
  /** ISO start of the poll's week (ESPN's week). */
  start: string;
  /** ESPN team id → rank. */
  ranks: Record<string, number>;
}

/** The poll in force on a date: the latest whose week started on or before it. */
export function pollAt(polls: ApPoll[] | undefined, iso: string): ApPoll | undefined {
  if (!polls?.length) return undefined;
  let found: ApPoll | undefined;
  for (const p of polls) {
    if (p.start <= iso) found = p;
    else break;
  }
  return found;
}

interface RankedSide {
  team: { id: string };
  rank?: number;
}
interface RankedGame {
  date: string;
  status: string;
  away: RankedSide;
  home: RankedSide;
}

/**
 * Ranks on every game: a finished game keeps the rank ESPN showed at game time (saved from its
 * scoreboard), else gets that week's poll; a game not yet final gets the live poll (so a new poll shows at once, and a team that drops
 * out loses its number). With no live poll loaded, ESPN's own rank on the game stays.
 */
export function withPollRanks<G extends RankedGame>(
  games: G[],
  polls: ApPoll[] | undefined,
  live: Record<string, number> | undefined,
): G[] {
  const haveLive = Boolean(live && Object.keys(live).length);
  if (!polls?.length && !haveLive) return games;
  return games.map((g) => {
    if (g.status === "final") {
      const p = pollAt(polls, g.date);
      if (!p) return g;
      return {
        ...g,
        away: { ...g.away, rank: g.away.rank ?? p.ranks[g.away.team.id] },
        home: { ...g.home, rank: g.home.rank ?? p.ranks[g.home.team.id] },
      };
    }
    if (!haveLive) return g;
    return {
      ...g,
      away: { ...g.away, rank: live![g.away.team.id] },
      home: { ...g.home, rank: live![g.home.team.id] },
    };
  });
}

/** "2026-27" → ESPN's season year (2027). */
export const espnSeasonOf = (label: string) => Number(label.slice(0, 4)) + 1;

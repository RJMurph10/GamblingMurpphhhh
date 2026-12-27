import { createServerFn } from "@tanstack/react-start";
import type { BackfillLeague, BackfillPick } from "./backfill";

type Games = Record<string, BackfillPick[]>;
const LEAGUES: BackfillLeague[] = ["nfl", "nba", "nhl", "wnba", "mlb"];
const TTL = 6 * 60 * 60_000;
const files = new Map<BackfillLeague, { at: number; games: Games }>();

/** One finished game's backfilled picks; the league's file stays on the server. */
export const getBackfill = createServerFn({ method: "GET" })
  .inputValidator((d: { league: BackfillLeague; id: string }) => {
    if (!LEAGUES.includes(d?.league) || !/^\d{1,15}$/.test(d?.id ?? ""))
      throw new Error("bad game");
    return d;
  })
  .handler(async ({ data }): Promise<BackfillPick[]> => {
    const hit = files.get(data.league);
    if (hit && Date.now() - hit.at < TTL) return hit.games[data.id] ?? [];
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/backfill/${data.league}.json`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (!res.ok) return hit?.games[data.id] ?? [];
      const { games } = (await res.json()) as { games: Games };
      files.set(data.league, { at: Date.now(), games });
      return games[data.id] ?? [];
    } catch {
      return hit?.games[data.id] ?? [];
    }
  });

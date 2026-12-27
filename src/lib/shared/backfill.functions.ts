import { createServerFn } from "@tanstack/react-start";
import type { BackfillLeague, BackfillPick } from "./backfill";

type Games = Record<string, BackfillPick[]>;
const LEAGUES: BackfillLeague[] = ["nfl", "nba", "nhl", "wnba", "mlb"];
const TTL = 6 * 60 * 60_000;
const files = new Map<BackfillLeague, { at: number; games: Games }>();

async function seasonOf(league: BackfillLeague): Promise<Games> {
  const hit = files.get(league);
  if (hit && Date.now() - hit.at < TTL) return hit.games;
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/backfill/${league}.json`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return hit?.games ?? {};
    const { games } = (await res.json()) as { games: Games };
    files.set(league, { at: Date.now(), games });
    return games;
  } catch {
    return hit?.games ?? {};
  }
}

/** One finished game's backfilled picks; the league's file stays on the server. */
export const getBackfill = createServerFn({ method: "GET" })
  .inputValidator((d: { league: BackfillLeague; id: string }) => {
    if (!LEAGUES.includes(d?.league) || !/^\d{1,15}$/.test(d?.id ?? ""))
      throw new Error("bad game");
    return d;
  })
  .handler(
    async ({ data }): Promise<BackfillPick[]> => (await seasonOf(data.league))[data.id] ?? [],
  );

/** Every backfilled pick, by game, for the model pages. */
export const getBackfillSeason = createServerFn({ method: "GET" })
  .inputValidator((d: { league: BackfillLeague }) => {
    if (!LEAGUES.includes(d?.league)) throw new Error("bad league");
    return d;
  })
  .handler(({ data }): Promise<Games> => seasonOf(data.league));

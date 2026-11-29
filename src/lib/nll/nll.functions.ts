import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cached } from "@/lib/shared/espn-core.server";
import { fetchNllGameMedia, fetchNllMatch, fetchNllNews, fetchNllSeasonLive } from "./nll.server";
import { nllSeasonLabel, type NllLinesFile } from "./nll";

/** An NLL season's games, scores and teams, from ESPN. */
export const getNllSeason = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2019).max(2100) }).parse(data))
  .handler(async ({ data }) => fetchNllSeasonLive(data.season));

/** The owner's saved sportsbook lines for a season (props-site nll/lines-<season>.json); null before any. */
export const getNllLines = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2019).max(2100) }).parse(data))
  .handler(async ({ data }) =>
    cached(
      `nll-lines-${data.season}`,
      async (): Promise<NllLinesFile | null> => {
        try {
          const res = await fetch(
            `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/nll/lines-${nllSeasonLabel(data.season)}.json`,
            { signal: AbortSignal.timeout(8_000) },
          );
          return res.ok ? ((await res.json()) as NllLinesFile) : null;
        } catch {
          return null;
        }
      },
      5 * 60_000,
    ),
  );

/** Latest NLL stories from ESPN. */
export const getNllNews = createServerFn({ method: "GET" }).handler(async () => fetchNllNews());

/** A game's highlight videos and stories from ESPN. */
export const getNllGameMedia = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string().regex(/^\d+$/) }).parse(data))
  .handler(async ({ data }) => fetchNllGameMedia(data.gameId));

/** A game's full record from the NLL's own stats feed (box score, scoring, penalties); null if none. */
export const getNllMatch = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ season: z.number().int().min(2017).max(2100), gameId: z.string().regex(/^\d+$/) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchNllMatch(data.season, data.gameId));

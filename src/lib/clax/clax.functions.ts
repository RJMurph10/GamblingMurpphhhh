import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CLAX_FIRST_SEASON, claxSeasonOf, type ClaxSeason } from "./clax";
import { fetchClaxGame, fetchClaxSeason } from "./clax.server";

/** A season's games (the NCAA's) with the owner's saved lines. */
export const getClaxSeason = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({
        season: z
          .number()
          .int()
          .min(CLAX_FIRST_SEASON)
          .max(claxSeasonOf() + 1),
      })
      .parse(data),
  )
  .handler(async ({ data }) =>
    fetchClaxSeason(data.season).catch((): ClaxSeason => ({
      season: data.season,
      games: [],
      teams: [],
      linesUpdated: null,
    })),
  );

/** One game (from the saved seasons) with the saved line. */
export const getClaxGame = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string().regex(/^[\w-]+$/) }).parse(data))
  .handler(async ({ data }) => fetchClaxGame(data.gameId).catch(() => null));

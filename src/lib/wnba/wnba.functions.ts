import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchWnbaGameDetail,
  fetchWnbaPlayer,
  fetchWnbaPlayerAverages,
  fetchWnbaRoster,
  fetchWnbaDays,
  fetchWnbaSchedule,
} from "./wnba.server";

/** The season's finished games (with closing lines) plus yesterday through next week from ESPN. */
export const getWnbaSchedule = createServerFn({ method: "GET" }).handler(async () =>
  scheduleFirst("wnba", fetchWnbaSchedule, {
    // only the live games' days from ESPN; the rest from the saved copy
    live: (busy) => fetchWnbaDays(etDays(busy)),
  }),
);

/** Box score and play-by-play for a game. */
export const getWnbaGameDetail = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) =>
    gameFirst("wnba", data.gameId, () => fetchWnbaGameDetail(data.gameId)),
  );

/** Every player's per-game averages for one regular season (team pages' Players view). */
export const getWnbaPlayerAverages = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2010).max(2100) }).parse(data))
  .handler(async ({ data }) => fetchWnbaPlayerAverages(data.season));

/** A team's roster. */
export const getWnbaRoster = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string() }).parse(data))
  .handler(async ({ data }) => fetchWnbaRoster(data.teamId));

/** One player's bio and a season's game log. */
export const getWnbaPlayer = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({
        id: z.string().regex(/^\d+$/),
        season: z.number().int().min(1997).max(2100).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => fetchWnbaPlayer(data.id, data.season));

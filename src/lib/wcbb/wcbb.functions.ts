import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchWcbbGameDetail,
  fetchWcbbRankings,
  fetchWcbbRoster,
  fetchWcbbDays,
  fetchWcbbSchedule,
} from "./wcbb.server";

/** The season's finished games (with closing lines) plus yesterday through next week from ESPN. */
export const getWcbbSchedule = createServerFn({ method: "GET" }).handler(async () =>
  scheduleFirst("wcbb", fetchWcbbSchedule, {
    // only the live games' days from ESPN; the rest from the saved copy
    live: (busy) => fetchWcbbDays(etDays(busy)),
  }),
);

/** AP Top 25 (team id → rank). */
export const getWcbbRankings = createServerFn({ method: "GET" }).handler(async () =>
  fetchWcbbRankings().catch(() => ({}) as Record<string, number>),
);

/** Box score and play-by-play for a game. */
export const getWcbbGameDetail = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) =>
    gameFirst("wcbb", data.gameId, () => fetchWcbbGameDetail(data.gameId)),
  );

/** A team's roster. */
export const getWcbbRoster = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string() }).parse(data))
  .handler(async ({ data }) => fetchWcbbRoster(data.teamId));

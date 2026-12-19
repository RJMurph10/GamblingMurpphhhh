import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchApPolls,
  fetchFinalPoll,
  fetchPastTeamSeason,
} from "@/lib/shared/college-hoops-history.server";
import { espnSeasonOf, type ApPoll } from "@/lib/shared/college-polls";
import {
  fetchCbbGameDetail,
  fetchCbbRankings,
  fetchCbbTeamSchedule,
  fetchCbbRoster,
  fetchCbbDays,
  fetchCbbSchedule,
} from "./cbb.server";

/** The season's finished games (with closing lines) plus yesterday through next week from ESPN. */
export const getCbbSchedule = createServerFn({ method: "GET" }).handler(async () =>
  scheduleFirst("cbb", fetchCbbSchedule, {
    // only the live games' days from ESPN; the rest from the saved copy
    live: (busy) => fetchCbbDays(etDays(busy)),
  }),
);

/** AP Top 25 (team id → rank). */
export const getCbbRankings = createServerFn({ method: "GET" }).handler(async () =>
  fetchCbbRankings().catch(() => ({}) as Record<string, number>),
);

/** Box score and play-by-play for a game. */
export const getCbbGameDetail = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) =>
    gameFirst("cbb", data.gameId, () => fetchCbbGameDetail(data.gameId)),
  );

/** A team's roster. */
export const getCbbRoster = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string() }).parse(data))
  .handler(async ({ data }) => fetchCbbRoster(data.teamId));

const CBB_CORE =
  "https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball";

/** Every AP poll of a season ("2026-27"), oldest first, for the ranks on finished games. */
export const getCbbPolls = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z.object({ label: z.string().regex(/^\d{4}-\d{2}$/), past: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) =>
    fetchApPolls(CBB_CORE, espnSeasonOf(data.label), data.past).catch(() => [] as ApPoll[]),
  );

/** One team's games in a past season (closing lines), from the cbb-history branch. */
export const getCbbPastTeamSeason = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ label: z.string().regex(/^\d{4}-\d{2}$/), teamId: z.string().regex(/^\d+$/) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchPastTeamSeason("cbb-history", data.label, data.teamId));

/** A team's whole season from ESPN (games to come too, not just the next week's). */
export const getCbbTeamSchedule = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string().regex(/^\d+$/) }).parse(data))
  .handler(async ({ data }) => fetchCbbTeamSchedule(data.teamId).catch(() => []));

/** A team's rank in a past season's final AP poll (after the national championship); null if unranked. */
export const getCbbFinalRank = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ label: z.string().regex(/^\d{4}-\d{2}$/), teamId: z.string().regex(/^\d+$/) })
      .parse(data),
  )
  .handler(
    async ({ data }) => (await fetchFinalPoll("cbb-history", data.label))[data.teamId] ?? null,
  );

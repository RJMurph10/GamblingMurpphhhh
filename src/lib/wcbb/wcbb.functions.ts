import { etDays, gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  fetchApPolls,
  fetchFinalPoll,
  fetchPastTeamSeason,
} from "@/lib/shared/college-hoops-history.server";
import type { WcbbOutFile } from "./wcbb-out";
import { espnSeasonOf, type ApPoll } from "@/lib/shared/college-polls";
import {
  fetchWcbbGameDetail,
  fetchWcbbRankings,
  fetchWcbbTeamSchedule,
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

/** Regulars each team is missing, for the ★ short-handed pick; null until the job has run. */
export const getWcbbOut = createServerFn({ method: "GET" }).handler(
  async (): Promise<WcbbOutFile | null> => {
    try {
      const res = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/wcbb/out.json",
      );
      return res.ok ? ((await res.json()) as WcbbOutFile) : null;
    } catch {
      return null;
    }
  },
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

const WCBB_CORE =
  "https://sports.core.api.espn.com/v2/sports/basketball/leagues/womens-college-basketball";

/** Every AP poll of a season ("2026-27"), oldest first, for the ranks on finished games. */
export const getWcbbPolls = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z.object({ label: z.string().regex(/^\d{4}-\d{2}$/), past: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) =>
    fetchApPolls(WCBB_CORE, espnSeasonOf(data.label), data.past).catch(() => [] as ApPoll[]),
  );

/** One team's games in a past season (closing lines), from the wcbb-history branch. */
export const getWcbbPastTeamSeason = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ label: z.string().regex(/^\d{4}-\d{2}$/), teamId: z.string().regex(/^\d+$/) })
      .parse(data),
  )
  .handler(async ({ data }) => fetchPastTeamSeason("wcbb-history", data.label, data.teamId));

/** A team's whole season from ESPN (games to come too, not just the next week's). */
export const getWcbbTeamSchedule = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string().regex(/^\d+$/) }).parse(data))
  .handler(async ({ data }) => fetchWcbbTeamSchedule(data.teamId).catch(() => []));

/** A team's rank in a past season's final AP poll (after the national championship); null if unranked. */
export const getWcbbFinalRank = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ label: z.string().regex(/^\d{4}-\d{2}$/), teamId: z.string().regex(/^\d+$/) })
      .parse(data),
  )
  .handler(
    async ({ data }) => (await fetchFinalPoll("wcbb-history", data.label))[data.teamId] ?? null,
  );

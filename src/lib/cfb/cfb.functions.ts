import type { ModelUndersFile, PlayerOutlook, PropUndersFile } from "./prop-unders";
import { withModel, type ProjectionsFile } from "./projection";
import { gameFirst, scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { fetchCfbConferenceLeaguePlayers } from "../shared/league-players.server";
import { z } from "zod";
import { fetchApPolls } from "@/lib/shared/college-hoops-history.server";
import type { ApPoll } from "@/lib/shared/college-polls";
import {
  fetchCfbGameProjections,
  fetchCfbPriorSeasonResults,
  fetchCfbConferences,
  fetchCfbRankings,
  fetchCfbSchedule,
  fetchCfbWeek,
  fetchCollegePlayerGameLog,
  fetchConferenceTeamOverviewStats,
} from "./cfb.server";
import { fetchCfbWeeks } from "./cfb-espn.server";

/** One week of FBS games (the week in progress when no week is given). */
export const getCfbWeek = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z.object({ week: z.number().int().min(1).max(20).optional() }).parse(data ?? {}),
  )
  .handler(async ({ data }) =>
    scheduleFirst("cfb", () => fetchCfbWeek(data.week), {
      name: `week-${data.week ?? "current"}`,
      // one week's slate: its live games from that week's scoreboard
      live: async () => (await fetchCfbWeek(data.week)).games,
    }),
  );

/** FBS conferences and teams with records. */
export const getCfbConferences = createServerFn({ method: "GET" }).handler(async () =>
  fetchCfbConferences(),
);

/** AP Top 25 (and CFP rankings when released). */
export const getCfbRankings = createServerFn({ method: "GET" }).handler(async () =>
  fetchCfbRankings(),
);

/** The whole FBS regular season as site games (college teams attached to each game). */
export const getCfbSchedule = createServerFn({ method: "GET" }).handler(async () =>
  scheduleFirst("cfb", fetchCfbSchedule, {
    live: (busy) => fetchCfbWeeks(busy.map((g) => g.week ?? 0)),
  }),
);

/** Last season's FBS results, so the college model starts the year from last year's teams. */
export const getCfbPriorSeasonResults = createServerFn({ method: "GET" }).handler(async () =>
  fetchCfbPriorSeasonResults(),
);

/** A college player's game-by-game stats this season. */
export const getCfbPlayerGameLog = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ playerId: z.string(), teamId: z.string() }).parse(data))
  .handler(async ({ data }) => fetchCollegePlayerGameLog(data.playerId, data.teamId));

/** Season metrics for every team in a college team's conference (for conference ranks). */
export const getConferenceTeamOverviewStats = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ teamId: z.string() }).parse(data))
  .handler(async ({ data }) => fetchConferenceTeamOverviewStats(data.teamId));

/** Player projections for a college game (both teams' box scores so far this season). */
export const getCfbGameProjections = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ gameId: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const [own, model] = await Promise.all([
      fetchCfbGameProjections(data.gameId),
      cfbFile<ProjectionsFile>("projections"),
    ]);
    return withModel(own, model, data.gameId);
  });

/** College players index for one conference (the Players page merges every conference). */
export const getCfbConferenceLeaguePlayers = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ conference: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => fetchCfbConferenceLeaguePlayers(data.conference));

const CFB_CORE = "https://sports.core.api.espn.com/v2/sports/football/leagues/college-football";

/**
 * Every weekly poll of a past season, oldest first: the CFP rankings once they're out, else the AP Top 25
 * (the ranks ESPN shows on games), for the rank each team had the week it played.
 */
export const getCfbPolls = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2000).max(2100) }).parse(data))
  .handler(async ({ data }) =>
    fetchApPolls(CFB_CORE, data.season, true, [/playoff|cfp/i, /\bap\b/i]).catch(
      () => [] as ApPoll[],
    ),
  );

const CFB_PLACES = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/cfb-history";
const placesCache = new Map<
  number,
  { at: number; value: Record<string, [string, string, string]> }
>();

/**
 * Where each game of a past season was played ({ gameId: [location, venue, note] }, saved by
 * .github/workflows/cfb-places.yml); empty until that's run.
 */
export const getCfbPastPlaces = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2000).max(2100) }).parse(data))
  .handler(async ({ data }) => {
    const hit = placesCache.get(data.season);
    if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.value;
    try {
      const res = await fetch(`${CFB_PLACES}/${data.season}-places.json`, {
        signal: AbortSignal.timeout(15_000),
      });
      const value = res.ok ? ((await res.json()) as Record<string, [string, string, string]>) : {};
      placesCache.set(data.season, { at: Date.now(), value });
      return value;
    } catch {
      return {} as Record<string, [string, string, string]>;
    }
  });

/** January bowls belong to the season that started the year before. */
const cfbSeason = (now = new Date()) => now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0);
/** A file the college football jobs save on props-site, or null before its first run. */
async function cfbFile<T>(name: string): Promise<T | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/cfb/${name}.json`,
    );
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** This season's tracked prop unders (scripts/cfb/prop-unders.mjs, refreshed hourly); null before the first run. */
export const getCfbPropUnders = createServerFn({ method: "GET" }).handler(() =>
  cfbFile<PropUndersFile>(`prop-unders-${cfbSeason()}`),
);

/** The projection model's own unders and their live record (no star yet). */
export const getCfbModelUnders = createServerFn({ method: "GET" }).handler(async () => {
  const f = await cfbFile<ModelUndersFile>(`projection-unders-${cfbSeason()}`);
  return f ? { ...f, board: {} } : null;
});

/** One player's projected stats for his next game, next to the lines on them. */
export const getCfbPlayerOutlook = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ playerId: z.string() }).parse(data))
  .handler(async ({ data }): Promise<PlayerOutlook | null> => {
    const f = await cfbFile<ModelUndersFile>(`projection-unders-${cfbSeason()}`);
    return f?.board[data.playerId] ?? null;
  });

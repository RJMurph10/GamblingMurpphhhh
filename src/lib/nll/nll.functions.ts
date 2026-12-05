import { scheduleFirst } from "@/lib/shared/snapshots.server";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cached } from "@/lib/shared/espn-core.server";
import {
  fetchNllFeedStandings,
  fetchNllGameMedia,
  fetchNllMatch,
  fetchNllNews,
  fetchNllSeasonLive,
} from "./nll.server";
import { nllSeasonLabel, type NllLinesFile } from "./nll";
import {
  decodeNllLog,
  NLL_PLAYER_SEASONS,
  type NllLogGame,
  type NllPlayerRow,
  type NllPlayersFile,
} from "./nll-players";

/** An NLL season's games, scores and teams, from ESPN. */
export const getNllSeason = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2019).max(2100) }).parse(data))
  .handler(async ({ data }) =>
    scheduleFirst("nll", () => fetchNllSeasonLive(data.season), { name: `season-${data.season}` }),
  );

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

/** A season's NLL player file from the nll-history branch (30-minute cache); null when there's none. */
function nllPlayersFile(season: number): Promise<NllPlayersFile | null> {
  return cached(
    `nll-players-${season}`,
    async () => {
      try {
        const res = await fetch(
          `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/nll-history/site/players-${nllSeasonLabel(season)}.json`,
          { signal: AbortSignal.timeout(10_000) },
        );
        return res.ok ? ((await res.json()) as NllPlayersFile) : null;
      } catch {
        return null;
      }
    },
    30 * 60_000,
  );
}

/** Every NLL player's regular-season totals, bio and photo for a season (no game logs). */
export const getNllPlayers = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2022).max(2100) }).parse(data))
  .handler(async ({ data }) => {
    const f = await nllPlayersFile(data.season);
    return f ? { season: data.season, updated: f.updated, players: f.players } : null;
  });

export interface NllPlayerSeason {
  season: number;
  row: NllPlayerRow;
  games: NllLogGame[];
}

/** One NLL player across every season on file: totals, bio and game logs, oldest season first. */
export const getNllPlayer = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ id: z.number().int().positive() }).parse(data))
  .handler(async ({ data }): Promise<NllPlayerSeason[]> => {
    const files = await Promise.all(NLL_PLAYER_SEASONS.map((s) => nllPlayersFile(s)));
    const out: NllPlayerSeason[] = [];
    files.forEach((f, i) => {
      const row = f?.players.find((p) => p.id === data.id);
      if (!f || !row) return;
      out.push({
        season: NLL_PLAYER_SEASONS[i],
        row,
        games: decodeNllLog(f.cols, f.logs[String(data.id)] ?? []),
      });
    });
    return out;
  });

/** Clinch marks from the league's own standings. */
export const getNllStandingsFeed = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ season: z.number().int().min(2017).max(2100) }).parse(data))
  .handler(async ({ data }) => fetchNllFeedStandings(data.season));

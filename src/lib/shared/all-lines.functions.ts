import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cached, clearCached } from "@/lib/shared/espn-core.server";
import {
  espnBooks,
  type EspnOddsItem,
  type LineGame,
  type LineIndexRow,
} from "@/lib/nfl/more-markets";
import {
  ESPN_PATH,
  LINE_LEAGUES,
  findLineRows,
  mergeLineGames,
  flipGame,
  type LineLeague,
} from "@/lib/shared/all-lines";

const RAW = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site";

async function json<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * cached(), but a missing file isn't kept: it's asked for again after a minute (a file published moments
 * after a visit would otherwise stay "missing" for the whole cache time).
 */
const missedAt = new Map<string, number>();
async function cachedFile<T>(key: string, url: string, ttl: number): Promise<T | null> {
  const miss = missedAt.get(key);
  if (miss && Date.now() - miss < 60_000) return null;
  const v = await cached(key, () => json<T>(url), ttl);
  if (v == null) {
    missedAt.set(key, Date.now());
    clearCached(key);
  } else missedAt.delete(key);
  return v;
}

/**
 * A game's opening and closing full-game lines from ESPN's odds feed (every book ESPN lists: in 2026 that's
 * DraftKings), for games with no per-game save. Before the start "closing" is ESPN's current line.
 */
async function espnLineGame(
  league: LineLeague,
  eventId: string,
  home: string,
  away: string,
  when: string,
): Promise<LineGame | null> {
  const j = await json<{ items?: EspnOddsItem[] }>(
    `https://sports.core.api.espn.com/v2/sports/${ESPN_PATH[league]}/events/${eventId}/competitions/${eventId}/odds?limit=50`,
  );
  const items = j?.items ?? [];
  const close = espnBooks(items, "close");
  if (!close.length) return null;
  return {
    home,
    away,
    commence: when,
    at: "",
    full: null,
    books: close,
    mk: [],
    open: { at: "", books: espnBooks(items, "open"), mk: [] },
    source: "espn",
  };
}

/**
 * One game's lines for the Markets tab's "All lines": the per-game save (every book's lines from the last
 * pull before the start, and the first pull's as the opener), matched by team names and start time; for a
 * game with no save, ESPN's own lines (where they opened, and the current or closing line).
 */
export const getLineGame = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({
        league: z.enum(LINE_LEAGUES).default("nfl"),
        home: z.string(),
        away: z.string(),
        when: z.string(),
        eventId: z.string().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const lg = data.league;
    const index = await cachedFile<LineIndexRow[]>(
      `${lg}-lines-index`,
      `${RAW}/markets/${lg}/index.json`,
      5 * 60_000,
    );
    const t = Date.parse(data.when);
    // (a college game may be saved twice, under each source's team names: merged)
    const hits = findLineRows(index ?? [], data.home, data.away, data.when).slice(0, 3);
    const games = (
      await Promise.all(
        hits.map(async (hit) => {
          // a game that has started keeps its lines; an upcoming one refreshes with each pull
          const ttl = Date.parse(hit.row.commence) < Date.now() ? 60 * 60_000 : 10 * 60_000;
          const saved = await cachedFile<LineGame>(
            `${lg}-lines-${hit.row.f}`,
            `${RAW}/markets/${lg}/games/${hit.row.f}`,
            ttl,
          );
          return saved ? (hit.flipped ? flipGame(saved) : saved) : null;
        }),
      )
    ).filter((g): g is LineGame => !!g);
    if (games.length) return games.slice(1).reduce(mergeLineGames, games[0]);
    const id = data.eventId?.replace(/^(espn|cfb)-/, "");
    if (!id || !/^\d+$/.test(id)) return null;
    const started = t < Date.now();
    // an upcoming game's line moves: look again every 10 minutes
    return cached(
      `${lg}-lines-espn-${id}-${started ? "close" : "now"}`,
      () => espnLineGame(lg, id, data.home, data.away, data.when),
      started ? 6 * 60 * 60_000 : 10 * 60_000,
    );
  });

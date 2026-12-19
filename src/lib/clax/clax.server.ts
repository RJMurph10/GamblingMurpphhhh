/**
 * Server-only men's college lacrosse data: a season's games from ESPN's college lacrosse scoreboard, read
 * a month at a time (February–June; January too, for early openers), with the owner's saved lines
 * (props-site clax/lines-<year>.json) on games ESPN shows no line for. This season is re-read every two
 * minutes while games are on, past seasons are kept a day. Missing data stays missing.
 */
import { parseEvent } from "@/lib/cbb/cbb-parse";
import {
  claxSeasonOf,
  teamsOf,
  withSavedLines,
  type ClaxGame,
  type ClaxLinesFile,
  type ClaxSeason,
} from "./clax";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/lacrosse/mens-college-lacrosse";
const LINES = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/clax";

const cache = new Map<string, { at: number; value: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const p = load()
    .then((value) => {
      cache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { "User-Agent": "GamblingNFL/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** One month of the season (cached: a past month a day, the current one two minutes). */
function monthGames(year: number, month: number): Promise<ClaxGame[]> {
  const now = new Date();
  const current = now.getUTCFullYear() === year && now.getUTCMonth() + 1 === month;
  const future = Date.UTC(year, month - 1, 1) > now.getTime() + 40 * 86_400_000;
  const ttl = current ? 2 * 60_000 : future ? 6 * 3_600_000 : 24 * 3_600_000;
  return cached(`clax-${year}-${month}`, ttl, async () => {
    const range = `${year}${pad(month)}01-${year}${pad(month)}${pad(lastDay(year, month))}`;
    const json = await fetchJson(`${SITE}/scoreboard?dates=${range}&limit=1000`);
    return (json?.events ?? []).map(parseEvent).filter(Boolean) as ClaxGame[];
  });
}

function savedLines(year: number): Promise<ClaxLinesFile | null> {
  return cached(`clax-lines-${year}`, 10 * 60_000, async () => {
    try {
      const res = await fetch(`${LINES}/lines-${year}.json`, {
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? ((await res.json()) as ClaxLinesFile) : null;
    } catch {
      return null;
    }
  });
}

export async function fetchClaxSeason(year = claxSeasonOf()): Promise<ClaxSeason> {
  const [lines, ...months] = await Promise.all([
    savedLines(year),
    ...[1, 2, 3, 4, 5, 6].map((m) => monthGames(year, m).catch(() => [] as ClaxGame[])),
  ]);
  const byId = new Map<string, ClaxGame>();
  for (const g of months.flat()) byId.set(g.id, g);
  const games = withSavedLines(
    [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)),
    lines,
  );
  return { season: year, games, teams: teamsOf(games), linesUpdated: lines?.updated ?? null };
}

/** One game's summary from ESPN (box score by quarter, venue), cached a minute while live. */
export function fetchClaxSummary(gameId: string): Promise<any> {
  return cached(`clax-summary-${gameId}`, 60_000, () =>
    fetchJson(`${SITE}/summary?event=${gameId}`),
  );
}

/** One game from ESPN's summary (header, venue, the books' line), with the owner's saved line if any. */
export async function fetchClaxGame(gameId: string): Promise<ClaxGame | null> {
  const s = await fetchClaxSummary(gameId);
  const comp = s?.header?.competitions?.[0];
  if (!comp) return null;
  const venue = s?.gameInfo?.venue;
  const event = {
    id: s?.header?.id ?? gameId,
    date: comp.date,
    season: s?.header?.season,
    competitions: [
      {
        ...comp,
        venue: comp.venue ?? venue,
        odds: comp.odds ?? s?.pickcenter,
      },
    ],
  };
  const game = parseEvent(event);
  if (!game) return null;
  const year = new Date(game.date).getUTCFullYear();
  return withSavedLines([game], await savedLines(year))[0];
}

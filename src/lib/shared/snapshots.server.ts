/**
 * Saved copies of every league's schedule and finished games, so the pages don't wait on ESPN.
 *
 * A GitHub job (scripts/snapshots/build.ts, .github/workflows/game-snapshots.yml) runs the site's own
 * ESPN loaders every 15 minutes and saves what they return to the `game-snapshots` branch:
 *   <league>/schedule.json        { savedAt, data }   the schedule / season page data
 *   <league>/games/<id>.json      { savedAt, data }   a finished game's page data (saved once it's final)
 *
 * The site reads those first:
 * - a finished game: the saved copy, with no ESPN call at all;
 * - a schedule: the saved copy when it's recent and no game in it is live or about to start; otherwise
 *   ESPN, with a time limit, and the saved copy if ESPN fails or is slow;
 * - anything not saved (live and upcoming game pages, a game finished minutes ago): ESPN, as before.
 * Every miss falls back to ESPN, so nothing breaks when the branch is empty or unreachable.
 */

export const SNAPSHOT_BASE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/game-snapshots";

export interface Snapshot<T> {
  savedAt: string;
  data: T;
}

/** Leagues with saved copies (folder names on the branch). */
export type SnapshotLeague =
  "nfl" | "cfb" | "nba" | "nhl" | "cbb" | "wcbb" | "mlb" | "wnba" | "nll";

const memory = new Map<string, { at: number; value: Snapshot<unknown> | null }>();
const MAX_KEYS = 3000;

/** How long a read is kept in this server's memory (a finished game's copy doesn't change). */
const SCHEDULE_TTL = 60_000;
const GAME_TTL = 6 * 3_600_000;
const MISS_TTL = 60_000;

async function fetchSnapshot<T>(path: string, timeoutMs: number): Promise<Snapshot<T> | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${SNAPSHOT_BASE}/${path}`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as Snapshot<T>;
    return json && typeof json.savedAt === "string" && "data" in json ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A saved copy (from memory, or the branch), or null when there isn't one. */
export async function readSnapshot<T>(
  path: string,
  ttl: number,
  timeoutMs = 2_500,
): Promise<Snapshot<T> | null> {
  const hit = memory.get(path);
  if (hit && Date.now() - hit.at < (hit.value ? ttl : MISS_TTL)) return hit.value as Snapshot<T>;
  const value = await fetchSnapshot<T>(path, timeoutMs);
  if (memory.size >= MAX_KEYS) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
  memory.set(path, { at: Date.now(), value });
  return value;
}

/** Forget what's in memory (tests). */
export function clearSnapshotMemory() {
  memory.clear();
}

interface GameLike {
  status?: string;
  date?: string;
  kickoffIso?: string;
}

/**
 * True when a game in the list is live, or should have started (in the last 6 hours) but isn't final,
 * or starts within 20 minutes: then the schedule needs ESPN's live scores.
 */
export function scheduleBusy(games: readonly GameLike[], now = Date.now()): boolean {
  for (const g of games) {
    if (g.status === "live") return true;
    if (g.status === "final") continue;
    const start = Date.parse(g.kickoffIso ?? g.date ?? "");
    if (Number.isFinite(start) && start - now < 20 * 60_000 && now - start < 6 * 3_600_000)
      return true;
  }
  return false;
}

/** Games in a schedule's data (an array of games, or an object with `games`). */
export function gamesOf(data: unknown): GameLike[] {
  if (Array.isArray(data)) return data as GameLike[];
  const games = (data as { games?: unknown } | null)?.games;
  return Array.isArray(games) ? (games as GameLike[]) : [];
}

/** A saved schedule younger than this, with nothing live or about to start, is used as it is. */
const SCHEDULE_FRESH = 45 * 60_000;
/** How long the page waits on ESPN before showing the saved copy instead. */
const ESPN_WAIT = 4_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/**
 * A schedule: the saved copy when it's recent and quiet; otherwise ESPN (the loader), falling back to
 * the saved copy when ESPN errors or takes longer than a few seconds.
 */
export async function scheduleFirst<T>(
  league: SnapshotLeague,
  load: () => Promise<T>,
  name = "schedule",
): Promise<T> {
  const snap = await readSnapshot<T>(`${league}/${name}.json`, SCHEDULE_TTL);
  if (!snap) return load();
  const age = Date.now() - Date.parse(snap.savedAt);
  if (age < SCHEDULE_FRESH && !scheduleBusy(gamesOf(snap.data))) return snap.data;
  try {
    return await withTimeout(load(), ESPN_WAIT);
  } catch (e) {
    console.error(`${league} ${name}: ESPN failed or slow, showing the saved copy`, e);
    return snap.data;
  }
}

/** A game page: the saved copy of a finished game; otherwise ESPN (the loader). */
export async function gameFirst<T>(
  league: SnapshotLeague,
  id: string,
  load: () => Promise<T>,
): Promise<T> {
  const safe = id.replace(/[^A-Za-z0-9_-]/g, "");
  const snap = safe ? await readSnapshot<T>(`${league}/games/${safe}.json`, GAME_TTL) : null;
  return snap ? snap.data : load();
}

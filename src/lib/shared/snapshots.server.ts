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
 * - a schedule: the saved copy, with only its live games (and games that should have started but aren't
 *   final in the copy) refreshed from ESPN's scoreboard for their day or week, then laid over the copy.
 *   Upcoming and finished games never wait on ESPN. If ESPN is slow or fails, the copy is shown as it is.
 *   A copy more than 6 hours old (the job stopped) is replaced by a full ESPN load.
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

export interface GameLike {
  id?: string;
  status?: string;
  date?: string;
  kickoffIso?: string;
  week?: number;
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

/**
 * The games that need ESPN now: live in the copy, or not final and starting within 20 minutes or in the
 * last 8 hours (a game the copy hasn't caught up with).
 */
export function busyGames<G extends GameLike>(games: readonly G[], now = Date.now()): G[] {
  return games.filter((g) => {
    if (g.status === "live") return true;
    if (g.status === "final" || g.status === "postponed" || g.status === "canceled") return false;
    const start = Date.parse(g.kickoffIso ?? g.date ?? "");
    return Number.isFinite(start) && start - now < 20 * 60_000 && now - start < 8 * 3_600_000;
  });
}

/** The Eastern-time calendar days of these games, as UTC-midnight dates (ESPN's dates=YYYYMMDD days). */
export function etDays(games: readonly GameLike[]): Date[] {
  const keys = new Set<string>();
  for (const g of games) {
    const start = Date.parse(g.kickoffIso ?? g.date ?? "");
    if (Number.isFinite(start))
      keys.add(new Date(start - 5 * 3_600_000).toISOString().slice(0, 10));
  }
  return [...keys].sort().map((k) => new Date(`${k}T00:00:00Z`));
}

/** Live play-by-play fields (football): taken from the fresh scoreboard only, never from the copy. */
const LIVE_PLAY_FIELDS = [
  "possession",
  "isRedZone",
  "downDistance",
  "ballSpot",
  "timeouts",
  "scoringAlert",
  "kicking",
  "playState",
] as const;

/**
 * The copy with these fresh games laid over it (matched by id); a field the fresh game lacks keeps the
 * copy's, except the live play state (LIVE_PLAY_FIELDS), which only the fresh game sets.
 */
const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The old object with every non-null field of the new one laid over it. */
function mergeDefined(old: Record<string, unknown>, fresh: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...old };
  for (const [k, v] of Object.entries(fresh)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

/** A copy's game with a fresh one laid over it (see overlayGames). */
function layer(old: GameLike, f: GameLike): GameLike {
  const out: Record<string, unknown> = { ...old };
  // The moment-to-moment play state is the scoreboard's alone: a down, kickoff or score the copy
  // caught hours ago must not stand in for what ESPN leaves out now.
  for (const k of LIVE_PLAY_FIELDS) delete out[k];
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === null) continue;
    // nested objects (odds, sides) merge field by field: a scoreboard that drops the spread and
    // total once a game starts must not wipe the copy's closing lines
    out[k] = isPlainObject(v) && isPlainObject(out[k]) ? mergeDefined(out[k], v) : v;
  }
  return out as GameLike;
}

function mapGames<T>(data: T, fn: (g: GameLike) => GameLike): T {
  if (Array.isArray(data)) return data.map(fn) as T;
  const games = (data as { games?: unknown } | null)?.games;
  if (Array.isArray(games)) return { ...(data as object), games: games.map(fn) } as T;
  return data;
}

export function overlayGames<T>(data: T, fresh: readonly GameLike[]): T {
  const byId = new Map(fresh.filter((g) => g.id).map((g) => [g.id as string, g]));
  if (!byId.size) return data;
  return mapGames(data, (old) => {
    const f = old.id ? byId.get(old.id) : undefined;
    return f ? layer(old, f) : old;
  });
}

/**
 * A full fresh schedule with anything ESPN no longer carries (the closing lines of finished games)
 * taken from an older copy. Games only in the copy are dropped; fresh values always win.
 */
export function fillFromCopy<T>(fresh: T, copy: unknown): T {
  const byId = new Map(
    gamesOf(copy)
      .filter((g) => g.id)
      .map((g) => [g.id as string, g]),
  );
  if (!byId.size) return fresh;
  return mapGames(fresh, (f) => {
    const old = f.id ? byId.get(f.id) : undefined;
    return old ? layer(old, f) : f;
  });
}

/** Games in a schedule's data (an array of games, or an object with `games`). */
export function gamesOf(data: unknown): GameLike[] {
  if (Array.isArray(data)) return data as GameLike[];
  const games = (data as { games?: unknown } | null)?.games;
  return Array.isArray(games) ? (games as GameLike[]) : [];
}

/** A saved schedule older than this (the job stopped) is replaced by a full ESPN load. */
const SCHEDULE_STALE = 6 * 3_600_000;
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

export interface ScheduleOptions {
  /** The saved copy's file name (default "schedule"): a college football week, an NLL season. */
  name?: string;
  /**
   * Fresh copies of just these games from ESPN (their day's or week's scoreboard), in the schedule's own
   * game shape. Without it, a schedule with live games is loaded whole from ESPN.
   */
  live?: (busy: GameLike[]) => Promise<GameLike[]>;
}

/**
 * A schedule: the saved copy, with its live games refreshed from ESPN and laid over it. Upcoming and
 * finished games come from the copy; ESPN is only asked about the games in progress.
 */
export async function scheduleFirst<T>(
  league: SnapshotLeague,
  load: () => Promise<T>,
  opts: ScheduleOptions = {},
): Promise<T> {
  const name = opts.name ?? "schedule";
  const snap = await readSnapshot<T>(`${league}/${name}.json`, SCHEDULE_TTL);
  if (!snap) return load();
  const fallback = (what: string) => (e: unknown) => {
    console.error(`${league} ${name}: ESPN ${what} failed or slow, showing the saved copy`, e);
    return snap.data;
  };
  // the job has stopped: the whole schedule from ESPN (the copy if ESPN fails too)
  if (Date.now() - Date.parse(snap.savedAt) > SCHEDULE_STALE)
    return withTimeout(load(), ESPN_WAIT)
      .then((fresh) => fillFromCopy(fresh, snap.data))
      .catch(fallback("schedule"));
  const busy = busyGames(gamesOf(snap.data));
  if (!busy.length) return snap.data;
  if (!opts.live)
    return withTimeout(load(), ESPN_WAIT)
      .then((fresh) => fillFromCopy(fresh, snap.data))
      .catch(fallback("schedule"));
  try {
    const fresh = await withTimeout(opts.live(busy), ESPN_WAIT);
    return overlayGames(snap.data, fresh);
  } catch (e) {
    return fallback("live games")(e);
  }
}

/** One game from the saved schedule (what the dashboard shows), or undefined. */
export async function savedScheduleGame<G extends GameLike>(
  league: SnapshotLeague,
  id: string,
): Promise<G | undefined> {
  const snap = await readSnapshot<unknown>(`${league}/schedule.json`, SCHEDULE_TTL);
  return gamesOf(snap?.data).find((g) => g.id === id) as G | undefined;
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

/**
 * Saves every league's schedule and every finished game, so the site doesn't wait on ESPN for them
 * (src/lib/shared/snapshots.server.ts reads these). Runs the site's own ESPN loaders, so the saved data
 * is exactly what the pages get from ESPN.
 *
 *   npx tsx --tsconfig tsconfig.json scripts/snapshots/build.ts <out dir> [league ...]
 *
 * <out dir> is a checkout of the `game-snapshots` branch:
 *   <league>/schedule.json, <league>/<name>.json   { savedAt, data }
 *   <league>/games/<id>.json                        { savedAt, data }   finished games only
 *
 * - Schedules: saved whenever they changed (every run on game days) and at least every 30 minutes.
 * - Finished games: saved once, then once more a day and a half after the start (late stat fixes).
 *   New saves are capped per league per run, so a whole season fills in over a few runs.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gamesOf, type SnapshotLeague } from "@/lib/shared/snapshots.server";
import { seedFinalLines } from "@/lib/shared/final-cache.server";
import { jsonSafe } from "./json-safe";

/**
 * Leagues whose schedule loader fills finished games' closing lines from a store (finalLinesStore): the
 * last saved copy's lines are put in that store first, so lines found once are kept, and each run only
 * looks up games still missing them. Per league: the store's name and a finished game's stored entry
 * (null: the copy has no full lines for it).
 */
type Seed = { id: string; date: string; odds: unknown };
type AnyGame = {
  id: string;
  status: string;
  date?: string;
  kickoffIso?: string;
  spread?: string;
  total?: number;
  odds?: { spread?: number | null; total?: number | null } | null;
};
const SEEDED_LINES: Record<string, { store: string; entry: (g: AnyGame) => Seed | null }> = {
  nba: {
    store: "nba",
    entry: (g) =>
      g.odds?.spread != null && g.odds?.total != null && g.date
        ? { id: g.id, date: g.date, odds: g.odds }
        : null,
  },
  nhl: {
    store: "nhl",
    entry: (g) =>
      g.odds?.spread != null && g.odds?.total != null && g.date
        ? { id: g.id, date: g.date, odds: g.odds }
        : null,
  },
  // college football (espn-core's backfillHistoricalOdds): { spread: "ALA -9.5", total, prices }
  cfb: {
    store: "cfb-odds",
    entry: (g) =>
      g.spread &&
      g.spread !== "—" &&
      g.total &&
      g.kickoffIso &&
      (g.odds as { homeMoneyline?: number } | null | undefined)?.homeMoneyline !== undefined
        ? {
            id: g.id,
            date: g.kickoffIso,
            odds: { spread: g.spread, total: g.total, ...(g.odds ? { prices: g.odds } : {}) },
          }
        : null,
  },
};

const OUT = process.argv[2];
if (!OUT) {
  console.error("usage: build.ts <out dir> [league ...]");
  process.exit(1);
}
const ONLY = new Set(process.argv.slice(3));
const MAX_NEW_GAMES = Number(process.env.SNAPSHOT_MAX_GAMES ?? 500);
const CONCURRENCY = 6;
const SETTLE_MS = 36 * 3_600_000;

interface SavedFile<T> {
  savedAt: string;
  data: T;
}

interface ScheduleJob {
  name: string;
  load: () => Promise<unknown>;
  /** Skip loading when a saved copy exists and every game in it is final (a finished week or season). */
  skipWhenDone?: boolean;
}

interface LeagueJob {
  league: SnapshotLeague;
  schedules: () => Promise<ScheduleJob[]>;
  /** Finished games in the saved schedules: id (the page's id) and start. */
  finals?: (schedules: Map<string, unknown>) => { id: string; start: string }[];
  loadGame?: (id: string) => Promise<unknown>;
  isFinal?: (detail: unknown) => boolean;
}

const statusFinal = (d: unknown) =>
  (d as { game?: { status?: string } } | null)?.game?.status === "final";

/** Finished games from a list of games with id / status / date (or kickoffIso). */
const finalsOf = (data: unknown) =>
  gamesOf(data)
    .filter((g) => g.status === "final")
    .map((g) => ({
      id: String((g as { id?: string }).id ?? ""),
      start: String(g.kickoffIso ?? g.date ?? ""),
    }))
    .filter((g) => g.id);

async function readSaved<T>(path: string): Promise<SavedFile<T> | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as SavedFile<T>;
  } catch {
    return null;
  }
}

async function save(path: string, data: unknown) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify({ savedAt: new Date().toISOString(), data }));
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

async function runLeague(job: LeagueJob) {
  const dir = join(OUT, job.league);
  const schedules = new Map<string, unknown>();
  let saved = 0;
  for (const s of await job.schedules()) {
    const path = join(dir, `${s.name}.json`);
    const old = await readSaved<unknown>(path);
    if (
      s.skipWhenDone &&
      old &&
      gamesOf(old.data).length &&
      gamesOf(old.data).every((g) => g.status === "final")
    ) {
      schedules.set(s.name, old.data);
      continue;
    }
    const seed = SEEDED_LINES[job.league];
    if (old && seed) {
      const known = (gamesOf(old.data) as unknown as AnyGame[])
        .filter((g) => g.status === "final")
        .map(seed.entry)
        .filter((x): x is Seed => !!x);
      if (known.length)
        console.log(
          `${job.league} ${s.name}: ${seedFinalLines(seed.store, known)} saved closing lines kept`,
        );
    }
    let data: unknown;
    try {
      data = await s.load();
    } catch (e) {
      console.error(`${job.league} ${s.name}: load failed`, e);
      if (old) schedules.set(s.name, old.data);
      continue;
    }
    const bad = jsonSafe(data);
    if (bad) {
      console.error(`${job.league} ${s.name}: not saved (${bad})`);
      continue;
    }
    schedules.set(s.name, data);
    const changed = !old || JSON.stringify(old.data) !== JSON.stringify(data);
    const oldAge = old ? Date.now() - Date.parse(old.savedAt) : Infinity;
    // whenever it changed (the site shows this copy and only refreshes the live games from ESPN), and at
    // least every 30 minutes so the site knows the copy is current
    const due = changed || oldAge > 30 * 60_000;
    if (due) {
      await save(path, data);
      saved++;
    }
  }

  let games = 0;
  let failed = 0;
  if (job.finals && job.loadGame && job.isFinal) {
    const seen = new Set<string>();
    const todo: { id: string; start: string }[] = [];
    for (const g of job.finals(schedules)) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      const path = join(dir, "games", `${g.id.replace(/[^A-Za-z0-9_-]/g, "")}.json`);
      const old = await readSaved<unknown>(path);
      const start = Date.parse(g.start);
      // saved before the stats settled: once more after a day and a half
      const stale =
        old &&
        Number.isFinite(start) &&
        Date.parse(old.savedAt) < start + SETTLE_MS &&
        Date.now() > start + SETTLE_MS;
      if (!old || stale) todo.push(g);
    }
    // newest first, so recent games are ready before the backfill
    todo.sort((a, b) => b.start.localeCompare(a.start));
    await pool(todo.slice(0, MAX_NEW_GAMES), CONCURRENCY, async (g) => {
      try {
        const detail = await job.loadGame!(g.id);
        if (!job.isFinal!(detail)) return;
        const bad = jsonSafe(detail);
        if (bad) {
          failed++;
          if (failed <= 3) console.error(`${job.league} game ${g.id}: not saved (${bad})`);
          return;
        }
        await save(join(dir, "games", `${g.id.replace(/[^A-Za-z0-9_-]/g, "")}.json`), detail);
        games++;
      } catch (e) {
        failed++;
        if (failed <= 3) console.error(`${job.league} game ${g.id}: load failed`, e);
      }
    });
    console.log(
      `${job.league}: ${saved} schedule files saved, ${games} games saved (${todo.length} to do, ${failed} failed)`,
    );
  } else console.log(`${job.league}: ${saved} schedule files saved`);
}

const JOBS: LeagueJob[] = [
  {
    league: "nfl",
    schedules: async () => {
      const { fetchSchedule } = await import("@/lib/nfl/nfl-schedule.server");
      return [{ name: "schedule", load: fetchSchedule }];
    },
    // the game page asks for ESPN's id without the "espn-" prefix
    finals: (s) =>
      finalsOf(s.get("schedule")).map((g) => ({ ...g, id: g.id.replace(/^espn-/, "") })),
    loadGame: async (id) =>
      (await import("@/lib/shared/espn-game-detail.server")).fetchGameDetail(id),
    isFinal: (d) => (d as { status?: string } | null)?.status === "final",
  },
  {
    league: "cfb",
    schedules: async () => {
      const { fetchCfbSchedule, fetchCfbWeek } = await import("@/lib/cfb/cfb.server");
      const current = await fetchCfbWeek();
      const weeks = (current.weeks ?? []).map((w) => w.number);
      return [
        { name: "schedule", load: fetchCfbSchedule },
        { name: "week-current", load: async () => current },
        ...weeks.map((w) => ({
          name: `week-${w}`,
          load: () => fetchCfbWeek(w),
          skipWhenDone: w !== current.currentWeek,
        })),
      ];
    },
    finals: (s) => finalsOf(s.get("schedule")),
    loadGame: async (id) =>
      (await import("@/lib/shared/espn-game-detail.server")).fetchGameDetail(id),
    isFinal: (d) => (d as { status?: string } | null)?.status === "final",
  },
  ...(
    [
      ["nba", "@/lib/nba/nba.server", "fetchNbaSchedule", "fetchNbaGameDetail"],
      ["nhl", "@/lib/nhl/nhl.server", "fetchNhlSchedule", "fetchNhlGameDetail"],
      ["cbb", "@/lib/cbb/cbb.server", "fetchCbbSchedule", "fetchCbbGameDetail"],
      ["wcbb", "@/lib/wcbb/wcbb.server", "fetchWcbbSchedule", "fetchWcbbGameDetail"],
      ["mlb", "@/lib/mlb/mlb.server", "fetchMlbSchedule", "fetchMlbGameDetail"],
      ["wnba", "@/lib/wnba/wnba.server", "fetchWnbaSchedule", "fetchWnbaGameDetail"],
    ] as const
  ).map(([league, mod, sched, detail]): LeagueJob => ({
    league,
    schedules: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const m: any = await import(/* @vite-ignore */ mod);
      return [{ name: "schedule", load: () => m[sched]() }];
    },
    finals: (s) => finalsOf(s.get("schedule")),
    loadGame: async (id) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const m: any = await import(/* @vite-ignore */ mod);
      return m[detail](id);
    },
    isFinal: statusFinal,
  })),
  {
    league: "nll",
    schedules: async () => {
      const { fetchNllSeasonLive } = await import("@/lib/nll/nll.server");
      const { nllSeasonOf } = await import("@/lib/nll/nll");
      const now = nllSeasonOf();
      return [now, now - 1, now - 2, now - 3].map((season) => ({
        name: `season-${season}`,
        load: () => fetchNllSeasonLive(season),
        skipWhenDone: season !== now,
      }));
    },
  },
];

async function main() {
  const jobs = JOBS.filter((j) => !ONLY.size || ONLY.has(j.league));
  for (const job of jobs) {
    const t = Date.now();
    try {
      await runLeague(job);
    } catch (e) {
      console.error(`${job.league}: failed`, e);
    }
    console.log(`${job.league}: ${((Date.now() - t) / 1000).toFixed(0)}s`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);

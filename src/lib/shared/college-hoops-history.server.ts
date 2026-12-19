/**
 * Server-only pieces shared by men's and women's college basketball:
 *  - each week's AP Top 25 for a season, from ESPN's core API (so a finished game shows the rank the
 *    teams had that week, not today's);
 *  - one team's games from a past season, read from the cbb-history / wcbb-history branch
 *    (scripts/cbb/export-season.mjs: every finished game with its closing line).
 * Missing data stays missing: a week whose poll can't be read is left out, never guessed.
 */
import type { CbbGame, CbbTeamRef } from "@/lib/cbb/cbb";
import type { ApPoll } from "./college-polls";
import { collegeLogo } from "./college-logos";

const HISTORY = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl";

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

async function getJson(url: string): Promise<any> {
  const res = await fetch(url.replace(/^http:\/\//, "https://"), {
    headers: { "User-Agent": "GamblingNFL/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const teamIdFromRef = (ref: unknown) => /\/teams\/(\d+)/.exec(String(ref ?? ""))?.[1];

/**
 * One week's poll from a week object: the first of `prefer` the week has (AP by default; football puts
 * the CFP rankings first once they're out), null when it has none.
 */
async function apPollOfWeek(week: any, prefer: RegExp[]): Promise<ApPoll | null> {
  const start = String(week?.startDate ?? "");
  const listRef = week?.rankings?.$ref;
  if (!start || !listRef) return null;
  const list = await getJson(listRef);
  const polls = (
    await Promise.all(
      (list?.items ?? []).map((item: any) =>
        item?.$ref ? getJson(item.$ref).catch(() => null) : item,
      ),
    )
  ).filter(Boolean);
  const nameOf = (p: any) => `${p.type ?? ""} ${p.name ?? ""} ${p.shortName ?? ""}`;
  for (const re of prefer) {
    const poll = polls.find((p: any) => re.test(nameOf(p)));
    if (!poll) continue;
    const ranks: Record<string, number> = {};
    for (const r of poll.ranks ?? []) {
      const id = teamIdFromRef(r?.team?.$ref) ?? (r?.team?.id ? String(r.team.id) : undefined);
      const rank = Number(r?.current);
      if (id && Number.isFinite(rank) && rank > 0) ranks[id] = rank;
    }
    return Object.keys(ranks).length ? { start, ranks } : null;
  }
  return null;
}

/**
 * Every weekly poll of a season (ESPN season year: 2027 for 2026-27), oldest first: the preseason poll and
 * each regular-season week's. A game uses the latest poll whose week started on or before it.
 */
export function fetchApPolls(
  core: string,
  espnSeason: number,
  past: boolean,
  prefer: RegExp[] = [/\bap\b/i],
): Promise<ApPoll[]> {
  // a past season never changes; this season's newest poll also comes from the live rankings feed
  const ttl = past ? 30 * 24 * 3_600_000 : 3 * 3_600_000;
  return cached(`polls-${core}-${espnSeason}-${prefer.join("|")}`, ttl, async () => {
    const polls: ApPoll[] = [];
    // preseason and regular season only: the postseason "week" carries the final poll, taken after the
    // bowls / tournament, so bowl and tournament games keep the last regular-season poll (the CFP's final)
    for (const type of [1, 2]) {
      const list = await getJson(
        `${core}/seasons/${espnSeason}/types/${type}/weeks?limit=40`,
      ).catch(() => null);
      const weeks = await Promise.all(
        (list?.items ?? []).map((i: any) => (i?.$ref ? getJson(i.$ref).catch(() => null) : i)),
      );
      const found = await Promise.all(weeks.map((w) => apPollOfWeek(w, prefer).catch(() => null)));
      for (const p of found) if (p) polls.push(p);
    }
    polls.sort((a, b) => a.start.localeCompare(b.start));
    // one poll per week start
    return polls.filter((p, i) => i === 0 || p.start !== polls[i - 1].start);
  });
}

interface HistoryRow {
  id: string;
  date: string;
  type?: number;
  neutral?: boolean;
  conf?: boolean;
  note?: string;
  h: [string, number];
  a: [string, number];
  close?: (number | string | null)[] | null;
}

interface HistoryTeam {
  id: string;
  abbr: string;
  name: string;
  short: string;
  nickname: string;
  conf: string;
  color: string;
  logo: string;
}

async function gunzipJsonLines(res: Response): Promise<HistoryRow[]> {
  const stream = res.body!.pipeThrough(new DecompressionStream("gzip"));
  const text = await new Response(stream).text();
  return text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as HistoryRow);
}

/** A past season's games and teams from a history branch (cached: they never change). */
function loadHistorySeason(branch: string, label: string) {
  return cached(`history-${branch}-${label}`, 6 * 3_600_000, async () => {
    const [gamesRes, teams, ranks, places] = await Promise.all([
      fetch(`${HISTORY}/${branch}/${label}.jsonl.gz`, { signal: AbortSignal.timeout(30_000) }),
      getJson(`${HISTORY}/${branch}/${label}-teams.json`) as Promise<HistoryTeam[]>,
      // each game's ranks at the time (scripts/cbb/export-ranks.mjs); none saved yet → no ranks
      (
        getJson(`${HISTORY}/${branch}/${label}-ranks.json`) as Promise<
          Record<string, [number, number]>
        >
      ).catch(() => ({}) as Record<string, [number, number]>),
      // where each game was played (the same job); none saved yet → no places
      (
        getJson(`${HISTORY}/${branch}/${label}-places.json`) as Promise<
          Record<string, [string, string]>
        >
      ).catch(() => ({}) as Record<string, [string, string]>),
    ]);
    if (!gamesRes.ok) throw new Error(`${gamesRes.status} ${branch}/${label}`);
    return { rows: await gunzipJsonLines(gamesRes), teams, ranks, places };
  });
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A history row as a site game (final, with its closing line). */
export function historyGame(row: HistoryRow, teams: Map<string, CbbTeamRef>): CbbGame {
  const ref = (id: string): CbbTeamRef =>
    teams.get(id) ?? {
      id,
      abbr: "",
      name: `Team ${id}`,
      short: `Team ${id}`,
      nickname: "",
      color: "8899aa",
      logo: "",
      confId: "",
    };
  const c = row.close ?? null;
  return {
    id: row.id,
    date: row.date,
    status: "final",
    statusDetail: "Final",
    period: 2,
    clock: "",
    part: row.type === 3 ? "post" : "reg",
    neutral: Boolean(row.neutral),
    conference: Boolean(row.conf),
    note: row.note,
    away: { team: ref(row.a[0]), score: row.a[1], periods: [] },
    home: { team: ref(row.h[0]), score: row.h[1], periods: [] },
    odds: c
      ? {
          spread: n(c[0]),
          total: n(c[1]),
          mlHome: n(c[2]),
          mlAway: n(c[3]),
          spreadOddsHome: n(c[4]),
          spreadOddsAway: n(c[5]),
          overOdds: n(c[6]),
          underOdds: n(c[7]),
          provider: typeof c[8] === "string" ? c[8] : undefined,
        }
      : undefined,
  };
}

/** One team's games in a past season, oldest first. */
export async function fetchPastTeamSeason(
  branch: string,
  label: string,
  teamId: string,
): Promise<CbbGame[]> {
  const { rows, teams, ranks, places } = await loadHistorySeason(branch, label);
  const refs = new Map<string, CbbTeamRef>(
    teams.map((t) => [
      t.id,
      {
        id: t.id,
        abbr: t.abbr,
        name: t.name,
        short: t.short,
        nickname: t.nickname,
        color: t.color,
        // the site's version (dark-background logo for Iowa, Ohio State...), like the live games
        logo: collegeLogo(t.logo || `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png`),
        confId: t.conf,
      },
    ]),
  );
  return rows
    .filter((r) => r.h[0] === teamId || r.a[0] === teamId)
    .map((r) => {
      const g = historyGame(r, refs);
      const [hr, ar] = ranks[r.id] ?? [0, 0];
      const [location, venue] = places[r.id] ?? ["", ""];
      return {
        ...g,
        ...(location ? { location } : {}),
        ...(venue ? { venue } : {}),
        home: hr ? { ...g.home, rank: hr } : g.home,
        away: ar ? { ...g.away, rank: ar } : g.away,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** A past season's final AP poll ({ teamId: rank }, after the national championship); empty if not saved. */
export function fetchFinalPoll(branch: string, label: string): Promise<Record<string, number>> {
  return cached(`final-${branch}-${label}`, 6 * 3_600_000, () =>
    (getJson(`${HISTORY}/${branch}/${label}-final.json`) as Promise<Record<string, number>>).catch(
      () => ({}) as Record<string, number>,
    ),
  );
}

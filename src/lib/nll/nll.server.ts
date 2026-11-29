/**
 * NLL schedule and scores from ESPN's lacrosse scoreboard. ESPN refuses date ranges for the NLL, but a
 * month (`dates=202612`) returns that month's games, so a season is eight monthly requests (Nov–Jun).
 */
import { cached } from "@/lib/shared/espn-core.server";
import {
  nllSeasonLabel,
  type NllGame,
  type NllNews,
  type NllSeason,
  type NllTeam,
  type NllVideo,
} from "./nll";
import {
  compactNllMatch,
  nllFeedSeasonId,
  sameNllTeam,
  type NllFeedSquad,
  type NllFeedStanding,
  type NllMatch,
} from "./nll-match";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/lacrosse/nll";

const FEED_HEADERS = { "User-Agent": "Mozilla/5.0", Referer: "https://www.nll.com/" };

async function get<T>(url: string): Promise<T | null> {
  const feed = url.includes("aordev.com");
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: feed
          ? { ...FEED_HEADERS, Accept: "application/json" }
          : { "User-Agent": "GamblingNFL/1.0", Accept: "application/json" },
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) return (await res.json()) as T;
    } catch {
      // timed out or refused: try once more
    }
  }
  return null;
}

class EspnUnavailable extends Error {}

type EspnTeam = {
  id: string;
  abbreviation?: string;
  displayName?: string;
  shortDisplayName?: string;
  location?: string;
  color?: string;
  logos?: { href?: string }[];
  logo?: string;
};
type EspnEvent = {
  id: string;
  date: string;
  season?: { type?: number };
  status?: {
    period?: number;
    type?: { state?: string; completed?: boolean; shortDetail?: string };
  };
  competitions?: {
    venue?: { fullName?: string; address?: { city?: string; state?: string } };
    broadcasts?: { names?: string[] }[];
    competitors?: {
      homeAway?: string;
      score?: string;
      team?: EspnTeam;
      linescores?: { value?: number }[];
      records?: { summary?: string }[];
    }[];
  }[];
};

const toTeam = (t: EspnTeam): NllTeam => ({
  id: t.id,
  abbr: t.abbreviation ?? "",
  name: t.displayName ?? t.id,
  short: t.shortDisplayName ?? t.displayName ?? t.id,
  location: t.location,
  color: t.color ? `#${t.color}` : null,
  logo: t.logos?.[0]?.href ?? t.logo ?? null,
});

export function mapNllEvent(e: EspnEvent): NllGame | null {
  const c0 = e.competitions?.[0];
  const comp = c0?.competitors ?? [];
  const home = comp.find((c) => c.homeAway === "home");
  const away = comp.find((c) => c.homeAway === "away");
  if (!home?.team || !away?.team) return null;
  const state = e.status?.type?.state;
  const status = e.status?.type?.completed ? "final" : state === "in" ? "live" : "scheduled";
  const score = (s?: string) =>
    status === "scheduled" || s == null || s === "" ? null : Number(s);
  const side = (c: typeof home) => ({
    teamId: c.team!.id,
    score: score(c.score),
    quarters: (c.linescores ?? []).map((q) => q.value ?? 0),
    record: c.records?.[0]?.summary,
  });
  return {
    id: e.id,
    date: e.date,
    status,
    detail: e.status?.type?.shortDetail ?? "",
    phase: e.season?.type === 3 ? "playoffs" : "regular",
    home: side(home),
    away: side(away),
    ot: (e.status?.period ?? 4) > 4 || (home.linescores?.length ?? 0) > 4,
    venue: c0?.venue?.fullName,
    broadcast:
      [...new Set((c0?.broadcasts ?? []).flatMap((b) => b.names ?? []))].join(", ") || undefined,
    city:
      [c0?.venue?.address?.city, c0?.venue?.address?.state].filter(Boolean).join(", ") || undefined,
  };
}

export async function fetchNllSeason(season: number): Promise<NllSeason> {
  return cached(
    `nll-season-${season}`,
    async () => {
      const months = [11, 12, 1, 2, 3, 4, 5, 6].map((m) =>
        m >= 11 ? `${season}${m}` : `${season + 1}${String(m).padStart(2, "0")}`,
      );
      const [teamsRes, ...monthRes] = await Promise.all([
        get<{ sports?: { leagues?: { teams?: { team: EspnTeam }[] }[] }[] }>(`${BASE}/teams`),
        ...months.map((m) =>
          get<{ events?: EspnEvent[] }>(`${BASE}/scoreboard?dates=${m}&limit=300`),
        ),
      ]);
      if (!teamsRes || monthRes.every((r) => r === null))
        throw new EspnUnavailable("ESPN didn't answer");
      const teams = (teamsRes.sports?.[0]?.leagues?.[0]?.teams ?? []).map((x) => toTeam(x.team));
      const seen = new Map<string, NllGame>();
      for (const r of monthRes)
        for (const e of r?.events ?? []) {
          const g = mapNllEvent(e);
          if (g) seen.set(g.id, g);
        }
      const games = [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
      // ESPN's team list keeps clubs that no longer play (the Philadelphia Wings): only teams on this
      // season's schedule count. Teams ESPN lists only inside games (none so far) are added from there.
      const onSchedule = new Set(games.flatMap((g) => [g.home.teamId, g.away.teamId]));
      const clubs = games.length ? teams.filter((t) => onSchedule.has(t.id)) : teams;
      return { season, label: nllSeasonLabel(season), teams: clubs, games };
    },
    5 * 60_000,
  );
}

type EspnArticle = {
  headline?: string;
  description?: string;
  published?: string;
  links?: { web?: { href?: string } };
  images?: { url?: string }[];
};
type EspnVideo = {
  headline?: string;
  duration?: number;
  thumbnail?: string;
  links?: { web?: { href?: string }; source?: { href?: string } };
};

const toNews = (a: EspnArticle): NllNews => ({
  headline: a.headline ?? "",
  description: a.description ?? "",
  published: a.published ?? "",
  link: a.links?.web?.href ?? null,
  image: a.images?.[0]?.url ?? null,
});

/** The latest NLL stories from ESPN. */
export async function fetchNllNews(): Promise<NllNews[]> {
  return cached(
    "nll-news",
    async () => {
      const d = await get<{ articles?: EspnArticle[] }>(`${BASE}/news?limit=12`);
      return (d?.articles ?? []).map(toNews).filter((a) => a.headline);
    },
    15 * 60_000,
  );
}

/** One game's highlight videos and stories from ESPN's game summary. */
export async function fetchNllGameMedia(
  gameId: string,
): Promise<{ videos: NllVideo[]; news: NllNews[] }> {
  return cached(
    `nll-media-${gameId}`,
    async () => {
      const d = await get<{ videos?: EspnVideo[]; news?: { articles?: EspnArticle[] } }>(
        `${BASE}/summary?event=${encodeURIComponent(gameId)}`,
      );
      return {
        videos: (d?.videos ?? [])
          .map((v) => ({
            headline: v.headline ?? "",
            link: v.links?.web?.href ?? v.links?.source?.href ?? null,
            thumbnail: v.thumbnail ?? null,
            duration: v.duration ?? null,
          }))
          .filter((v) => v.headline)
          .slice(0, 6),
        news: (d?.news?.articles ?? [])
          .map(toNews)
          .filter((a) => a.headline)
          .slice(0, 4),
      };
    },
    10 * 60_000,
  );
}

type NllFeedMatch = {
  id?: number;
  squads?: {
    home?: NllFeedSquad & { score?: { score?: number } };
    away?: NllFeedSquad & { score?: { score?: number } };
  };
  date?: { utcMatchStart?: string };
  status?: { typeName?: string; name?: string; remainingDisplay?: string; period?: number };
};

/** This week's games from the NLL's feed (15-second cache). Empty when it can't be reached. */
function fetchNllFeed(season: number): Promise<NllFeedMatch[]> {
  const id = nllFeedSeasonId(season);
  if (!id) return Promise.resolve([]);
  return cached(
    `nll-feed-${id}`,
    async () => {
      const weeks = await get<{ matches?: NllFeedMatch[] }[]>(
        `https://nllstatsapp.aordev.com/?data_type=schedule&season_id=${id}`,
      );
      return (weeks ?? []).flatMap((w) => w.matches ?? []);
    },
    15_000,
  );
}

const HOUR = 3600_000;
/** A game that has started or starts within 20 minutes and isn't known to be over. */
const inWindow = (g: NllGame, now: number) => {
  const t = Date.parse(g.date);
  return g.status !== "final" && t - 20 * 60_000 <= now && now - t <= 6 * HOUR;
};

/**
 * The season with today's games kept current: the season list is cached for 5 minutes, so games
 * around now are re-read from ESPN's scoreboard for the day (15-second cache), then the NLL's own feed
 * is laid over them. The NLL feed runs ~20 seconds ahead of ESPN with the live clock, so its score
 * wins when it shows more goals, and it can mark a game live or final before ESPN does.
 */
/** Whether a feed match is this ESPN game: both teams and a start within 3 hours. */
function feedIsGame(f: NllFeedMatch, g: NllGame, team: Map<string, NllTeam>): boolean {
  return (
    sameNllTeam(f.squads?.home, team.get(g.home.teamId)) &&
    sameNllTeam(f.squads?.away, team.get(g.away.teamId)) &&
    Math.abs(Date.parse(f.date?.utcMatchStart ?? "") - Date.parse(g.date)) < 3 * HOUR
  );
}

/** The whole season's schedule from the NLL feed, regular season and playoffs (10-minute cache). */
function fetchNllFeedSeason(season: number) {
  const id = nllFeedSeasonId(season);
  if (!id) return Promise.resolve([] as (NllFeedMatch & { phase: "REG" | "PO" })[]);
  return cached(
    `nll-feed-season-${id}`,
    async () => {
      const phases = await Promise.all(
        (["REG", "PO"] as const).map(async (phase) => {
          const weeks = await get<{ matches?: NllFeedMatch[] }[]>(
            `https://nllstatsapp.aordev.com/?data_type=schedule&mode=rest_of_season&phase=${phase}&season_id=${id}&week=1`,
          ).catch(() => null);
          return (Array.isArray(weeks) ? weeks : []).flatMap((w) =>
            (w.matches ?? []).map((m) => ({ ...m, phase })),
          );
        }),
      );
      return phases.flat();
    },
    10 * 60_000,
  );
}

/**
 * One game's full record from the NLL feed: team stats, every player's line, every goal and penalty.
 * Null when the feed has no such game (before 2022-23) or can't be reached. Live games cache 15 s.
 */
export async function fetchNllMatch(season: number, gameId: string): Promise<NllMatch | null> {
  const base = await fetchNllSeasonLive(season);
  const g = base.games.find((x) => x.id === gameId);
  // a game more than two hours out has no lineup yet
  if (!g || (g.status === "scheduled" && Date.parse(g.date) - Date.now() > 2 * HOUR)) return null;
  const team = new Map(base.teams.map((t) => [t.id, t]));
  const sched = await fetchNllFeedSeason(season);
  const f = sched.find((m) => feedIsGame(m, g, team));
  const id = nllFeedSeasonId(season);
  if (!f?.id || !id) return null;
  return cached(
    `nll-match-${f.id}`,
    async () => {
      const raw = await get<Record<string, unknown>>(
        `https://nllstatsapp.aordev.com/?data_type=match&season_id=${id}&match_id=${f.id}`,
      ).catch(() => null);
      return raw && (raw as { details?: unknown }).details ? compactNllMatch(raw, f.phase) : null;
    },
    g.status === "final" ? 60 * 60_000 : g.status === "live" ? 15_000 : 5 * 60_000,
  );
}

export async function fetchNllSeasonLive(season: number): Promise<NllSeason> {
  const base = await fetchNllSeason(season);
  const now = Date.now();
  const around = base.games.filter((g) => inWindow(g, now));
  if (!around.length) return base;
  const days = [...new Set(around.map((g) => g.date.slice(0, 10).replace(/-/g, "")))];
  const [feed, ...espnDays] = await Promise.all([
    fetchNllFeed(season).catch(() => [] as NllFeedMatch[]),
    ...days.map((d) =>
      cached(
        `nll-day-${d}`,
        () => get<{ events?: EspnEvent[] }>(`${BASE}/scoreboard?dates=${d}`),
        15_000,
      ).catch(() => null),
    ),
  ]);
  const fresh = new Map<string, NllGame>();
  for (const r of espnDays)
    for (const e of r?.events ?? []) {
      const g = mapNllEvent(e);
      if (g) fresh.set(g.id, g);
    }
  const team = new Map(base.teams.map((t) => [t.id, t]));
  const games = base.games.map((g0): NllGame => {
    const g = fresh.get(g0.id) ?? g0;
    const m = feed.find((f) => feedIsGame(f, g, team));
    if (!m?.status) return g;
    const state = (m.status.typeName ?? "").toLowerCase();
    const live = state === "live";
    const over = /final|complete|post|result/.test(state);
    if (!live && !over) return g;
    const hs = m.squads?.home?.score?.score ?? 0;
    const as = m.squads?.away?.score?.score ?? 0;
    const espnGoals = (g.home.score ?? 0) + (g.away.score ?? 0);
    const feedAhead = hs + as >= espnGoals;
    if (g.status === "final" && !over) return g; // ESPN already has it final
    return {
      ...g,
      status: over ? "final" : g.status === "final" ? "final" : "live",
      detail: live
        ? (m.status.remainingDisplay ?? g.detail)
        : g.status === "final"
          ? g.detail
          : "Final",
      home: feedAhead ? { ...g.home, score: hs } : g.home,
      away: feedAhead ? { ...g.away, score: as } : g.away,
    };
  });
  return { ...base, games };
}

/** The league's own standings (10-minute cache), for the clinch marks ESPN doesn't carry. */
export function fetchNllFeedStandings(season: number): Promise<NllFeedStanding[]> {
  const id = nllFeedSeasonId(season);
  if (!id) return Promise.resolve([]);
  return cached(
    `nll-feed-standings-${id}`,
    async () => {
      const r = await get<{ standings_pretty?: Record<string, Record<string, unknown>[]> }>(
        `https://nllstatsapp.aordev.com/?data_type=standings&season_id=${id}`,
      ).catch(() => null);
      return Object.values(r?.standings_pretty ?? {})
        .flat()
        .map((x) => ({
          name: String(x.name ?? ""),
          nickname: String(x.nickname ?? ""),
          clinch: String(x.clinch_text ?? "")
            .trim()
            .toLowerCase(),
          position: Number(x.position ?? 0),
        }));
    },
    10 * 60_000,
  );
}

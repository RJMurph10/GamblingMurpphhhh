/**
 * Server-only men's college lacrosse data. Each season comes from the saved NCAA season file
 * (props-site clax/ncaa-<year>.json, written by scripts/clax/export-ncaa.mjs every 3 hours in season), and
 * this season's live and upcoming days (yesterday through next week) are read straight from the NCAA's
 * scoreboard feed so scores move during games. The owner's saved lines (clax/lines-<year>.json) go on top.
 * Missing data stays missing.
 */
import {
  claxConfName,
  claxSeasonOf,
  ncaaLogo,
  teamsOf,
  withSavedLines,
  type ClaxGame,
  type ClaxLinesFile,
  type ClaxSeason,
  type ClaxTeamRef,
  type ClaxWeather,
  indoorGame,
} from "./clax";
import { collegeLogo } from "@/lib/shared/college-logos";
import ESPN_TEAMS from "@/data/clax/espn-teams.json";
import HOME_TOWNS from "@/data/clax/home-towns.json";
import NCAA_SITE_DAYS from "@/data/clax/ncaa-sites.json";
import INDOOR_GAMES from "@/data/clax/indoor-games.json";

/** Games the sheets note as moved indoors (id → note). */
const MOVED_INDOORS: Record<string, string> = INDOOR_GAMES.games;

const FILES = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/clax";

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
    headers: { "User-Agent": "Mozilla/5.0 (gamblingnfl research)", Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/** The saved season file's layout (scripts/clax/export-ncaa.mjs). */
interface NcaaSeasonFile {
  season: number;
  updated?: string;
  teams: Record<string, [string, string, string]>;
  /** ESPN's school ids the export matched from ESPN's scoreboard (schools not in src/data/clax). */
  espn?: Record<string, string>;
  games: [
    string,
    string,
    string,
    string,
    number | null,
    string,
    string,
    number | null,
    string,
    string,
    string,
    /** Where it was played: the venue and "City, ST" (from ESPN's scoreboard), and a neutral-site flag. */
    string?,
    string?,
    number?,
    /** Quarter-by-quarter scoring (ESPN's), away then home. */
    number[]?,
    number[]?,
  ][];
}

/** ESPN's id and color for a school, by the NCAA's name for it (seo). */
const ESPN_BY_SEO = ESPN_TEAMS as unknown as Record<string, [string, string, string?]>;
let learned: Record<string, string> = {};

const espnId = (seo: string) => ESPN_BY_SEO[seo]?.[0] || learned[seo];
function espnColor(seo: string) {
  const c = ESPN_BY_SEO[seo]?.[1];
  return c && !/^0{6}$/.test(c) ? `#${c}` : "#8899aa";
}

function teamRef(seo: string, info?: [string, string, string]): ClaxTeamRef {
  // the school as every other college page names it ("Penn State", not "Pennsylvania State University")
  const school = ESPN_BY_SEO[seo]?.[2];
  const short = school || info?.[0] || seo.replace(/-/g, " ");
  return {
    id: seo,
    abbr:
      short
        .replace(/[^A-Za-z ]/g, "")
        .split(" ")
        .filter(Boolean).length > 1
        ? short
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .toUpperCase()
            .slice(0, 4)
        : short.slice(0, 4).toUpperCase(),
    name: school || info?.[1] || short,
    short,
    nickname: "",
    color: espnColor(seo),
    // ESPN's logo (the same ones as college football and basketball) where we know the school's id
    logo: espnId(seo)
      ? collegeLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500/${espnId(seo)}.png`)
      : ncaaLogo(seo),
    confId: claxConfName(info?.[2]),
  };
}

const rank = (r: string) => {
  const n = Number(r);
  return Number.isFinite(n) && n >= 1 && n <= 25 ? n : undefined;
};

export function gameFromRow(
  row: NcaaSeasonFile["games"][number],
  teams: NcaaSeasonFile["teams"],
): ClaxGame {
  const [
    id,
    start,
    state,
    hSeo,
    hScore,
    hRank,
    aSeo,
    aScore,
    aRank,
    final,
    ,
    venue,
    place,
    neutral,
    awayQ,
    homeQ,
  ] = row;
  const status = state === "final" ? "final" : state === "live" ? "live" : "scheduled";
  const ot = /OT/i.exec(final)?.[0];
  // only the day saved (no faceoff time from the NCAA): noon Eastern keeps it on that day everywhere
  // a placeholder time (midnight to 9 AM Eastern: no college lacrosse is played then) counts as none
  const etHour = start.length > 10 ? (new Date(start).getUTCHours() + 19) % 24 : 0;
  const dayOnly = start.length === 10 || etHour < 9;
  return {
    id,
    date: dayOnly ? `${start.slice(0, 10)}T17:00:00Z` : start,
    ...(dayOnly ? { noTime: true } : {}),
    status,
    statusDetail: final || (status === "final" ? "Final" : ""),
    period: ot ? 5 : status === "final" ? 4 : 0,
    clock: "",
    part:
      new Date(start).getUTCMonth() >= 4 && /tournament|championship/i.test(final) ? "post" : "reg",
    neutral: neutral === 1,
    // both schools in the same conference (an independent's games never are)
    conference:
      Boolean(teams[hSeo]?.[2]) &&
      teams[hSeo]?.[2] === teams[aSeo]?.[2] &&
      !/independent/i.test(teams[hSeo]?.[2] ?? ""),
    ...(venue ? { venue } : {}),
    ...(place ? { location: place } : {}),
    away: {
      team: teamRef(aSeo, teams[aSeo]),
      score: aScore,
      ...(rank(aRank) ? { rank: rank(aRank) } : {}),
      periods: Array.isArray(awayQ) ? awayQ : [],
    },
    home: {
      team: teamRef(hSeo, teams[hSeo]),
      score: hScore,
      ...(rank(hRank) ? { rank: rank(hRank) } : {}),
      periods: Array.isArray(homeQ) ? homeQ : [],
    },
  };
}

function seasonFile(year: number): Promise<NcaaSeasonFile | null> {
  const ttl = year === claxSeasonOf() ? 10 * 60_000 : 6 * 3_600_000;
  return cached(`clax-file-${year}`, ttl, async () => {
    try {
      return (await fetchJson(`${FILES}/ncaa-${year}.json`)) as NcaaSeasonFile;
    } catch {
      return null;
    }
  });
}

/** Where each finished game was played, from the NCAA's game center (scripts/clax/venues.mjs). */
function savedVenues(year: number): Promise<Record<string, [string, string]> | null> {
  return cached(`clax-venues-${year}`, 6 * 3_600_000, async () => {
    try {
      const f = (await fetchJson(`${FILES}/venues-${year}.json`)) as {
        games?: Record<string, [string, string]>;
      };
      return f.games ?? null;
    } catch {
      return null;
    }
  });
}

/**
 * Each finished game's faceoff weather (scripts/clax/weather.mjs, Open-Meteo's archive), and the faceoff-hour
 * forecast for games in the next 15 days (marked forecast; the archive replaces it once the game is final).
 */
function savedWeather(year: number): Promise<Record<string, ClaxWeather> | null> {
  return cached(`clax-weather-${year}`, 3 * 3_600_000, async () => {
    try {
      const f = (await fetchJson(`${FILES}/weather-${year}.json`)) as {
        games?: Record<string, (number | null)[]>;
        forecast?: Record<string, (number | null)[]>;
      };
      const out: Record<string, ClaxWeather> = {};
      const add = (rows: Record<string, (number | null)[]> | undefined, forecast: boolean) => {
        for (const [id, [tempF, precipIn, windMph, gustMph, code]] of Object.entries(rows ?? {}))
          if (tempF != null && !out[id])
            out[id] = {
              tempF,
              precipIn: precipIn ?? 0,
              windMph: windMph ?? 0,
              gustMph: gustMph ?? 0,
              code: code ?? null,
              ...(forecast ? { forecast: true } : {}),
            };
      };
      add(f.games, false);
      add(f.forecast, true);
      return out;
    } catch {
      return null;
    }
  });
}

function savedLines(year: number): Promise<ClaxLinesFile | null> {
  return cached(`clax-lines-${year}`, 10 * 60_000, async () => {
    try {
      return (await fetchJson(`${FILES}/lines-${year}.json`)) as ClaxLinesFile;
    } catch {
      return null;
    }
  });
}

/** The faceoff from the NCAA's start-time text ("7:00PM ET"); noon Eastern and noTime when there's none. */
export function faceoff(text: unknown, day: string): { date: string; noTime?: true } {
  const m = /(\d{1,2}):(\d{2})\s*([AP])?\.?M?/i.exec(String(text ?? ""));
  let h = m ? Number(m[1]) % 12 : -1;
  if (m?.[3]?.toUpperCase() === "P") h += 12;
  else if (m && !m[3]) h = Number(m[1]);
  // a placeholder ("12:00 AM"): no college lacrosse is played before 9 AM Eastern
  if (!m || h < 9) return { date: `${day}T17:00:00Z`, noTime: true };
  const noon = new Date(`${day}T17:00:00Z`);
  const ny = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      hour12: false,
    }).format(noon),
  );
  const utc = Date.UTC(
    noon.getUTCFullYear(),
    noon.getUTCMonth(),
    noon.getUTCDate(),
    h - (ny - 17),
    Number(m[2]),
  );
  return { date: new Date(utc).toISOString() };
}

/** One day straight from the NCAA's scoreboard (live scores), cached a minute. */
function liveDay(day: string): Promise<ClaxGame[]> {
  return cached(`clax-day-${day}`, 60_000, async () => {
    const j = await fetchJson(
      `https://data.ncaa.com/casablanca/scoreboard/lacrosse-men/d1/${day.replace(/-/g, "/")}/scoreboard.json`,
    ).catch(() => null);
    const out: ClaxGame[] = [];
    for (const { game: g } of j?.games ?? []) {
      if (!g?.gameID || !g.home?.names?.seo || !g.away?.names?.seo) continue;
      const side = (s: any) => {
        const r = rank(String(s.rank ?? ""));
        return {
          team: teamRef(s.names.seo, [
            s.names.short,
            s.names.full,
            s.conferences?.[0]?.conferenceName ?? "",
          ]),
          score: s.score === "" || s.score == null ? null : Number(s.score),
          ...(r ? { rank: r } : {}),
          periods: [] as number[],
        };
      };
      const st = String(g.gameState ?? "").toLowerCase();
      const status = st.startsWith("final")
        ? "final"
        : st === "live" || st.startsWith("in")
          ? "live"
          : "scheduled";
      const q = /(\d)/.exec(String(g.currentPeriod ?? ""))?.[1];
      out.push({
        id: String(g.gameID),
        ...faceoff(g.startTime, day),
        status,
        statusDetail: String(g.finalMessage || g.currentPeriod || ""),
        period: /OT/i.test(String(g.currentPeriod ?? g.finalMessage ?? ""))
          ? 5
          : q
            ? Number(q)
            : status === "final"
              ? 4
              : 0,
        clock: String(g.contestClock ?? ""),
        part: "reg",
        neutral: false,
        conference: false,
        away: side(g.away),
        home: side(g.home),
      });
    }
    return out;
  });
}

const TOWNS = HOME_TOWNS as Record<string, string>;

/**
 * The NCAA tournament's neutral sites by day: the quarterfinals (two sites, one a day) and championship
 * weekend (src/data/clax/ncaa-sites.json, also read by the weather job). From the NCAA's announced sites and the tournament reports (Wikipedia, NCAA.com, the ACC,
 * Hofstra, USA Lacrosse); the sheets' own notes come first where they have one.
 */
const NCAA_SITES = NCAA_SITE_DAYS as unknown as Record<string, [venue: string, place: string]>;

/** The sheets' faceoff times ("19:00" Eastern) and TV for games the NCAA saved without a time. */
export function withSheetTimes(
  games: ClaxGame[],
  times: Record<string, string> | undefined,
  tv: Record<string, string> | undefined,
) {
  return games.map((g) => {
    let out = g;
    const t = times?.[g.id];
    if (t && g.noTime) {
      const f = faceoff(t, g.date.slice(0, 10));
      if (!f.noTime) out = { ...out, date: f.date, noTime: undefined };
    }
    const channel = tv?.[g.id];
    if (channel && !out.broadcast) out = { ...out, broadcast: channel };
    return out;
  });
}

/**
 * Where each game was played: the saved place (ESPN's, when it has one), else the sheets' note for a game
 * away from home ("Farmingdale, NY"), else the home school's town. The NCAA quarterfinals on are at
 * neutral sites the feeds don't name, so those stay blank rather than show the "home" school's town.
 */
/** A tournament game's site by its Eastern day (a late game can be after midnight UTC). */
function ncaaSite(g: ClaxGame) {
  const day = new Date(Date.parse(g.date) - 5 * 3_600_000).toISOString().slice(0, 10);
  return NCAA_SITES[day] ?? NCAA_SITES[g.date.slice(0, 10)];
}

export function withPlaces(games: ClaxGame[], places: Record<string, string> | undefined) {
  // the championship is the season's last game, once it's played (late May)
  const finals = games.filter((g) => g.status === "final");
  const lastDay = finals.length ? finals[finals.length - 1].date.slice(0, 10) : "";
  const last = lastDay.slice(5, 7) === "05" ? lastDay : "";
  const neutralFrom = last
    ? new Date(Date.parse(`${last}T12:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10)
    : "";
  return games.map((g) => {
    if (g.location) return g;
    const sheet = places?.[g.id];
    if (sheet) return { ...g, location: sheet, neutral: true };
    // the NCAA's quarterfinal and championship-weekend sites
    const site = neutralFrom && g.date.slice(0, 10) >= neutralFrom ? ncaaSite(g) : undefined;
    if (site) return { ...g, venue: site[0], location: site[1], neutral: true };
    if (neutralFrom && g.date.slice(0, 10) >= neutralFrom) return g;
    const town = TOWNS[g.home.team.id];
    return town ? { ...g, location: town } : g;
  });
}

export async function fetchClaxSeason(year = claxSeasonOf()): Promise<ClaxSeason> {
  const [file, lines, weather, venues] = await Promise.all([
    seasonFile(year),
    savedLines(year),
    savedWeather(year),
    savedVenues(year),
  ]);
  const byId = new Map<string, ClaxGame>();
  learned = { ...learned, ...(file?.espn ?? {}) };
  for (const row of file?.games ?? []) byId.set(row[0], gameFromRow(row, file!.teams));
  // this season: today's (and the next week's) games from the NCAA directly, so live scores move
  if (year === claxSeasonOf()) {
    const days = Array.from({ length: 9 }, (_, i) =>
      new Date(Date.now() + (i - 1) * 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10),
    ).filter((d) => d.startsWith(String(year)));
    for (const g of (await Promise.all(days.map(liveDay))).flat()) {
      const saved = byId.get(g.id);
      // the saved game keeps its place (and its time when the live feed has none)
      byId.set(
        g.id,
        saved
          ? {
              ...saved,
              ...g,
              ...(g.noTime && !saved.noTime ? { date: saved.date, noTime: undefined } : {}),
              odds: saved.odds,
            }
          : g,
      );
    }
  }
  const games = withSheetTimes(
    withPlaces(
      withSavedLines(
        [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)),
        lines,
      ),
      lines?.places,
    ),
    lines?.times,
    lines?.tv,
  )
    .map((g) => (weather?.[g.id] ? { ...g, weather: weather[g.id] } : g))
    // the NCAA's own venue wins over a home town; a dome or field house has no weather
    .map((g) => {
      const v = venues?.[g.id];
      const named = v?.[0] ? { ...g, venue: v[0], ...(v[1] ? { location: v[1] } : {}) } : g;
      // the Syracuse dome, Michigan's February field houses, any named dome or field house
      return indoorGame(g.id, g.home.team.id, named.venue, MOVED_INDOORS)
        ? { ...named, indoor: true }
        : named;
    });
  return {
    season: year,
    games,
    teams: teamsOf(games),
    linesUpdated: lines?.updated ?? null,
    resultsUpdated: file?.updated ?? null,
  };
}

/** One game, from the season files (this season first, then back to 2019). */
export async function fetchClaxGame(gameId: string): Promise<ClaxGame | null> {
  for (let y = claxSeasonOf(); y >= 2019; y--) {
    const s = await fetchClaxSeason(y);
    const g = s.games.find((x) => x.id === gameId);
    if (g) return g;
  }
  return null;
}

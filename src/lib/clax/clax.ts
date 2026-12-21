/**
 * Browser-safe men's college lacrosse (NCAA Division I) shapes and helpers. Games come from the NCAA's
 * scoreboard feed (team ids are the NCAA's school names, "duke"), in college basketball's game shape
 * (CbbGame), so the college schedule, record boxes and rank helpers work unchanged; periods are quarters.
 */
import type { CbbGame, CbbTeamRef } from "@/lib/cbb/cbb";

/** Faceoff weather where the game was played (Open-Meteo's archive), or the forecast before the game. */
export interface ClaxWeather {
  tempF: number;
  /** Rain or snow in the faceoff hour, inches. */
  precipIn: number;
  windMph: number;
  gustMph: number;
  /** WMO weather code (0 clear … 95 thunderstorm). */
  code: number | null;
  /** The faceoff-hour forecast (an upcoming game), not the measured weather. */
  forecast?: boolean;
}

/** A WMO weather code in words. */
export function weatherText(code: number | null): string {
  if (code == null) return "";
  if (code === 0) return "Clear";
  if (code === 1) return "Mostly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67)
    return code >= 66 ? "Freezing rain" : code === 65 ? "Heavy rain" : "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95) return "Thunderstorms";
  return "";
}

/**
 * An indoor venue by its name: the Syracuse dome, field houses (Michigan's Glick, Notre Dame's Loftus,
 * Penn State's Holuba) and NFL domes. Kept in step with INDOOR in scripts/clax/model.py.
 */
export const INDOOR_VENUE =
  /dome|field ?house|fieldhouse|loftus|holuba|glick|oosterbaan|indoor|bubble|bank stadium|ford field|lucas oil/i;

/**
 * Whether a game is indoors: a named dome or field house, any Syracuse home game (the JMA Wireless Dome),
 * or a game Dan Arestia's sheets note as moved indoors (src/data/clax/indoor-games.json). Kept in step
 * with is_indoor in scripts/clax/model.py.
 */
export function indoorGame(
  gameId: string,
  homeId: string,
  venue: string | undefined,
  movedIndoors: Record<string, string>,
): boolean {
  return Boolean(
    movedIndoors[gameId] || homeId === "syracuse" || (venue && INDOOR_VENUE.test(venue)),
  );
}

export type ClaxGame = CbbGame & {
  /** Faceoff weather (finished games), or the faceoff-hour forecast (games in the next 15 days). */
  weather?: ClaxWeather;
  /** Played indoors (the NCAA's venue is a dome or field house): no weather. */
  indoor?: boolean;
  /** The saved line's prices: [home spread, away spread, over, under] (American odds). */
  linePrices?: (number | null)[];
};
export type ClaxTeamRef = CbbTeamRef;

export interface ClaxSeason {
  /** The season's year (the spring it's played in): 2027 for February–May 2027. */
  season: number;
  games: ClaxGame[];
  teams: ClaxTeamRef[];
  /** When the owner's saved lines were last updated (null when none are saved yet). */
  linesUpdated: string | null;
  /** When the NCAA season file was last saved (null when it hasn't been yet). */
  resultsUpdated?: string | null;
}

/** A school's logo on ncaa.com (its dark-background version), by the NCAA's school name (seo). */
export const ncaaLogo = (seo: string) =>
  `https://www.ncaa.com/sites/default/files/images/logos/schools/bgd/${seo}.svg`;

/**
 * The owner's saved lines for a season (props-site clax/lines-<year>.json), by NCAA game id:
 * [homeSpread, total, homeMoneyline, awayMoneyline] (home spread negative = home favored; null = none).
 */
export interface ClaxLinesFile {
  updated?: string;
  book?: string;
  games: Record<string, (number | null)[]>;
  /** Where a game away from the home school's town was played ("Farmingdale, NY"), from the sheets. */
  places?: Record<string, string>;
  /** The line's prices: [home spread, away spread, over, under] (American odds). */
  prices?: Record<string, (number | null)[]>;
  /** Faceoff times ("19:00" Eastern) and TV from the sheets' schedule tab (2026 on). */
  times?: Record<string, string>;
  tv?: Record<string, string>;
}

/** The first season with full-season betting lines (books posted only scattered games before). */
export const CLAX_FIRST_LINES_SEASON = 2023;
/** The first season saved from the NCAA's feed. */
export const CLAX_FIRST_SEASON = 2019;

/**
 * The season shown: once the championship is played (Memorial Day weekend, so from June), next year's
 * season is the current one, an empty schedule until it's posted. The dashboard keeps showing the
 * finished season's games until the new one's first game.
 */
export function claxSeasonOf(now = new Date()): number {
  return now.getUTCMonth() + 1 >= 6 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

/** Every season from the first, newest first. */
export const claxSeasons = (now = new Date()) =>
  Array.from(
    { length: claxSeasonOf(now) - CLAX_FIRST_SEASON + 1 },
    (_, i) => claxSeasonOf(now) - i,
  );

export const hasScore = (g: ClaxGame) => g.away.score !== null && g.home.score !== null;

/** "Q3 8:12", "Halftime", "OT", "Final/OT", or the start time. */
export function claxStatusText(g: ClaxGame): string {
  if (g.status === "final")
    return g.period > 4 ? `Final/${g.period === 5 ? "OT" : `${g.period - 4}OT`}` : "Final";
  if (g.status === "postponed") return "Postponed";
  if (g.status === "live") {
    if (/half/i.test(g.statusDetail)) return "Halftime";
    const q = g.period > 4 ? (g.period === 5 ? "OT" : `${g.period - 4}OT`) : `Q${g.period || 1}`;
    return g.clock ? `${q} ${g.clock}` : q;
  }
  if (g.noTime) return "TBA";
  return new Date(g.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

/** Quarter labels for a line score: Q1-Q4, then OT, 2OT… */
export const claxPeriodLabel = (i: number) => (i < 4 ? `Q${i + 1}` : i === 4 ? "OT" : `${i - 3}OT`);

/** Teams by id from a season's games (the NCAA's feed carries name and conference). */
export function teamsOf(games: ClaxGame[]): ClaxTeamRef[] {
  const m = new Map<string, ClaxTeamRef>();
  for (const g of games)
    for (const t of [g.home.team, g.away.team]) if (!m.has(t.id)) m.set(t.id, t);
  return [...m.values()].sort((a, b) => a.short.localeCompare(b.short));
}

/** Win-loss from finished games. */
export function claxRecord(games: ClaxGame[], teamId: string) {
  let w = 0;
  let l = 0;
  for (const g of games) {
    if (g.status !== "final" || !hasScore(g)) continue;
    const home = g.home.team.id === teamId;
    if (!home && g.away.team.id !== teamId) continue;
    const m = home ? g.home.score! - g.away.score! : g.away.score! - g.home.score!;
    if (m > 0) w++;
    else if (m < 0) l++;
  }
  return { w, l };
}

/** Puts the owner's saved lines on the games (where a game has no line yet). */
export function withSavedLines(
  games: ClaxGame[],
  file: ClaxLinesFile | null | undefined,
): ClaxGame[] {
  if (!file?.games) return games;
  return games.map((g) => {
    const l = file.games[g.id];
    if (!l || (g.odds?.spread != null && g.odds?.total != null)) return g;
    const p = file.prices?.[g.id];
    return {
      ...g,
      ...(p ? { linePrices: p } : {}),
      odds: {
        spread: g.odds?.spread ?? l[0] ?? null,
        total: g.odds?.total ?? l[1] ?? null,
        mlHome: g.odds?.mlHome ?? l[2] ?? null,
        mlAway: g.odds?.mlAway ?? l[3] ?? null,
        provider: g.odds?.provider ?? file.book ?? "saved",
      },
    };
  });
}

/** Season pulse: finished games, the moneyline favorite's win rate, favorites against the spread, overs. */
export function claxPulse(games: ClaxGame[]) {
  let finals = 0;
  let goals = 0;
  let favGames = 0;
  let favWins = 0;
  let ats = 0;
  let favCovers = 0;
  let ou = 0;
  let overs = 0;
  for (const g of games) {
    if (g.status !== "final" || !hasScore(g)) continue;
    finals++;
    const h = g.home.score as number;
    const a = g.away.score as number;
    goals += h + a;
    const o = g.odds;
    if (o?.mlHome != null && o?.mlAway != null && o.mlHome !== o.mlAway && h !== a) {
      favGames++;
      if (o.mlHome < o.mlAway === h > a) favWins++;
    }
    if (o?.spread != null && o.spread !== 0) {
      const v = (o.spread < 0 ? h - a : a - h) - Math.abs(o.spread);
      if (v !== 0) {
        ats++;
        if (v > 0) favCovers++;
      }
    }
    if (o?.total != null && o.total > 0 && h + a !== o.total) {
      ou++;
      if (h + a > o.total) overs++;
    }
  }
  return {
    finals,
    goalsPerGame: finals ? goals / finals : null,
    favWin: favGames ? { n: favGames, w: favWins } : null,
    favAts: ats ? { n: ats, w: favCovers } : null,
    overs: ou ? { n: ou, w: overs } : null,
  };
}

/** A conference as people say it: the NCAA's slug "big-ten" → "Big Ten", "acc" → "ACC". */
export function claxConfName(c: string | undefined): string {
  const t = String(c ?? "").trim();
  if (!t || /[A-Z]/.test(t)) return t;
  return t
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((w) =>
      /^(acc|sec|caa|asun|nec|maac|wcc|mac|aac|mvc|swac|meac|ovc|a10)$/.test(w)
        ? w.toUpperCase()
        : w[0].toUpperCase() + w.slice(1),
    )
    .join(" ");
}

/**
 * Watch-list angles: betting angles that looked promising in past seasons but aren't proven.
 * They are tracked in the open, season by season, and NOT used in the model's picks. One earns
 * a place in the model only if it keeps winning on new games.
 *
 * Pure functions (browser- and server-safe).
 */

import { gameScore, type Game } from "@/data/shared/games";
import { teamById } from "@/data/shared/teams";
import { isWet, MODEL_SETTINGS, payout, type GameModelRow } from "../shared/game-model";
import {
  historyGameToGame,
  recordedConditions,
  type GameConditions,
  type HistoryGame,
} from "./model-history";

export { recordedConditions, type GameConditions };
import { homeLine } from "../shared/season-pulse";
import { getStadiumForGame, NFL_STADIUMS } from "./stadiums";
import { gapProjections, TOTAL_GAP } from "./total-gap";

/** Kickoff conditions. `outdoor` false = dome or closed roof. Null when unknown. */
export type AngleId =
  | "cold-visitor"
  | "qb-change"
  | "west-coast-east"
  | "east-at-west-night"
  | "road-dog"
  | "total-gap"
  | "linc-calm"
  | "gusty-rain"
  | "wild-card-under"
  | "playoff-short-dog";

export interface AngleDefinition {
  id: AngleId;
  title: string;
  /** The bet it makes. */
  bet: string;
  why: string;
  /** Playoff angles: the record before this season (the season tables below hold regular seasons only). */
  past?: { wins: number; losses: number; pushes: number; units: number; seasons: string };
}

export const WATCH_ANGLE_SETTINGS = {
  /** Temperature at or below this (°F) in an outdoor game with a warm/dome visitor → home side. */
  coldF: 32,
  /** A starting-QB change worth at least this many points of margin → the side it favors. */
  qbPoints: 2,
  /** Night games: kickoff at or after this hour (Eastern). */
  nightHourEt: 19,
} as const;

/** Teams that play home games in a dome or a warm climate (by abbreviation). */
/**
 * Warm-climate teams for the cold-visitor angle. Dome teams in cold regions (DET, MIN, IND) were
 * dropped (Nov 29, 2026): they play cold division games every year, and at 32°F or colder their
 * hosts covered only 17-18 (1999-26), against 55-36-4 (60.4%) for warm-climate visitors, positive in
 * every era (61.0 / 53.6 / 68.2%). claude/nfl-cold-visitor.md.
 */
export const WARM_OR_DOME_TEAMS = new Set([
  "MIA",
  "TB",
  "JAX",
  "CAR",
  "ATL",
  "NO",
  "HOU",
  "DAL",
  "ARI",
  "LV",
  "LAR",
  "LAC",
  "SF",
]);

export const WATCH_ANGLES: AngleDefinition[] = [
  {
    id: "cold-visitor",
    title: `Warm-climate team in the cold (${WATCH_ANGLE_SETTINGS.coldF}°F or colder) → home team`,
    bet: "Home team against the spread",
    why: "Warm-weather teams visiting a freezing outdoor stadium play below their line: hosts covered 55-36-4 (60.4%) in 1999-26, positive in every era. Dome teams in cold regions (Detroit, Minnesota, Indianapolis) play cold division games every year and showed nothing (17-18), so they're out. Strongest when the visitor is without its usual starting QB (15-7) or hasn't played a cold game yet that season.",
  },
  {
    id: "qb-change",
    title: `Quarterback change (${WATCH_ANGLE_SETTINGS.qbPoints}+ pts) → side it favors`,
    bet: "The side the QB change helps, against the spread",
    why: "When a team starts a different quarterback, the line may not move as far as the gap between the two QBs.",
  },
  {
    id: "west-coast-east",
    title: "West Coast team flying 3 time zones east → the traveler",
    bet: "The road team against the spread",
    why: "Everyone expects West Coast teams to flop on East Coast trips, so lines may give them too many points. Neutral-site and international games don't count.",
  },
  {
    id: "east-at-west-night",
    title: "East team at a West night game → home team",
    bet: "The home team against the spread",
    why: "A cross-country trip for a late kickoff may cost the visitor more than the line allows. Neutral-site and international games don't count.",
  },
  {
    id: "road-dog",
    title: `Road underdog of ${MODEL_SETTINGS.bigUnderdogPts}+ → the underdog`,
    bet: "The road team against the spread",
    why: "Dropped from the ★ best bets in October 2026: over 1999–2025 road underdogs of 7+ went 792-767 at closing lines (−47u), about a coin flip that loses to the vig, while home underdogs won. Tracked here so a real comeback would show.",
  },
  {
    id: "linc-calm",
    title: "Calm day at the Linc, total 45+ → over",
    bet: "Over in Eagles home games with under 10 mph wind and a total of 45 or more (under 45 is now a ★ best bet)",
    why: "Books seem to knock wind off every Lincoln Financial Field total. Calm-day totals under 45 went 33-13-2 over since 2003 and became a ★ best bet (Nov 30, 2026); 45 and up went 29-30-1 at closing totals 2003-26, so those stay here to keep tracking.",
  },
  {
    id: "gusty-rain",
    title: "Rain with gusts (steady wind under 10) → under",
    bet: "Under when rain is forecast during the game and gusts reach 20+ mph, but the steady wind is under 10 (too light for the ★ wind under)",
    why: "Rainy games with steady wind under 10 but gusts of 20+ went 97-70 under (58%) in 2000-26; with gusts under 20, 113-132. Bucs–Falcons (Nov 1, 2026: 0.43 in of rain, 9.5 mph, gusts 29) finished 26.5 under. Forecast-only, so graded live.",
  },
  {
    id: "total-gap",
    title: `Model ${TOTAL_GAP.minEdge}+ points off the opening total → the model's side`,
    bet: "Over / under at the opening total (bet early in the week)",
    why: "A points-only team model 6+ points away from the opener went 105-78 (57.4%, +17.5u) over 2011–2026, about 13 bets a season, and the line moved toward the pick 75% of the time; at the closing total the same picks won only 53%. Openers for past seasons aren't on the site, so it's graded here from 2026 on, at the opening total.",
  },
];

/**
 * Playoff angles (January 1, 2027, research/nfl/playoff_props): 1 unit at -110, closing lines. Picked out of about 60
 * spots, so one or two would look this good by luck.
 */
WATCH_ANGLES.push(
  {
    id: "wild-card-under",
    title: "Wild card game, teams that haven't met this season → under",
    bet: "Under in the first round of the playoffs when it's the teams' first meeting of the season",
    why: "First meetings landed 4.7 points under the total on average; rematches went 3.1 over and lost (36-37), so they're out. Up in each third of 1999 to 2025 (12-2, 10-4, 14-5), best with a spread under 7 (28-6, against 8-5). The later rounds and the regular season don't show it, and about one time in 25 luck alone gives a cut this good.",
    past: { wins: 36, losses: 11, pushes: 0, units: 21.73, seasons: "1999–2025" },
  },
  {
    id: "playoff-short-dog",
    title: "Playoff underdog of less than 3 → the underdog",
    bet: "The underdog against the spread",
    why: "Close playoff games have gone to the underdog in each third of 1999 to 2025 (5-3, 13-4, 18-11). Regular-season underdogs this small are 709-720, and only 54 playoff games fit, so this may be luck. The wild card round carries it: 21-4, against 15-14 after. Strongest when the favorite's quarterback is making his first playoff start (9-0). On the moneyline they won 29 of 49 since 2006 (+13.5u).",
    past: { wins: 36, losses: 18, pushes: 2, units: 14.73, seasons: "1999–2025" },
  },
);

/** The playoff angles on one game. `met`: the two teams already played each other this season. */
export function playoffHitsForGame(game: Game, season: number, met = false): AngleHit[] {
  if (!game.playoffRound) return [];
  const final = game.status === "final";
  const s = gameScore(game);
  const out: AngleHit[] = [];
  const line = homeLine(game);
  if (game.playoffRound === "WC" && game.total > 0 && !met)
    out.push({
      angle: "wild-card-under",
      game,
      season,
      note: `First meeting${line === null ? "" : Math.abs(line) < 7 ? " · 28-6 with a spread under 7" : " · 8-5 with a spread of 7+"}`,
      label: `Under ${game.total}`,
      ...settle(final ? game.total - (s.home + s.away) : null, final),
    });
  if (line !== null && line !== 0 && Math.abs(line) < 3) {
    const home = line > 0;
    const margin = (home ? s.home - s.away : s.away - s.home) + Math.abs(line);
    out.push({
      angle: "playoff-short-dog",
      game,
      season,
      note: game.playoffRound === "WC" ? "Wild card: 21-4" : "After the wild card round: 15-14",
      label: `${abbrOf(home ? game.homeTeamId : game.awayTeamId)} ${lineText(Math.abs(line))}`,
      ...settle(final ? margin : null, final),
    });
  }
  return out;
}

/** Linc calm-day overs: wind under this at kickoff. */
export const LINC_CALM_MPH = 10;

/** Hours behind Eastern for each stadium's time zone (Arizona counted with the West Coast). */
const ET_OFFSET: Record<string, number> = {
  "America/New_York": 0,
  "America/Detroit": 0,
  "America/Indiana/Indianapolis": 0,
  "America/Chicago": -1,
  "America/Denver": -2,
  "America/Phoenix": -3,
  "America/Los_Angeles": -3,
};

const teamOffset = (teamId: string): number | undefined => {
  const abbr = teamById(teamId)?.abbr;
  const tz = abbr ? NFL_STADIUMS[abbr]?.timezone : undefined;
  return tz ? ET_OFFSET[tz] : undefined;
};

/** Kickoff hour in Eastern time from an ISO time. */
export function easternHour(iso?: string): number | undefined {
  if (!iso || !Number.isFinite(Date.parse(iso))) return undefined;
  const h = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    hourCycle: "h23",
  }).format(new Date(iso));
  return Number(h);
}

/**
 * Travel angles for one game. `neutral` = international or relocated game (skipped);
 * `hourEt` = kickoff hour, Eastern.
 */
export function travelHitsForGame(
  game: Game,
  season: number,
  ctx: { neutral: boolean; hourEt?: number },
): AngleHit[] {
  if (ctx.neutral) return [];
  const away = teamOffset(game.awayTeamId);
  const home = teamOffset(game.homeTeamId);
  const line = homeLine(game);
  if (away === undefined || home === undefined || line === null) return [];
  const zones = home - away; // + = the road team flew east
  const final = game.status === "final";
  const s = gameScore(game);
  const out: AngleHit[] = [];
  if (zones === 3) {
    out.push({
      angle: "west-coast-east",
      game,
      season,
      note: "3 time zones east",
      label: `${abbrOf(game.awayTeamId)} ${lineText(-line)}`,
      ...settle(final ? s.away - s.home - line : null, final),
    });
  }
  if (zones <= -2 && ctx.hourEt !== undefined && ctx.hourEt >= WATCH_ANGLE_SETTINGS.nightHourEt) {
    out.push({
      angle: "east-at-west-night",
      game,
      season,
      note: `${-zones} time zones west · night kickoff`,
      label: `${abbrOf(game.homeTeamId)} ${lineText(line)}`,
      ...settle(final ? s.home - s.away + line : null, final),
    });
  }
  return out;
}

/** The road-underdog angle for one game (former ★ rule, now tracked). */
export function roadDogHitsForGame(game: Game, season: number): AngleHit[] {
  const line = homeLine(game);
  if (line === null || line > -MODEL_SETTINGS.bigUnderdogPts) return [];
  const final = game.status === "final";
  const s = gameScore(game);
  return [
    {
      angle: "road-dog",
      game,
      season,
      label: `${abbrOf(game.awayTeamId)} ${lineText(-line)}`,
      ...settle(final ? s.away - s.home - line : null, final),
    },
  ];
}

export type AngleResult = "win" | "loss" | "push" | "pending";

export interface AngleHit {
  angle: AngleId;
  game: Game;
  season: number;
  /** Kickoff weather (weather angles). */
  conditions?: GameConditions;
  /** Extra context, e.g. which quarterback is starting. */
  note?: string;
  /** "Under 44.5", "KC -3.5". */
  label: string;
  result: AngleResult;
  units: number;
}

const abbrOf = (teamId: string) => teamById(teamId)?.abbr ?? "";

/** "Under 44.5" → total/under; "KC -3.5" → spread/KC. */
function betOf(label: string): { market: "total" | "spread"; side: string } {
  const m = /^(Over|Under)\b/i.exec(label);
  if (m) return { market: "total", side: m[1].toLowerCase() };
  return { market: "spread", side: label.split(" ")[0] };
}

/**
 * Other upcoming watch angles on the same game that take the other side of the same market, e.g.
 * the quarterback-change angle on the home team and the west-coast-east angle on the road team.
 * Both stay on the list (each angle keeps its own record), but neither is a clean bet.
 */
export function opposingHits(hit: AngleHit, hits: AngleHit[]): AngleHit[] {
  const mine = betOf(hit.label);
  return hits.filter((h) => {
    if (h === hit || h.game.id !== hit.game.id || h.result !== "pending" || h.angle === hit.angle)
      return false;
    const other = betOf(h.label);
    return other.market === mine.market && other.side !== mine.side;
  });
}

/** Watch-list bets are graded at the standard -110 (margin > 0 = the bet won). */
function settle(margin: number | null, final: boolean) {
  if (!final || margin === null) return { result: "pending" as const, units: 0 };
  const price = MODEL_SETTINGS.defaultPrice;
  if (margin > 0) return { result: "win" as const, units: payout(price) };
  if (margin < 0) return { result: "loss" as const, units: -1 };
  return { result: "push" as const, units: 0 };
}

const lineText = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));

/** The watch-list bets one game qualifies for (none for most games). */
export function angleHitsForGame(game: Game, season: number, c: GameConditions | null): AngleHit[] {
  if (!c || !c.outdoor) return [];
  const out: AngleHit[] = [];
  const final = game.status === "final";
  const s = gameScore(game);

  // (Wind unders graduated to ★ best bets in the game model.)
  const line = homeLine(game);
  const away = abbrOf(game.awayTeamId);
  const home = abbrOf(game.homeTeamId);
  if (
    c.source === "forecast" &&
    c.wind !== null &&
    c.wind < 10 &&
    (c.gustMph ?? 0) >= 20 &&
    isWet(c) &&
    game.total > 0
  ) {
    out.push({
      angle: "gusty-rain",
      game,
      season,
      conditions: c,
      label: `Under ${game.total}`,
      ...settle(final ? game.total - (s.home + s.away) : null, final),
    });
  }
  if (
    home === "PHI" &&
    season >= 2003 &&
    c.wind !== null &&
    c.wind < LINC_CALM_MPH &&
    game.total >= MODEL_SETTINGS.lincCalmMaxTotal &&
    !getStadiumForGame(game.homeTeamId, game.venue)?.international
  ) {
    out.push({
      angle: "linc-calm",
      game,
      season,
      conditions: c,
      label: `Over ${game.total}`,
      ...settle(final ? s.home + s.away - game.total : null, final),
    });
  }
  if (
    c.temp !== null &&
    c.temp <= WATCH_ANGLE_SETTINGS.coldF &&
    line !== null &&
    WARM_OR_DOME_TEAMS.has(away) &&
    !WARM_OR_DOME_TEAMS.has(home)
  ) {
    const margin = final ? s.home - s.away + line : null;
    out.push({
      angle: "cold-visitor",
      game,
      season,
      conditions: c,
      label: `${home} ${lineText(line)}`,
      ...settle(margin, final),
    });
  }
  return out;
}

export interface AngleRecord {
  wins: number;
  losses: number;
  pushes: number;
  winPct: number | null;
  units: number;
}

export function angleRecord(hits: AngleHit[]): AngleRecord {
  const graded = hits.filter((h) => h.result !== "pending");
  const wins = graded.filter((h) => h.result === "win").length;
  const losses = graded.filter((h) => h.result === "loss").length;
  return {
    wins,
    losses,
    pushes: graded.filter((h) => h.result === "push").length,
    winPct: wins + losses ? (wins / (wins + losses)) * 100 : null,
    units: Math.round(graded.reduce((sum, h) => sum + h.units, 0) * 100) / 100,
  };
}

/* ---------------- assembling the watch list ---------------- */

export interface WatchList {
  /** Every qualifying game, newest first. */
  hits: AngleHit[];
  /** Seasons covered, newest first. */
  seasons: number[];
}

/**
 * Past seasons from nflverse; this season's finished games graded on the site's own (ESPN)
 * lines with nflverse's recorded weather; upcoming games with the kickoff forecast.
 */
/** QB-change bets from model rows (their quarterback adjustment), for one season. */
export function qbChangeHits(rows: GameModelRow[], season: number): AngleHit[] {
  const out: AngleHit[] = [];
  for (const row of rows) {
    const qb = row.qb;
    const line = homeLine(row.game);
    if (!qb || line === null || Math.abs(qb.margin) < WATCH_ANGLE_SETTINGS.qbPoints) continue;
    const changed = [qb.home, qb.away].some((s) => s?.change);
    if (!changed) continue;
    const homeSide = qb.margin > 0;
    const teamId = homeSide ? row.game.homeTeamId : row.game.awayTeamId;
    const sideLine = homeSide ? line : -line;
    const final = row.game.status === "final";
    const s = gameScore(row.game);
    const margin = final ? (homeSide ? s.home - s.away : s.away - s.home) + sideLine : null;
    const names = [qb.home, qb.away]
      .filter((x) => x?.change)
      .map(
        (x) =>
          `${x!.name}${x!.regularName ? ` for ${x!.regularName}` : ""} (${x!.points > 0 ? "+" : ""}${
            Math.round(x!.points * 10) / 10
          } pts)`,
      );
    out.push({
      angle: "qb-change",
      game: row.game,
      season,
      note: names.join(" · "),
      label: `${abbrOf(teamId)} ${lineText(sideLine)}`,
      ...settle(margin, final),
    });
  }
  return out;
}

/** The big-total-gap angle for this season's games (graded at the opening total). */
export function totalGapHits(schedule: Game[], lastSeason: Game[], season: number): AngleHit[] {
  const proj = gapProjections(schedule, lastSeason);
  const out: AngleHit[] = [];
  for (const game of schedule) {
    const open = game.odds?.totalOpen;
    const m = proj.get(game.id);
    if (open === undefined || open === null || m === undefined) continue;
    const edge = m - open;
    if (Math.abs(edge) < TOTAL_GAP.minEdge) continue;
    const over = edge > 0;
    const final = game.status === "final";
    const s = gameScore(game);
    out.push({
      angle: "total-gap",
      game,
      season,
      note: `model ${m} vs opener ${open}`,
      label: `${over ? "Over" : "Under"} ${open}`,
      ...settle(final ? (s.home + s.away - open) * (over ? 1 : -1) : null, final),
    });
  }
  return out;
}

export function buildWatchList(
  history: HistoryGame[],
  currentSeason: number,
  schedule: Game[],
  forecasts: Record<string, GameConditions | null>,
  /** Model runs (past seasons + this one) for the quarterback-change angle. */
  modelRuns: { season: number; rows: GameModelRow[] }[] = [],
): WatchList {
  const hits: AngleHit[] = modelRuns.flatMap((r) => qbChangeHits(r.rows, r.season));
  const recorded = new Map<string, GameConditions | null>();
  for (const h of history) {
    if (h.season < currentSeason) {
      const game = historyGameToGame(h);
      if (game) {
        hits.push(...angleHitsForGame(game, h.season, recordedConditions(h)));
        hits.push(...roadDogHitsForGame(game, h.season));
        hits.push(
          ...travelHitsForGame(game, h.season, {
            neutral: !!h.neutral,
            hourEt: h.kickoffEt ? Number(h.kickoffEt.split(":")[0]) : undefined,
          }),
        );
      }
    } else {
      recorded.set(`espn-${h.espnId}`, recordedConditions(h));
    }
  }
  const lastSeason = history
    .filter((h) => h.season === currentSeason - 1)
    .map(historyGameToGame)
    .filter((g): g is Game => !!g);
  hits.push(...totalGapHits(schedule, lastSeason, currentSeason));
  const pairOf = (g: Game) => [g.homeTeamId, g.awayTeamId].sort().join("|");
  const met = new Set(schedule.filter((g) => !g.playoffRound).map(pairOf));
  for (const game of schedule) {
    hits.push(...playoffHitsForGame(game, currentSeason, met.has(pairOf(game))));
    // nobody is at home in the Super Bowl
    if (game.playoffRound === "SB") continue;
    const c = game.status === "final" ? recorded.get(game.id) : forecasts[game.id];
    hits.push(...angleHitsForGame(game, currentSeason, c ?? null));
    hits.push(...roadDogHitsForGame(game, currentSeason));
    hits.push(
      ...travelHitsForGame(game, currentSeason, {
        neutral: !!getStadiumForGame(game.homeTeamId, game.venue)?.international,
        hourEt: easternHour(game.kickoffIso),
      }),
    );
  }
  hits.sort(
    (a, b) =>
      b.season - a.season ||
      b.game.week - a.game.week ||
      (b.game.kickoffIso ?? b.game.date).localeCompare(a.game.kickoffIso ?? a.game.date),
  );
  const seasons = [...new Set([currentSeason, ...history.map((h) => h.season)])].sort(
    (a, b) => b - a,
  );
  return { hits, seasons };
}

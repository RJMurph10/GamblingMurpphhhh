/**
 * College football ★ best bets: four rules that made money on past seasons they were not built
 * on (looked for on 2013–2018, confirmed on 2019–2025, closing lines, 1 unit at -110).
 *
 * - Road bounce-back: the road team against the spread after losing its last game by 28+.
 *   (Markets overreact to a blowout; home teams in the same spot don't bounce back. 28+ beat
 *   21+ on both periods: losses of 21–27 were a coin flip.)
 * - Cross-country trips: the home team against the spread when the visitor flew 2,000+ miles.
 *   (When both spread rules fire they point at opposite teams, so neither is bet.)
 * - Early-season unders: the under in weeks 1–2, when totals are set on last season's offenses.
 *   (Flat on 2013–2018, strong since 2019: kept as the newest, least proven rule.)
 * - Service academies: the under when Army, Navy and Air Force play each other (option offenses
 *   that know each other and keep the clock running).
 *
 * - Bowls (non-playoff): the colder school at a cold outdoor bowl against a warm-weather team, and fading
 *   a Group of 5 title-game loser who is the underdog (research: claude/cfb-bowls.md).
 *
 * FBS vs FBS games. Pure functions (browser- and server-safe).
 */

import { gameScore, type Game } from "@/data/shared/games";
import { CFB_CLIMATE_F, CFB_HIGH_ALTITUDE } from "@/data/cfb/cfb-climate";
import { CFB_RIVALRIES } from "@/data/cfb/cfb-rivalries";
import { cfbSeasonOf, heismanContender } from "@/data/cfb/cfb-heisman";
import { CFB_STADIUMS } from "@/data/cfb/cfb-stadiums";
import {
  isSnowy,
  isWet,
  MODEL_SETTINGS,
  NFL_CONFIG,
  runModel,
  type GameModelRow,
  type KickoffWeather,
  type ModelConfig,
  type ModelPick,
  type PriorResult,
} from "../shared/game-model";
import { homeLine } from "../shared/season-pulse";
import { OPEN_TOTAL, openTotalProjections } from "./cfb-open-total";

export type CfbRuleId =
  | "bounce"
  | "travel"
  | "early"
  | "academy"
  | "open-total"
  | "rivalry"
  | "snow-wind"
  | "heisman"
  | "bowl-cold"
  | "bowl-title-loser";

export interface CfbRule {
  id: CfbRuleId;
  title: string;
  bet: string;
  why: string;
  /** Record on the seasons the rule was found on, and on the newer ones it was tested on. */
  found: string;
  tested: string;
}

export const CFB_RULES: CfbRule[] = [
  {
    id: "bounce",
    title: "Road bounce-back",
    bet: "Road team against the spread after losing its last game by 28+",
    why: "Lines overreact to a blowout loss. Home teams in the same spot don't bounce back, so it's road teams only. Losses of 21–27 were a coin flip, so the bar is 28.",
    found: "200-165-4 · 54.8% · +16.8u (2013–18)",
    tested: "222-167-8 · 57.1% · +34.8u (2019–25)",
  },
  {
    id: "travel",
    title: "Cross-country trips",
    bet: "Home team against the spread when the visitor traveled 2,500+ miles",
    why: "Lines don't fully price a cross-country flight and a body clock 3+ hours off. Flat before 2020, when few teams flew that far; strong since conference realignment made these trips common.",
    found: "48-53-3 · 47.5% · −9.4u (2013–18)",
    tested: "42-14-2 · 75.0% · +24.2u (2020–25 at 2,500+ miles; 2,000–2,499 went 29-33-1)",
  },
  {
    id: "early",
    title: "Early-season unders",
    bet: "Under at the opening total in weeks 1–2 (bet when lines post: the edge is at the opener)",
    why: "Opening totals lean on last season's offenses, and new quarterbacks and transfers start slow. Flat before 2019, strong in the transfer-portal era. Weeks 3 and 4 don't work (47.9% and 47.6%), so it stops after week 2.",
    found: "273-250-5 · 52.2% · −1.8u (2013–18)",
    tested: "338-247-4 · 57.8% · +60.3u (2019–25; at the opener from 2020)",
  },
  {
    id: "academy",
    title: "Service academies",
    bet: "Under at the opening total when Army, Navy and Air Force play each other",
    why: "Two option offenses that know each other: long drives, few possessions, a running clock.",
    found: "16-2 · 88.9% · +12.5u (2013–18)",
    tested: "15-6 · 71.4% · +7.6u (2019–25, at the opener)",
  },
  {
    id: "rivalry",
    title: "Road team in a rivalry game",
    bet: "Road team against the spread at the opening line in a traditional rivalry game (true home/road, trip under 800 miles)",
    why: "Books give the usual home field, but in a rivalry it mostly disappears: the visitor knows the stadium, the trip is short and half the crowd may be theirs. Road teams covered 57% in rivalries vs 52% on similar short trips without one; cross-country rivalries don't show it, so they're left out. The old \"take the underdog\" saying didn't hold (50%).",
    found: "153-106-2 · 59.1% · +33.1u (2013–18, at the opener)",
    tested: "186-139-8 · 57.2% · +30.1u (2019–25, at the opener)",
  },
  {
    id: "open-total",
    title: "Model 4+ off the opening total",
    bet: "Over / under at the opening total, from week 3 (bet early: the edge is at the opener)",
    why: "A 50/50 blend of a points model and ratings built from earlier games' closing lines. The opener lags what the market has learned about each team from its recent games. Flat on 2013–17 (472-450), positive every season since 2018; unders stronger than overs.",
    found: "234-189-3 · 55.3% · +23.7u (2018–21)",
    tested: "337-248-3 · 57.6% · +58.4u (2022–25)",
  },
  {
    id: "snow-wind",
    title: "Snow + wind unders",
    bet: "Under at the opening total when the kickoff forecast has 0.1+ in of snow with 10+ mph wind or 20+ mph gusts (bet when the forecast shows it)",
    why: "Snow alone doesn't slow scoring, but snow with wind does: touchdowns fall about a third and drives shrink, while books take only ~3 pts off the total (true drop ~14). Rare: 1–2 games a season. Older seasons were weaker (2007–12: 7-5 with lines from another source), so 2007–25 is 23-9 (72%).",
    found: "9-0 · 100% · +8.2u (2013–18)",
    tested: "7-4 · 63.6% · +2.4u (2019–25)",
  },
  {
    id: "heisman",
    title: "Heisman contender's last game",
    bet: "The contender's team: team total over and the spread, in its last regular-season game (top 5 in the Heisman odds the week before; not when the opponent has one too)",
    why: "Since the 12-team playoff, a team with a Heisman contender uses its last regular-season game to build his case, playoff spot or not (Ohio State threw to Jeremiah Smith on 4th-and-13 up 38 with 1:45 left). Books price the game like any other: good teams without a contender hit their team total 50% of the time in the same games. Two picks per game. Takes the spread over the rivalry rule, which went 0-3 against a contender at home.",
    found: "21-3 · 87.5% · +16.1u (2024–25, Heisman top-10 voting; team total + spread)",
    tested: "9-1 · 90.0% (2026, pre-game odds; team total 5-0, spread 4-1)",
  },
  {
    id: "bowl-cold",
    title: "Bowl: warm-weather team at a cold site",
    bet: "In an outdoor bowl outside the warm states, the colder school against the spread when the other school's home climate is 68°F+ or 12°F+ warmer (non-playoff bowls)",
    why: "Teams from warm climates flop in cold outdoor bowls (Pinstripe, Fenway, Military, Duke's Mayo, Myrtle Beach, Idaho Potato, New Mexico, Liberty, Music City): 30-9 since 2006, as favorite (15-6) or underdog (15-3), at the open or the close. The same colder team is only 55% in warm bowls and 51% in domes, so it's the cold site. Stronger the warmer the other team's climate (≥72°F: 14-1). The ★ is the spread; the underdog's moneyline also paid (+10.6u on 18).",
    found: "10-6 · 62.5% · +3.1u (2006–17)",
    tested:
      "20-2 · 90.9% · +16.2u (2018–25; chosen on all seasons, so 2026 bowls are its first true test)",
  },
  {
    id: "bowl-title-loser",
    title: "Bowl: fade a Group of 5 title-game loser",
    bet: "Against the spread, the opponent of a Group of 5 team that lost its conference title game and is the bowl underdog (non-playoff bowls; bet when lines post)",
    why: "Group of 5 title-game losers often lose their coach to a bigger job in December, plus transfers and opt-outs, and show up deflated as an underdog. Other Group of 5 underdogs off a loss are 31-31 and Power-conference title losers 4-8-2, so it's this spot only. Better at the opener (19-3) than the close (19-5).",
    found: "4-3 · 57.1% · +0.6u (2013–17)",
    tested:
      "11-2 · 84.6% · +8.0u (2018–25, games the cold-site rule doesn't take; on its own 15-2. Chosen on all seasons, so 2026 bowls are its first true test)",
  },
];

/** Snow + wind ★: snow during the game (in), and wind (mph) or gusts (mph). Open-Meteo units, as researched. */
export const SNOW_WIND = { snowIn: 0.1, wind: 9.2, gust: 20 };

/** True when the saved kickoff weather is snow with wind. */
export function isSnowWind(w: Game["kickoffWx"] | undefined): boolean {
  return (
    !!w && w.snowIn >= SNOW_WIND.snowIn && (w.wind >= SNOW_WIND.wind || w.gust >= SNOW_WIND.gust)
  );
}

/** Army, Navy, Air Force (ESPN team ids). */
export const ACADEMY_IDS = new Set(["cfb-349", "cfb-2426", "cfb-2005"]);
export const BOUNCE_LOSS_MARGIN = 28;
export const EARLY_LAST_WEEK = 2;
// 2,500 (was 2,000): trips of 2,000–2,499 miles were a coin flip (2020–25 29-33-1, 2026 7-10); 2,500+ won
// every season 2020–26 (claude/cfb-best-bets-2026-review.md)
export const TRAVEL_MILES = 2500;

/** Rivalry rule: only trips under this (cross-country rivalries didn't show the road edge). */
export const RIVALRY_MAX_MILES = 800;
const RIVALRY_KEYS = new Set(CFB_RIVALRIES.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));

/** True for a traditional rivalry (src/data/cfb/cfb-rivalries.ts), either team at home. */
export function isRivalry(homeTeamId: string, awayTeamId: string): boolean {
  const a = Number(homeTeamId.replace(/^cfb-/, ""));
  const b = Number(awayTeamId.replace(/^cfb-/, ""));
  return RIVALRY_KEYS.has(a < b ? `${a}-${b}` : `${b}-${a}`);
}

const stadiumOf = (teamId: string) => CFB_STADIUMS[Number(teamId.replace(/^cfb-/, ""))];

/** Miles between two teams' home stadiums (null when either isn't an FBS team on file). */
export function tripMiles(fromTeamId: string, toTeamId: string): number | null {
  const a = stadiumOf(fromTeamId);
  const b = stadiumOf(toTeamId);
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

export type PickResult = "win" | "loss" | "push" | "pending";

export interface CfbPick {
  game: Game;
  rule: CfbRuleId;
  market: "spread" | "total" | "team-total";
  side: "home" | "away" | "under" | "over";
  /**
   * The picked team's spread (+7.5 = getting 7.5), the total, or the team's points total (its share of
   * the spread and total; team totals always go over).
   */
  line: number;
  result: PickResult;
  /** Units at -110 (0 while pending). */
  units: number;
  /** Bounce-back: the loss behind the pick. */
  lastLoss?: { gameId: string; margin: number };
  /** Cross-country: how far the visitor traveled. */
  miles?: number;
  /** Opening total rule: the model's projected total. */
  model?: number;
  /** Heisman rule: the contender. */
  heisman?: string;
  /** Rivalry rule: the road team's opening spread, and points the line has moved its way since. */
  open?: number;
  moved?: number;
  /** Bowl rules: both bowl rules pointed at this team. */
  both?: boolean;
}

const WIN_UNITS = 100 / 110;

function grade(diff: number | null): { result: PickResult; units: number } {
  if (diff === null) return { result: "pending", units: 0 };
  if (diff > 0) return { result: "win", units: WIN_UNITS };
  if (diff < 0) return { result: "loss", units: -1 };
  return { result: "push", units: 0 };
}

const kickoff = (g: Game) => (g.kickoffIso ? Date.parse(g.kickoffIso) : 0);

/** Each team's games in kickoff order. */
function gamesByTeam(games: Game[]) {
  const map = new Map<string, Game[]>();
  for (const g of games) {
    for (const id of [g.homeTeamId, g.awayTeamId]) map.set(id, [...(map.get(id) ?? []), g]);
  }
  for (const list of map.values()) list.sort((a, b) => kickoff(a) - kickoff(b));
  return map;
}

/**
 * How far a rivalry road team's line has moved its way since the open (positive: more points, the
 * home team took money). Rivalry road teams covered 88-49 (64.2%) at the close when it moved 0.5+
 * toward the home team, 2013–25, steady in every era (claude/cfb-rivalries.md).
 */
function rivalryMove(g: Game, roadLine: number): { open?: number; moved?: number } {
  const homeOpen = g.odds?.homeSpreadOpen;
  if (homeOpen === undefined) return {};
  const open = -homeOpen;
  return { open, moved: Math.round((roadLine - open) * 10) / 10 };
}

/** A move of this many points toward the home team marks the rivalry rule's best spot. */
export const RIVALRY_STEAM = 0.5;

/**
 * Bowl ★ rules (research: claude/cfb-bowls.md; 533 bowl and playoff games 2006–25, consensus closing lines).
 * Cold site: an outdoor bowl outside these states (and Puerto Rico / abroad, which are skipped).
 */
export const BOWL_COLD = { warmF: 68, gapF: 12 } as const;
const WARM_STATES = new Set([
  "FL",
  "TX",
  "AZ",
  "CA",
  "LA",
  "AL",
  "MS",
  "HI",
  "PR",
  "FLORIDA",
  "TEXAS",
  "ARIZONA",
  "CALIFORNIA",
  "LOUISIANA",
  "ALABAMA",
  "MISSISSIPPI",
  "HAWAII",
  "PUERTO RICO",
]);
const US_STATES = new Set(
  (
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND " +
    "OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY"
  ).split(" "),
);
const STATE_NAMES: Record<string, string> = {
  idaho: "ID",
  "new mexico": "NM",
  "new york": "NY",
  massachusetts: "MA",
  maryland: "MD",
  "district of columbia": "DC",
  "north carolina": "NC",
  "south carolina": "SC",
  tennessee: "TN",
  nevada: "NV",
  georgia: "GA",
  virginia: "VA",
  pennsylvania: "PA",
  ohio: "OH",
  michigan: "MI",
  indiana: "IN",
  minnesota: "MN",
  missouri: "MO",
  oklahoma: "OK",
  kentucky: "KY",
  utah: "UT",
  colorado: "CO",
  oregon: "OR",
  washington: "WA",
  montana: "MT",
  "north dakota": "ND",
};
/** Bowl stadiums with a roof (and any venue named a dome). */
const DOME_VENUE =
  /dome|superdome|state farm stadium|at&t stadium|nrg stadium|mercedes-benz stadium|ford field|allegiant|lucas oil|tropicana|ford center|sofi stadium|u\.s\. bank|caesars|chase field|lumen|indoor/i;

/** True for an outdoor bowl in a cold or mild US state (not FL/TX/AZ/CA/LA/AL/MS/HI/PR, not a dome). */
export function coldBowlSite(g: Pick<Game, "venue" | "location">): boolean {
  if (DOME_VENUE.test(g.venue ?? "")) return false;
  const region =
    String(g.location ?? "")
      .split(",")
      .pop()
      ?.trim() ?? "";
  const up = region.toUpperCase();
  const code = US_STATES.has(up) ? up : STATE_NAMES[region.toLowerCase()];
  if (!code) return false; // unknown, abroad or Puerto Rico
  return !WARM_STATES.has(code);
}

const climateOf = (teamId: string) => CFB_CLIMATE_F[Number(teamId.replace(/^cfb-/, ""))];

/** The colder school when its opponent is a warm-weather school (≥68°F, or 12°F+ warmer). */
export function coldBowlSide(g: Game): "home" | "away" | null {
  if (!coldBowlSite(g)) return null;
  const home = climateOf(g.homeTeamId);
  const away = climateOf(g.awayTeamId);
  if (home === undefined || away === undefined || home === away) return null;
  const [cold, warm, side] =
    home < away ? [home, away, "home" as const] : [away, home, "away" as const];
  return warm >= BOWL_COLD.warmF || warm - cold >= BOWL_COLD.gapF ? side : null;
}

/**
 * Starting QBs matter in bowls (opt-outs, portal, injuries): a team without the QB who started its last game
 * covered 40-56 (42%) in non-playoff bowls 2014–25, even after the line moved ~2 points its way. Both bowl
 * rules did best when the other team's starter was out (cold site 11-1, title-loser fade 6-1). Not automated:
 * the note asks to check.
 */
export const BOWL_QB_NOTE =
  "check both starting QBs: pass if ours is out, best when theirs is (teams without their starter covered 42%)";

/** Power conferences (and Notre Dame); everyone else counts as Group of 5. */
const POWER_CONF = /^(sec|big ten|b1g|big 12|big twelve|acc|atlantic coast|southeastern)/i;
const NOTRE_DAME = "cfb-87";

const isPlayoff = (g: Game) =>
  /playoff|cfp|national championship|semifinal|quarterfinal|first round/i.test(g.note ?? "");

/**
 * First season the Heisman rule counts. 2026 is in: every rule is re-graded over the whole season the way
 * the NFL and NBA ones are (the 2026 contenders are from the odds the week before rivalry week).
 */
export const HEISMAN_FROM = 2026;

/**
 * The side with a Heisman contender in its last regular-season game, when only one side has one
 * (two contenders cancel out: Georgia–Georgia Tech 2025 finished 16-9). Not academy games.
 */
function heismanSide(
  g: Game,
  lastRegular: Map<string, string>,
  academy: boolean,
): { side: "home" | "away"; player: string } | null {
  if (academy || g.postseason || /championship/i.test(g.note ?? "")) return null;
  const season = cfbSeasonOf(g.kickoffIso);
  if (season === null || season < HEISMAN_FROM) return null;
  const home = heismanContender(g.homeTeamId, season);
  const away = heismanContender(g.awayTeamId, season);
  if (home && !away && lastRegular.get(g.homeTeamId) === g.id)
    return { side: "home", player: home.player };
  if (away && !home && lastRegular.get(g.awayTeamId) === g.id)
    return { side: "away", player: away.player };
  return null;
}

/** Every ★ best bet in a schedule (finished games graded, upcoming ones pending). */
export function cfbBestBets(games: Game[], priorSeason: PriorResult[] = []): CfbPick[] {
  const byTeam = gamesByTeam(games);
  const picks: CfbPick[] = [];
  const projected = openTotalProjections(games, priorSeason);
  // each team's last regular-season game (title games carry "Championship" in their note)
  const lastRegular = new Map<string, string>();
  for (const [team, list] of byTeam) {
    const reg = list.filter((x) => !x.postseason && !/championship/i.test(x.note ?? ""));
    if (reg.length) lastRegular.set(team, reg[reg.length - 1].id);
  }
  for (const g of games) {
    if (g.fcs) continue;
    // Bowls get only the bowl rules (the regular-season rules weren't tested on bowls).
    if (g.postseason) {
      picks.push(...bowlPicks(g, byTeam));
      continue;
    }
    const final = g.status === "final";
    const s = final ? gameScore(g) : null;
    const academy = ACADEMY_IDS.has(g.homeTeamId) && ACADEMY_IDS.has(g.awayTeamId);

    // Totals: academy games first, so one game never gets two unders.
    if (g.total && g.total > 0 && (academy || g.week <= EARLY_LAST_WEEK)) {
      // early and academy unders at the opening total (when there is one): early +37.0u vs +23.7u at the
      // close 2022–25; academies +20.2u vs +19.3u 2013–25
      const line = g.odds?.totalOpen && g.odds.totalOpen > 0 ? g.odds.totalOpen : g.total;
      picks.push({
        game: g,
        rule: academy ? "academy" : "early",
        market: "total",
        side: "under",
        line,
        ...grade(s ? line - (s.home + s.away) : null),
      });
    } else if (isSnowWind(g.kickoffWx) && (g.odds?.totalOpen || g.total)) {
      // snow + wind: under at the opener (the current total when no opener); takes the game's total
      // slot ahead of the model, so a game never gets two total picks
      const line = g.odds?.totalOpen && g.odds.totalOpen > 0 ? g.odds.totalOpen : g.total!;
      picks.push({
        game: g,
        rule: "snow-wind",
        market: "total",
        side: "under",
        line,
        ...grade(s ? line - (s.home + s.away) : null),
      });
    } else {
      // the model 4+ points off the opening total (from week 3), graded at the opener
      const open = g.odds?.totalOpen;
      const m = projected.get(g.id);
      if (
        open !== undefined &&
        open > 0 &&
        m !== undefined &&
        Math.abs(m - open) >= OPEN_TOTAL.minEdge
      ) {
        const over = m > open;
        picks.push({
          game: g,
          rule: "open-total",
          market: "total",
          side: over ? "over" : "under",
          line: open,
          model: m,
          ...grade(s ? (s.home + s.away - open) * (over ? 1 : -1) : null),
        });
      }
    }

    // Spreads: the Heisman contender's team in its last regular-season game first (it also gets a
    // team-total over); then the road team in a rivalry game (same side as bounce-back, and a rivalry
    // trip is never cross-country); otherwise the road team after a blowout loss, or the home team
    // against a cross-country visitor. When those two fire they point at opposite teams, so neither
    // is bet.
    const home = homeLine(g);
    if (home === null) continue;
    // Heisman and rivalry picks are bet and graded at the opening line (the market moves toward them:
    // rivalry +63.2u at the opener vs +58.7u at the close, 2013–25); bounce-back and travel stay at the
    // close (their lines move toward the pick later, so they're bet near kickoff)
    const homeOpen =
      g.odds?.homeSpreadOpen !== undefined && g.odds.homeSpreadOpen !== null
        ? g.odds.homeSpreadOpen
        : home;
    const totalOpen = g.odds?.totalOpen && g.odds.totalOpen > 0 ? g.odds.totalOpen : g.total;
    const heisman = heismanSide(g, lastRegular, academy);
    if (heisman) {
      const { side, player } = heisman;
      const spread = side === "home" ? homeOpen : -homeOpen;
      if (totalOpen && totalOpen > 0) {
        const teamTotal = Math.round(((totalOpen - spread) / 2) * 100) / 100;
        picks.push({
          game: g,
          rule: "heisman",
          market: "team-total",
          side,
          line: teamTotal,
          heisman: player,
          ...grade(s ? (side === "home" ? s.home : s.away) - teamTotal : null),
        });
      }
      picks.push({
        game: g,
        rule: "heisman",
        market: "spread",
        side,
        line: spread,
        heisman: player,
        ...grade(s ? (side === "home" ? s.home - s.away : s.away - s.home) + spread : null),
      });
      continue;
    }
    if (!g.neutralSite && isRivalry(g.homeTeamId, g.awayTeamId)) {
      const trip = tripMiles(g.awayTeamId, g.homeTeamId);
      if (trip !== null && trip < RIVALRY_MAX_MILES) {
        picks.push({
          game: g,
          rule: "rivalry",
          market: "spread",
          side: "away",
          line: -homeOpen,
          miles: Math.round(trip),
          // how far the line has moved toward the home team since it opened (the add-on signal)
          ...rivalryMove(g, -home),
          ...grade(s ? s.away - s.home - homeOpen : null),
        });
        continue;
      }
    }
    const list = byTeam.get(g.awayTeamId) ?? [];
    const before = list.filter((x) => x !== g && kickoff(x) < kickoff(g));
    const prev = before[before.length - 1];
    let margin: number | null = null;
    if (prev && prev.status === "final") {
      const ps = gameScore(prev);
      margin = prev.homeTeamId === g.awayTeamId ? ps.home - ps.away : ps.away - ps.home;
    }
    const bounce = margin !== null && margin <= -BOUNCE_LOSS_MARGIN;
    const miles = g.neutralSite ? null : tripMiles(g.awayTeamId, g.homeTeamId);
    const travel = miles !== null && miles >= TRAVEL_MILES;
    if (bounce === travel) continue;
    if (bounce) {
      picks.push({
        game: g,
        rule: "bounce",
        market: "spread",
        side: "away",
        line: -home,
        lastLoss: { gameId: prev!.id, margin: margin! },
        ...grade(s ? s.away - s.home - home : null),
      });
    } else {
      picks.push({
        game: g,
        rule: "travel",
        market: "spread",
        side: "home",
        line: home,
        miles: Math.round(miles!),
        ...grade(s ? s.home - s.away + home : null),
      });
    }
  }
  return picks.sort((a, b) => kickoff(a.game) - kickoff(b.game));
}

/** A team's conference short name, from the teams the game carries (college teams travel with it). */
function conferenceOf(g: Game, teamId: string): string | undefined {
  return g.teamRefs?.find((t) => t.id === teamId)?.conference;
}

/** The team's last game before this one, when it was a conference title game it lost. */
function lostTitleGame(g: Game, teamId: string, byTeam: Map<string, Game[]>): boolean {
  const before = (byTeam.get(teamId) ?? []).filter((x) => x !== g && kickoff(x) < kickoff(g));
  const prev = before[before.length - 1];
  if (!prev || prev.postseason || prev.status !== "final" || !/championship/i.test(prev.note ?? ""))
    return false;
  const s = gameScore(prev);
  const margin = prev.homeTeamId === teamId ? s.home - s.away : s.away - s.home;
  return margin < 0;
}

/**
 * Bowl ★ picks (non-playoff bowls): the colder school at a cold outdoor site, and the opponent of a
 * Group of 5 title-game loser who is the underdog. When the two point at different teams, neither is bet;
 * when they agree, one pick carries both reasons.
 */
export function bowlPicks(g: Game, byTeam: Map<string, Game[]> = new Map()): CfbPick[] {
  if (isPlayoff(g)) return [];
  const home = homeLine(g);
  if (home === null) return [];
  const cold = coldBowlSide(g);
  let fade: "home" | "away" | null = null;
  for (const [side, teamId, line] of [
    ["home", g.homeTeamId, home],
    ["away", g.awayTeamId, -home],
  ] as const) {
    const conf = conferenceOf(g, teamId);
    const g5 = teamId !== NOTRE_DAME && conf !== undefined && !POWER_CONF.test(conf);
    if (g5 && line > 0 && lostTitleGame(g, teamId, byTeam))
      fade = side === "home" ? "away" : "home";
  }
  if (cold && fade && cold !== fade) return [];
  const side = cold ?? fade;
  if (!side) return [];
  const s = g.status === "final" ? gameScore(g) : null;
  const line = side === "home" ? home : -home;
  return [
    {
      game: g,
      rule: cold ? "bowl-cold" : "bowl-title-loser",
      market: "spread",
      side,
      line,
      both: !!(cold && fade),
      ...grade(s ? (side === "home" ? s.home - s.away : s.away - s.home) + line : null),
    },
  ];
}

export interface CfbRecord {
  wins: number;
  losses: number;
  pushes: number;
  units: number;
  winPct: number | null;
}

export function cfbRecord(picks: { result: PickResult; units: number }[]): CfbRecord {
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  let units = 0;
  for (const p of picks) {
    if (p.result === "win") wins++;
    else if (p.result === "loss") losses++;
    else if (p.result === "push") pushes++;
    units += p.units;
  }
  return {
    wins,
    losses,
    pushes,
    units: Math.round(units * 100) / 100,
    winPct: wins + losses ? (wins / (wins + losses)) * 100 : null,
  };
}

/** A record from [wins, losses, pushes] at -110. */
export function recordFromCounts([w, l, p]: [number, number, number]): CfbRecord {
  return {
    wins: w,
    losses: l,
    pushes: p,
    units: Math.round((w * WIN_UNITS - l) * 100) / 100,
    winPct: w + l ? (w / (w + l)) * 100 : null,
  };
}

export function addRecords(records: CfbRecord[]): CfbRecord {
  const w = records.reduce((s, r) => s + r.wins, 0);
  const l = records.reduce((s, r) => s + r.losses, 0);
  const p = records.reduce((s, r) => s + r.pushes, 0);
  return recordFromCounts([w, l, p]);
}

export const recordText = (r: CfbRecord) =>
  `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""}`;

/* ---------------- watch list (tracked, not bet) ---------------- */

export type CfbWatchId =
  "late" | "eastlate" | "weather" | "wmu-calm" | "under60" | "under65" | "tz3";

export interface CfbWatchAngle {
  id: CfbWatchId;
  title: string;
  bet: string;
  why: string;
  found?: string;
  tested?: string;
  /** First season on file and last "found" season, when not the default 2009 / 2017 split. */
  firstYear?: number;
  splitYear?: number;
}

export const CFB_WATCH: CfbWatchAngle[] = [
  {
    id: "late",
    title: "Late-night unders",
    bet: "Under when kickoff is 10 pm ET or later",
    why: "Flat before 2018, strong since. Needs to keep winning on new games before it's bet.",
    found: "191-175 · 52.2% · −1.4u (2009–17)",
    tested: "199-149 · 57.2% · +31.9u (2018–25)",
  },
  {
    id: "eastlate",
    title: "East team out west, late",
    bet: "Home team when the visitor is 2+ time zones east and kicks off at 9 pm or later on its own clock",
    why: "Flat before 2018, strong since, and only about 10–20 games a year.",
    found: "24-22 · 52.2% · −0.2u (2009–17)",
    tested: "44-26 · 62.9% · +14.0u (2018–25)",
  },
  {
    id: "weather",
    title: "Weather unders at the opener",
    bet: "Under at the opening total when the forecast has 16+ mph wind, or rain or snow with 10+ mph wind or 20+ mph gusts (bet early: the total drops ~1.4 pts by kickoff)",
    why: "Plain wind faded in college, but strong wind and wet + windy games still beat the opener every era (62% / 56% / 56%); at the close the edge is gone since 2022. Snow + wind went 13-3. Graded from the kickoff forecast.",
    found: "227-142-4 · 61.5% · +64.4u (2013–17)",
    tested: "298-236-2 · 55.8% · +34.9u (2018–25)",
    firstYear: 2013,
    splitYear: 2017,
  },
  {
    id: "wmu-calm",
    title: "Calm day at Western Michigan → over",
    bet: "Over in Western Michigan home games with no wind, gusts or rain in the forecast",
    why: "Waldo Stadium sits sunken on a hill: windy or wet home games went 24-10 under, calm ones 22-3 over (graded at the opener), the same two-sided pattern as the Eagles' Linc. Found by scanning 67 stadiums; 2-4 games a year.",
    found: "8-0 · 100% · +7.3u (2013–17)",
    tested: "14-3 · 82.4% · +9.7u (2018–25)",
    firstYear: 2013,
    splitYear: 2017,
  },
  {
    id: "under60",
    title: "High-total unders (60+)",
    bet: "Under when the total is 60 or higher",
    why: "Shootout totals attract over money. Winning in 12 of 13 seasons, but it only just missed the bar on the first six. Overlaps with early-season unders. Tracked on new games first.",
    found: "728-661-23 · 52.4% · +0.8u (2013–18)",
    tested: "601-498-18 · 54.7% · +48.4u (2019–25)",
    firstYear: 2013,
    splitYear: 2018,
  },
  {
    id: "under65",
    title: "Very high totals (65+)",
    bet: "Under when the total is 65 or higher",
    why: "The stricter version of the 60+ unders: fewer games, a bigger edge on new seasons. Fewer than 30 a year lately.",
    found: "384-342-14 · 52.9% · +7.1u (2013–18)",
    tested: "257-202-7 · 56.0% · +31.6u (2019–25)",
    firstYear: 2013,
    splitYear: 2018,
  },
  {
    id: "tz3",
    title: "3+ time zones from home",
    bet: "Home team against the spread when the visitor's home is 3+ time zones away",
    why: "Steady on both periods but small. Possibly a better measure of travel than miles.",
    found: "70-59-5 · 54.3% · +4.6u (2013–18)",
    tested: "95-82-3 · 53.7% · +4.4u (2019–25)",
    firstYear: 2013,
    splitYear: 2018,
  },
];

/** Hour of the day (0–23) at a time zone. */
function hourIn(iso: string, timeZone: string): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" })
    .formatToParts(new Date(iso))
    .find((p) => p.type === "hour")?.value;
  return Number(h ?? 0);
}

/** UTC offset in hours of a time zone at an instant. */
function offsetIn(iso: string, timeZone: string): number {
  const d = new Date(iso);
  const local = new Date(d.toLocaleString("en-US", { timeZone }));
  const utc = new Date(d.toLocaleString("en-US", { timeZone: "UTC" }));
  return Math.round((local.getTime() - utc.getTime()) / 3_600_000);
}

export interface CfbWatchHit {
  game: Game;
  angle: CfbWatchId;
  market: "spread" | "total";
  side: "home" | "under" | "over";
  line: number;
  result: PickResult;
  units: number;
  /** Weather angles: what the kickoff forecast says ("18 mph · rain"). */
  weather?: string;
}

/** Weather unders: 16+ mph, or rain / snow with 10+ mph or 20+ mph gusts (forecast). */
export function weatherUnder(w: KickoffWeather | null | undefined): boolean {
  if (!w || !w.outdoor || w.wind === null) return false;
  const windy = w.wind >= 10 || (w.gustMph ?? 0) >= 20;
  return w.wind >= 16 || ((isWet(w) || isSnowy(w)) && windy);
}

/** Calm, dry forecast: under 10 mph, gusts under 20, no rain or snow. */
export const calmDry = (w: KickoffWeather | null | undefined) =>
  !!w &&
  w.outdoor &&
  w.wind !== null &&
  w.wind < 10 &&
  (w.gustMph ?? 0) < 20 &&
  !isWet(w) &&
  !isSnowy(w);

const WMU = "cfb-2711";

/** "18 mph · gusts 27 · rain" from a forecast. */
function weatherText(w: KickoffWeather): string {
  return [
    w.wind !== null ? `${Math.round(w.wind)} mph` : null,
    w.gustMph ? `gusts ${w.gustMph}` : null,
    isSnowy(w)
      ? `snow ${w.snowIn} in`
      : isWet(w)
        ? w.precipIn
          ? `rain ${w.precipIn} in`
          : "rain"
        : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Watch-list games in a schedule. The weather angles need kickoff forecasts (game id → conditions),
 * so only games with a forecast appear; they aren't graded from history.
 */
export function cfbWatchHits(
  games: Game[],
  weatherByGame: Record<string, KickoffWeather | null> = {},
) {
  const hits: CfbWatchHit[] = [];
  for (const g of games) {
    if (g.fcs || g.postseason || !g.kickoffIso) continue;
    const s = g.status === "final" ? gameScore(g) : null;
    if (g.total && g.total > 0) {
      const under = grade(s ? g.total - (s.home + s.away) : null);
      const et = hourIn(g.kickoffIso, "America/New_York");
      if (et >= 22 || et < 4)
        hits.push({
          game: g,
          angle: "late",
          market: "total",
          side: "under",
          line: g.total,
          ...under,
        });
      if (g.total >= 60)
        hits.push({
          game: g,
          angle: "under60",
          market: "total",
          side: "under",
          line: g.total,
          ...under,
        });
      if (g.total >= 65)
        hits.push({
          game: g,
          angle: "under65",
          market: "total",
          side: "under",
          line: g.total,
          ...under,
        });
      const w = weatherByGame[g.id];
      // graded at the opener: the edge is gone by kickoff
      const open = g.odds?.totalOpen && g.odds.totalOpen > 0 ? g.odds.totalOpen : g.total;
      if (w && weatherUnder(w))
        hits.push({
          game: g,
          angle: "weather",
          market: "total",
          side: "under",
          line: open,
          weather:
            weatherText(w) +
            (g.homeTeamId === WMU && !g.neutralSite
              ? " · Western Michigan: windy/wet unders 24-10"
              : ""),
          ...grade(s ? open - (s.home + s.away) : null),
        });
      if (w && g.homeTeamId === WMU && !g.neutralSite && calmDry(w))
        hits.push({
          game: g,
          angle: "wmu-calm",
          market: "total",
          side: "over",
          line: open,
          weather: weatherText(w),
          ...grade(s ? s.home + s.away - open : null),
        });
    }
    const home = homeLine(g);
    const away = stadiumOf(g.awayTeamId);
    const venue = stadiumOf(g.homeTeamId);
    if (home === null || !away || !venue || g.neutralSite) continue;
    const zones = offsetIn(g.kickoffIso, away[2]) - offsetIn(g.kickoffIso, venue[2]);
    const clock = hourIn(g.kickoffIso, away[2]);
    if (Math.abs(zones) >= 3)
      hits.push({
        game: g,
        angle: "tz3",
        market: "spread",
        side: "home",
        line: home,
        ...grade(s ? s.home - s.away + home : null),
      });
    if (zones >= 2 && (clock >= 21 || clock < 4))
      hits.push({
        game: g,
        angle: "eastlate",
        market: "spread",
        side: "home",
        line: home,
        ...grade(s ? s.home - s.away + home : null),
      });
  }
  return hits.sort((a, b) => kickoff(a.game) - kickoff(b.game));
}

/* ---------------- climate / altitude home edge ---------------- */

/**
 * Cold-climate (Oct–Nov home kickoffs ≤ 50°F) or 4,000+ ft home teams vs visitors from warm climates
 * (≥ 62°F): home teams beat the closing spread 172-138 (55.5%, all home teams 49.1%) in 2013–25,
 * about 2 points beyond the line, nearly 4 in November (48-29). Mostly the altitude schools (Utah,
 * BYU, Colorado, Utah State). Research: claude/cfb-weather.md.
 */
export const CLIMATE_EDGE = { coldF: 50, warmF: 62, points: 2, november: 3 } as const;

export function climateHomeEdge(g: Game): number {
  if (g.neutralSite || g.fcs) return 0;
  const home = Number(g.homeTeamId.replace(/^cfb-/, ""));
  const away = Number(g.awayTeamId.replace(/^cfb-/, ""));
  const homeF = CFB_CLIMATE_F[home];
  const awayF = CFB_CLIMATE_F[away];
  const cold = CFB_HIGH_ALTITUDE.has(home) || (homeF !== undefined && homeF <= CLIMATE_EDGE.coldF);
  if (!cold || awayF === undefined || awayF < CLIMATE_EDGE.warmF) return 0;
  const month = g.kickoffIso ? new Date(g.kickoffIso).getUTCMonth() : -1;
  return month === 10 ? CLIMATE_EDGE.november : CLIMATE_EDGE.points;
}

/** Outdoor FBS home stadium location for a weather forecast (null for domes / unknown). */
export function outdoorStadium(teamId: string): { lat: number; lon: number } | null {
  const st = stadiumOf(teamId);
  return st && !st[3] ? { lat: st[0], lon: st[1] } : null;
}

/* ---------------- every-game model (same engine as the NFL) ---------------- */

/** Explains a college ★ best bet under its game's picks. */
function ruleNote(p: CfbPick): string {
  if (p.rule === "bounce" && p.lastLoss)
    return `Road bounce-back · lost by ${Math.abs(p.lastLoss.margin)} last game`;
  if (p.rule === "rivalry") {
    const trip = `Rivalry game · road team${p.miles ? ` (${p.miles} mi trip)` : ""}`;
    if (p.moved !== undefined && p.moved >= RIVALRY_STEAM)
      return `${trip} · line moved ${p.moved} toward the home team since it opened: the best spot (64% since 2013), add at this number`;
    return `${trip} · bet at the opener, add if the home team takes money`;
  }
  if (p.rule === "travel" && p.miles)
    return `Cross-country trip · visitor traveled ${p.miles.toLocaleString()} mi`;
  if (p.rule === "early")
    return `Early-season under (weeks 1–2) · opening total ${p.line} · bet at the opener`;
  if (p.rule === "open-total")
    return `Model ${p.model} vs opening total ${p.line} · bet at the opener`;
  if (p.rule === "snow-wind") return "Snow + wind under · bet when the forecast shows it";
  if (p.rule === "heisman")
    return `Heisman contender's last game · ${p.heisman ?? ""} · team total over and the spread`;
  if (p.rule === "bowl-cold")
    return `Bowl at a cold outdoor site · the colder school vs a warm-weather team${p.both ? " · also fades a Group of 5 title-game loser" : ""}${p.line > 0 ? " · underdog: the moneyline also paid" : ""} · ${BOWL_QB_NOTE}`;
  if (p.rule === "bowl-title-loser")
    return `Bowl · fade a Group of 5 team that lost its conference title game and is the underdog · bet when lines post · ${BOWL_QB_NOTE}`;
  return "Service academies under";
}

/**
 * College settings for the every-game model. Each change was measured in the model lab on this
 * season's games (margin miss: old 15.76, market 11.88):
 * - 28-point margin cap and a 25% weight on FCS games: 13.67. Keeps one 70-0 blowout over an
 *   FCS team from rewriting a rating. KEPT.
 * - Last season's results as a starting point: 13.79. KEPT.
 * - College constants (margin SD 17, home field 2.5, neutral sites): 15.92, no better. LEFT OFF
 *   (NFL values stay).
 * - Closing lines of finished games as extra rating evidence: added after those lab results; the
 *   lab shows whether it earns its place. If it isn't green there, set marketWeight to 0.
 */
export const CFB_CONFIG: ModelConfig = {
  ...NFL_CONFIG,
  marginCap: 28,
  fcsWeight: 0.25,
  marketWeight: 1,
};

/**
 * The NFL game model run on the college season: team ratings from this season's scores, anchored
 * to the betting line, a call on every game (winner, spread side, over/under), with the college
 * ★ best-bet rules in place of the NFL ones. Bowls get every-game calls and only the bowl ★ rules.
 */
export function runCfbModel(
  games: Game[],
  /** Last season's FBS results, so ratings start the year from last year's teams. */
  priorSeason: PriorResult[] = [],
  cfg: ModelConfig = CFB_CONFIG,
): GameModelRow[] {
  const rows = runModel(games, priorSeason, [], undefined, undefined, undefined, false, {
    ...cfg,
    homeAdjust: cfg.homeAdjust ?? climateHomeEdge,
  });
  const byGame = new Map<string, CfbPick[]>();
  for (const p of cfbBestBets(games, priorSeason))
    byGame.set(p.game.id, [...(byGame.get(p.game.id) ?? []), p]);
  for (const row of rows) {
    const bets = byGame.get(row.game.id);
    if (!bets) continue;
    for (const bet of bets) {
      const market = bet.market;
      const pick: ModelPick = {
        gameId: row.game.id,
        week: row.game.week,
        market,
        side: bet.side,
        line: bet.line,
        odds: MODEL_SETTINGS.defaultPrice,
        best: true,
        reason: bet.rule,
        edge: row.predictions.find((x) => x.market === market)?.edge ?? 0,
        result: bet.result,
        units: bet.units,
      };
      // The rule decides the side; it replaces the model's lean on that market.
      row.predictions = [...row.predictions.filter((x) => x.market !== market), pick];
    }
    const order: Record<string, number> = { spread: 0, total: 1, "team-total": 2, moneyline: 3 };
    row.predictions.sort((a, b) => order[a.market] - order[b.market]);
    row.picks = row.predictions.filter((x) => x.best);
    // one note per rule (the Heisman rule makes two picks)
    row.ruleNotes = [...new Set(bets.map(ruleNote))];
    // Early-season games have no ratings yet, but the ★ still stands.
    if (row.skipped) row.skipped = undefined;
  }
  return rows;
}

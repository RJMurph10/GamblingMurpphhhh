/**
 * PLL Fantasy points for every player and game, from the owner's box scores and the PLL's own scoring table (its
 * Scoring page, regular season; claude/pll-fantasy-scoring.md). Past seasons are scored with the same table.
 */
import { pllPlayers, type PllPlayerGame, type PllStatLine } from "./player-stats";
import { pllScheduledGame, pllWeekOf } from "./schedule";

/** 1-point and 2-point goals against: scores against count a 2-pointer twice, goals against once. */
const against = (s: PllStatLine): [number, number] => {
  const scores = s.SA ?? 0;
  const goals = s.GA ?? scores;
  return [2 * goals - scores, scores - goals];
};

export const FANTASY_SCORING = [
  { label: "1-point goal", short: "G", points: 10, count: (s: PllStatLine) => s.G1 },
  { label: "2-point goal", short: "2PG", points: 20, count: (s: PllStatLine) => s.G2 },
  { label: "Assist", short: "A", points: 10, count: (s: PllStatLine) => s.A },
  { label: "Caused turnover", short: "CT", points: 10, count: (s: PllStatLine) => s.CT ?? 0 },
  { label: "Ground ball", short: "GB", points: 1, count: (s: PllStatLine) => s.GB },
  { label: "Turnover", short: "TO", points: -3, count: (s: PllStatLine) => s.TO ?? 0 },
  { label: "Save", short: "SV", points: 3, count: (s: PllStatLine) => s.Sv ?? 0 },
  {
    label: "1-point goal against",
    short: "GA",
    points: -1,
    count: (s: PllStatLine) => against(s)[0],
  },
  // the PLL's page says −2, but its app takes 3 in all 36 goalie games checked (2026)
  {
    label: "2-point goal against",
    short: "2PGA",
    points: -3,
    count: (s: PllStatLine) => against(s)[1],
  },
  { label: "Faceoff won", short: "FOW", points: 0.8, count: (s: PllStatLine) => s.FOW ?? 0 },
  {
    label: "Faceoff lost",
    short: "FOL",
    points: -0.5,
    count: (s: PllStatLine) => (s.FOT ?? 0) - (s.FOW ?? 0),
  },
] as const;

/** A caused turnover. */
export const CT_POINTS = 10;

/** +5 each. The goals bonus counts goals, so a 2-pointer is one. */
export const FANTASY_BONUS = 5;
export const FANTASY_BONUSES = [
  { label: "3+ goals", hit: (s: PllStatLine) => s.G1 + s.G2 >= 3 },
  { label: "3+ assists", hit: (s: PllStatLine) => s.A >= 3 },
  { label: "3+ caused turnovers", hit: (s: PllStatLine) => (s.CT ?? 0) >= 3 },
  { label: "15+ saves", hit: (s: PllStatLine) => (s.Sv ?? 0) >= 15 },
] as const;

const round = (n: number) => Math.round(n * 10) / 10;

/** One game's fantasy points. */
export function fantasyPoints(s: PllStatLine): number {
  const base = FANTASY_SCORING.reduce((t, r) => t + r.points * r.count(s), 0);
  return round(base + FANTASY_BONUS * FANTASY_BONUSES.filter((b) => b.hit(s)).length);
}

/** "3 G · 2 A · 4 GB · 1 TO": what the points came from. */
export const fantasyLine = (s: PllStatLine): string =>
  FANTASY_SCORING.flatMap((r) => {
    const n = r.count(s);
    return n ? [`${n} ${r.short}`] : [];
  }).join(" · ") || "No stats";

export interface FantasyGame {
  date: string;
  /** "Week 3", "Semifinals"; the date when the season's schedule isn't entered (2020). */
  week: string;
  playoffs: boolean;
  teamId: string;
  opponentId: string;
  points: number;
  stats: PllStatLine;
  /** Caused turnovers in his season total that no source ties to one game: in totals, never in a week. */
  unplacedCT: number;
}
export interface FantasyPlayer {
  slug: string;
  name: string;
  pos: string;
  team: string;
  teamId: string;
  games: FantasyGame[];
}

const day = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
function weekOf(g: PllPlayerGame): Pick<FantasyGame, "week" | "playoffs"> {
  const s = pllScheduledGame(g.date, g.team, g.opponent);
  const w = s && pllWeekOf(s.espnId);
  return w
    ? { week: w.label, playoffs: w.round !== "Regular season" }
    : { week: day(g.date), playoffs: false };
}

/** Players the PLL's fantasy game lists at another position than the box score. */
const FANTASY_POS: Record<number, Record<string, string>> = {
  2026: { "jared-bernhardt": "M", "jack-regnery": "M" },
};

const cache = new Map<number, FantasyPlayer[]>();
/** Everyone who played in a season, with each game's points. */
export function fantasySeason(season: number): FantasyPlayer[] {
  const hit = cache.get(season);
  if (hit) return hit;
  const out: FantasyPlayer[] = [];
  for (const p of pllPlayers().values()) {
    const mine = p.games.filter((g) => g.season === season);
    if (!mine.length) continue;
    const last = mine[mine.length - 1];
    out.push({
      slug: p.slug,
      name: p.name,
      pos: FANTASY_POS[season]?.[p.slug] ?? p.pos,
      team: last.team,
      teamId: last.teamId,
      games: mine.map((g) => ({
        date: g.date,
        ...weekOf(g),
        teamId: g.teamId,
        opponentId: g.opponentId,
        points: fantasyPoints(g.stats),
        stats: g.stats,
        unplacedCT: g.stats.CTUnplaced ?? 0,
      })),
    });
  }
  cache.set(season, out);
  return out;
}

/** Seasons with player box scores, newest first. */
export const fantasySeasons = (): number[] =>
  [...new Set([...pllPlayers().values()].flatMap((p) => p.games.map((g) => g.season)))].sort(
    (a, b) => b - a,
  );

/** The season's weeks in order, as they're shown. */
export function fantasyWeeks(season: number): string[] {
  const first = new Map<string, string>();
  for (const p of fantasySeason(season))
    for (const g of p.games)
      if (!first.has(g.week) || g.date < first.get(g.week)!) first.set(g.week, g.date);
  return [...first].sort((a, b) => a[1].localeCompare(b[1])).map(([w]) => w);
}

export interface FantasyRow extends FantasyPlayer {
  rank: number;
  total: number;
  average: number;
  /** Caused turnovers counted in the total whose game isn't known. */
  unplacedCT: number;
}
export type FantasySort = "total" | "average";

/** Players ranked over "all" games, the "regular" season, the "playoffs", or one week. */
export function fantasyRows(
  season: number,
  scope: string,
  { pos = "ALL", search = "", sort = "total" as FantasySort } = {},
): FantasyRow[] {
  const q = search.trim().toLowerCase();
  const rows = fantasySeason(season).flatMap((p) => {
    if (pos !== "ALL" && p.pos !== pos) return [];
    const games = p.games.filter((g) =>
      scope === "all"
        ? true
        : scope === "regular"
          ? !g.playoffs
          : scope === "playoffs"
            ? g.playoffs
            : g.week === scope,
    );
    if (!games.length) return [];
    const phase = scope === "all" || scope === "regular" || scope === "playoffs";
    const unplacedCT = phase ? games.reduce((t, g) => t + g.unplacedCT, 0) : 0;
    const total = round(games.reduce((t, g) => t + g.points, 0) + CT_POINTS * unplacedCT);
    return [{ ...p, games, rank: 0, total, average: round(total / games.length), unplacedCT }];
  });
  rows.sort((a, b) => b[sort] - a[sort] || b.total - a.total || a.name.localeCompare(b.name));
  return rows
    .map((r, i) => ({ ...r, rank: i + 1 }))
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.team.toLowerCase().includes(q));
}

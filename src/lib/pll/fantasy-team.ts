/**
 * The PLL Fantasy lineup game: seven players a week under a 200-coin cap (2 A, 2 M, 1 defender of any kind,
 * 1 FO, 1 G). The PLL doesn't publish its projections or prices, so both are ours:
 *  - projection: a player's past games, recent ones counting more, pulled toward his position's average when
 *    he has few. Average miss 11.3 points a game on 2022-24 and on 2025-26 (a plain season average: 12.2);
 *  - price: the line the PLL app's own prices follow against its projections (seven of seven on the owner's
 *    Week 16, 2026 lineup).
 * Only games before the week count, so a past week can be played as it stood.
 */
import { fantasySeason, fantasySeasons, fantasyWeeks } from "./fantasy";
import type { PllStatLine } from "./player-stats";

export const FANTASY_CAP = 200;
export const FANTASY_SLOTS = [
  { label: "A", name: "attackman", pos: ["A"] },
  { label: "A", name: "attackman", pos: ["A"] },
  { label: "M", name: "midfielder", pos: ["M"] },
  { label: "M", name: "midfielder", pos: ["M"] },
  { label: "D", name: "defender", pos: ["D", "LSM", "SSDM"] },
  { label: "FO", name: "faceoff specialist", pos: ["FO"] },
  { label: "G", name: "goalie", pos: ["G"] },
] as const;

/** Games until a past game counts half, and how many average games every player starts with. */
const HALF_LIFE = 8;
const PRIOR_GAMES = 5;

export const fantasyPrice = (projection: number) =>
  Math.max(5, Math.round(1.02 * projection + 6.3));

/** Expected points in one game from past games (oldest first) and the position's average. */
export function projectGame(past: number[], posAverage: number): number {
  let weight = PRIOR_GAMES;
  let sum = PRIOR_GAMES * posAverage;
  past.forEach((pts, i) => {
    const w = 0.5 ** ((past.length - 1 - i) / HALF_LIFE);
    weight += w;
    sum += w * pts;
  });
  return sum / weight;
}

export interface FantasyPick {
  slug: string;
  name: string;
  pos: string;
  team: string;
  teamId: string;
  /** Games his club played that week; the projection and points cover all of them. */
  games: number;
  projection: number;
  price: number;
  points: number;
  stats: PllStatLine[];
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Seasons with weeks to play (2020 was one 16-day event). */
export const teamSeasons = () => fantasySeasons().filter((y) => y >= 2021);

const pools = new Map<string, FantasyPick[]>();
/** Everyone who played in a week, priced on the games before it, best projection first. */
export function fantasyPool(season: number, week: string): FantasyPick[] {
  const key = `${season}|${week}`;
  const hit = pools.get(key);
  if (hit) return hit;
  const inWeek = fantasySeason(season).flatMap((p) => {
    const games = p.games.filter((g) => g.week === week);
    return games.length && p.pos ? [{ p, games }] : [];
  });
  const start = inWeek.reduce((d, x) => (x.games[0].date < d ? x.games[0].date : d), "9999");
  const past = new Map<string, { date: string; points: number }[]>();
  const byPos = new Map<string, { sum: number; n: number }>();
  for (const y of fantasySeasons())
    if (y <= season)
      for (const p of fantasySeason(y))
        for (const g of p.games) {
          if (g.date >= start) continue;
          const mine = past.get(p.slug) ?? [];
          mine.push(g);
          past.set(p.slug, mine);
          const t = byPos.get(p.pos) ?? { sum: 0, n: 0 };
          t.sum += g.points;
          t.n += 1;
          byPos.set(p.pos, t);
        }
  const out = inWeek.map(({ p, games }) => {
    const t = byPos.get(p.pos);
    const history = (past.get(p.slug) ?? [])
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((g) => g.points);
    const projection = round(projectGame(history, t ? t.sum / t.n : 0) * games.length);
    return {
      slug: p.slug,
      name: p.name,
      pos: p.pos,
      team: p.team,
      teamId: games[0].teamId,
      games: games.length,
      projection,
      price: fantasyPrice(projection),
      points: round(games.reduce((s, g) => s + g.points, 0)),
      stats: games.map((g) => g.stats),
    };
  });
  out.sort((a, b) => b.projection - a.projection || a.name.localeCompare(b.name));
  pools.set(key, out);
  return out;
}

/** The week to open on: the last one played. */
export const latestWeek = (season: number) => fantasyWeeks(season).at(-1) ?? "";

/** The lineup with the highest projection that fits the cap, in slot order; empty slots if none fits. */
export function bestLineup(pool: FantasyPick[], cap = FANTASY_CAP): (FantasyPick | null)[] {
  type Choice = { cost: number; value: number; picks: FantasyPick[] };
  const pick = (picks: FantasyPick[]): Choice => ({
    cost: picks.reduce((t, p) => t + p.price, 0),
    value: picks.reduce((t, p) => t + p.projection, 0),
    picks,
  });
  // each position's choices at once (pairs for A and M), then the best total at every price
  const labels = [...new Set(FANTASY_SLOTS.map((s) => s.label))];
  let best = new Map<number, Choice>([[0, pick([])]]);
  for (const label of labels) {
    const slots = FANTASY_SLOTS.filter((s) => s.label === label);
    const can = pool.filter((p) => (slots[0].pos as readonly string[]).includes(p.pos));
    const choices =
      slots.length === 2
        ? can.flatMap((a, i) => can.slice(i + 1).map((b) => pick([a, b])))
        : can.map((a) => pick([a]));
    const next = new Map<number, Choice>();
    for (const sofar of best.values())
      for (const c of choices) {
        const cost = sofar.cost + c.cost;
        const value = sofar.value + c.value;
        if (cost <= cap && value > (next.get(cost)?.value ?? -Infinity))
          next.set(cost, { cost, value, picks: [...sofar.picks, ...c.picks] });
      }
    best = next;
  }
  const top = [...best.values()].sort((a, b) => b.value - a.value)[0];
  return top?.picks ?? FANTASY_SLOTS.map(() => null);
}

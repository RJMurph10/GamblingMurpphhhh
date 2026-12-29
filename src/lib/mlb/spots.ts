/**
 * MLB's ★ rules from the December 2026 research (research/mlb/pitching), each a bet on the under:
 *  - "good-pen": day game, total 8.5 or lower, the starter's team has a better-than-average bullpen → his earned runs
 *    under (a prop, picked by scripts/line-history/prop-leads.mjs from the grades here)
 *  - "new-starter": the home starter has 10 or fewer career starts, day game after a night game for either team, total 8.5+
 *  - "wrigley-in": Wrigley, June on, wind blowing in at 5+ mph
 *  - "model-under": the totals model (open-totals.ts) finds 2%+ of value in the under; at night only when the older run
 *    projection agrees
 * Bullpens and career starts come from box scores, kept in props-site mlb/pens.json by scripts/picks/mlb-pens.ts.
 */
import { dayAfterNight, isNight, parkOf, type GameWeather } from "./game-day";
import type { TrackedTotal } from "./open-totals";
import { isWrigleyGame, type MlbGame, type MlbGameDetail } from "./mlb";

/** Batters faced, hits, walks, home runs, strikeouts, earned runs. */
export type PenLine = [number, number, number, number, number, number];
export interface PenState {
  season: string;
  /** Each team's bullpen so far: a game counts 2% less with every game after it, and half as much the next season. */
  teams: Record<string, PenLine>;
  /** Career starts since 2010, by nameKey. A name that isn't here has none. */
  starts: Record<string, number>;
  /** ESPN ids of the games already counted. */
  done: string[];
}

export const NEW_STARTER_MAX = 10;
export const NEW_STARTER_TOTAL = 8.5;
export const GOOD_PEN_TOTAL = 8.5;
export const WRIGLEY_IN_MPH = 5;
/** The run projection's chance of the under that backs up the totals model at night. */
export const NIGHT_AGREE = 0.56;
/** The totals model's unders wait this long after opening day: its ratings are still last season's (102-90, +2.7u in them). */
export const MODEL_WAIT_DAYS = 10;
/** The first day with five or more games: a series abroad a week earlier isn't opening day. */
export function openingDay(season: MlbGame[]): string | undefined {
  const n = new Map<string, number>();
  for (const g of season)
    if (g.part === "reg") n.set(g.date.slice(0, 10), (n.get(g.date.slice(0, 10)) ?? 0) + 1);
  return [...n]
    .filter(([, k]) => k >= 5)
    .map(([d]) => d)
    .sort()[0];
}
const FADE = 0.98;
const CARRY = 0.5;
/** League-average batters mixed into every bullpen. */
const PRIOR = 300;
/** Spread between bullpens of the three measures, 2012-25. */
const SPREAD = [0.043, 0.064, 0.0986];

export const nameKey = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/ /g, "");

export interface BoxPitcher {
  name: string;
  outs: number;
  h: number;
  bb: number;
  hr: number;
  k: number;
  er: number;
}
export interface PitchingBox {
  id: string;
  season: string;
  /** Pitchers in the order they appeared: the first one started. */
  sides: { team: string; pitchers: BoxPitcher[] }[];
}

const outsOf = (ip: string) => {
  const [full, part] = ip.split(".");
  return (Number(full) || 0) * 3 + (Number(part) || 0);
};

/** Both teams' pitchers from a final box score; null when it isn't complete. */
export function pitchingBox(d: MlbGameDetail, season: string): PitchingBox | null {
  const { game } = d;
  const sides = [game.away.team, game.home.team].map((team) => {
    const g = d.box
      .find((b) => b.teamId === team.id)
      ?.groups.find((x) => /pitch/i.test(x.name) || x.labels.includes("IP"));
    const at = (l: string) => g?.labels.indexOf(l) ?? -1;
    const pitchers = (g?.athletes ?? [])
      .filter((a) => a.stats.length)
      .map((a): BoxPitcher => {
        const n = (l: string) => Number(a.stats[at(l)]) || 0;
        return {
          name: a.name,
          outs: outsOf(a.stats[at("IP")] ?? ""),
          h: n("H"),
          bb: n("BB"),
          hr: n("HR"),
          k: n("K"),
          er: n("ER"),
        };
      });
    return { team: team.abbr, pitchers };
  });
  // five innings make a game official
  const whole = sides.every((s) => s.pitchers.reduce((t, p) => t + p.outs, 0) >= 12);
  return whole ? { id: game.id, season, sides } : null;
}

/** Counts one finished game. Changes `state`; a game already in it is left alone. */
export function addPitching(state: PenState, box: PitchingBox): boolean {
  if (state.done.includes(box.id)) return false;
  if (box.season > state.season) {
    for (const t of Object.keys(state.teams))
      state.teams[t] = state.teams[t].map((x) => x * CARRY) as PenLine;
    state.season = box.season;
    state.done = [];
  }
  for (const { team, pitchers } of box.sides) {
    const [starter, ...pen] = pitchers;
    if (starter) {
      const k = nameKey(starter.name);
      state.starts[k] = (state.starts[k] ?? 0) + 1;
    }
    const v: PenLine = [...(state.teams[team] ?? [0, 0, 0, 0, 0, 0])];
    for (const p of pen)
      [p.outs + p.h + p.bb, p.h, p.bb, p.hr, p.k, p.er].forEach((x, i) => (v[i] += x));
    state.teams[team] = v.map((x) => x * FADE) as PenLine;
  }
  state.done.push(box.id);
  return true;
}

/**
 * Each bullpen against the league's, in standard deviations: the average of runs' worth of hits, walks and homers, FIP,
 * and earned runs per batter. Below 0 is better than average.
 */
export function penGrades(teams: PenState["teams"]): Record<string, number> {
  const all = [0, 0, 0, 0, 0, 0];
  for (const v of Object.values(teams)) v.forEach((x, i) => (all[i] += x));
  if (all[0] < 3000) return {};
  const L = all.map((x) => x / all[0]);
  const bases = (r: number[]) => 0.89 * (r[1] - r[3]) + 2.1 * r[3] + 0.7 * r[2];
  const fip = (r: number[]) => 13 * r[3] + 3 * r[2] - 2 * r[4];
  return Object.fromEntries(
    Object.entries(teams).map(([t, v]) => {
      const r = v.map((x, i) => (x + PRIOR * L[i]) / (v[0] + PRIOR));
      const z = [bases(r) / bases(L) - 1, fip(r) - fip(L), r[5] / L[5] - 1];
      return [t, z.reduce((s, x, i) => s + x / SPREAD[i], 0) / 3];
    }),
  );
}

export const isNewStarter = (state: Pick<PenState, "starts">, name: string) =>
  (state.starts[nameKey(name)] ?? 0) <= NEW_STARTER_MAX;

const COMPASS = "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split(" ");
/** Wind blowing in from the outfield, mph: all of it from center, 80% from left or right (as tested); 0 otherwise. */
export function windIn(g: Pick<MlbGame, "home">, w: GameWeather | null | undefined): number {
  const park = parkOf(g);
  const from = COMPASS.indexOf((w?.windFrom ?? "").toUpperCase());
  if (!park || from < 0) return 0;
  const off = Math.abs(((((from * 22.5 - park.azimuth) % 360) + 540) % 360) - 180);
  return (w?.windMph ?? 0) * (off <= 22.5 ? 1 : off <= 67.5 ? 0.8 : 0);
}

export type SpotTag = "new-starter" | "wrigley-in" | "model-under";
export interface MlbSpot {
  game: MlbGame;
  tag: SpotTag;
  line: number;
  price: number;
  note: string;
  /** The totals model's runs and expected profit per unit. */
  model?: number;
  edge?: number;
}
const etMonth = (iso: string) =>
  Number(
    new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "numeric" }),
  );

/** Upcoming games that fit one of the two rules on totals: one under a game. */
export function mlbSpots(
  games: MlbGame[],
  weather: Record<string, GameWeather | null>,
  state: Pick<PenState, "starts">,
  now: number,
  /** The season so far, for who played last night. */
  season: MlbGame[] = games,
): MlbSpot[] {
  const dan = dayAfterNight(season);
  return games.flatMap((game): MlbSpot[] => {
    const line = game.odds?.total;
    if (game.status !== "scheduled" || game.part !== "reg" || Date.parse(game.date) <= now)
      return [];
    if (line == null) return [];
    const spot = (tag: SpotTag, note: string) => [
      { game, tag, line, price: game.odds?.underOdds ?? -110, note },
    ];
    const wind = isWrigleyGame(game) ? windIn(game, weather[game.id]) : 0;
    if (wind >= WRIGLEY_IN_MPH && etMonth(game.date) >= 6)
      return spot("wrigley-in", `wind in ${Math.round(weather[game.id]?.windMph ?? 0)} mph`);
    const d = dan.get(game.id);
    const starter = game.home.probable?.name;
    if (
      starter &&
      line >= NEW_STARTER_TOTAL &&
      !isNight(game) &&
      (d?.away || d?.home) &&
      isNewStarter(state, starter)
    ) {
      const n = state.starts[nameKey(starter)] ?? 0;
      return spot("new-starter", `${starter}: ${n} career start${n === 1 ? "" : "s"}`);
    }
    return [];
  });
}

/**
 * The totals model's unders (mlb-totals.ts prices each game once) that are ★ bets: every day game, and night games where the
 * run projection gives the under 56%+ (`chance`, mlbUnderChances). Without it, night unders lost 9 units on 920 bets. One
 * whose total has already dropped is left out: half a run is the whole edge.
 */
export function modelUnders(
  games: MlbGame[],
  priced: TrackedTotal[],
  chance: Map<string, number>,
  now: number,
  /** The whole schedule, for opening day. */
  season: MlbGame[] = games,
): MlbSpot[] {
  const opening = Date.parse(openingDay(season) ?? "");
  const byId = new Map(priced.filter((p) => p.side === "under" && !p.result).map((p) => [p.id, p]));
  return games.flatMap((game): MlbSpot[] => {
    const p = byId.get(game.id);
    const total = game.odds?.total;
    if (!p || game.status !== "scheduled" || Date.parse(game.date) <= now) return [];
    if (total == null || total < p.line) return [];
    if (Date.parse(game.date) - opening < MODEL_WAIT_DAYS * 86_400_000) return [];
    const night = isNight(game);
    if (night && (chance.get(game.id) ?? 0) < NIGHT_AGREE) return [];
    return [
      {
        game,
        tag: "model-under",
        line: p.line,
        price: p.price,
        note: `model ${p.runs} runs${night ? ", both models agree" : ", day game"}`,
        model: p.runs,
        edge: p.ev,
      },
    ];
  });
}

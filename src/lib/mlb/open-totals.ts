/**
 * The second MLB totals model (tracked, no star): overs and unders at the first total we see.
 *
 * Every team's bats and pitching, each starter and each park are rated from what the market made of them:
 * the closing totals and moneylines of the last 420 days (60-day half-life), solved together with the weather
 * at first pitch. The gap between that rating and the total on offer, plus the weather, moves the book's own
 * no-vig chance. A pick is a side worth 2%+ at its price.
 *
 * Backtest, DraftKings opening prices, simulated day-ahead forecast error, weights from earlier seasons only
 * (research/mlb/opening_totals): 2022-26 +131.7u, +3.6%, every season up. Pure functions.
 */
import { MLB_PARKS } from "@/data/mlb/parks";
import { indoors, type GameWeather } from "./game-day";

const DAY = 86_400_000;
const HALF_LIFE = 60;
const WINDOW = 420;
/** Ridge penalties: weather terms, team bats / team pitching, starters, parks. */
const RIDGE = { weather: 0.5, team: 0.3, starter: 0.6, park: 1 };
/** Runs of total per standard deviation, and of margin. */
const TOTAL_SD = 4.4;
const MARGIN_SD = 4.3;
/** Intercept, rating gap (runs), weather (runs): fitted on 2021-26 with forecast error. */
export const OPEN_TOTAL_WEIGHTS = { base: -0.0608, gap: 0.1607, weather: 0.3989 } as const;
/** A side is a pick when it's worth this much per unit at its price. */
export const OPEN_TOTAL_MIN_EV = 0.02;
/** Finished games needed before anything is rated. */
export const MIN_GAMES = 300;

/** Temperature (per 10°F over 72), wind out / in / across (per 10 mph), and out / in again at Wrigley. */
export type WeatherTerms = [number, number, number, number, number, number];

/** One finished game as the ratings see it. */
export interface TotalsRow {
  id: string;
  date: string;
  away: string;
  home: string;
  /** ESPN ids of the starters ("" when unknown). */
  awaySp: string;
  homeSp: string;
  /** Closing total, adjusted for its prices. */
  total: number;
  /** Closing no-vig chance the home team wins. */
  pHome: number;
  weather: WeatherTerms;
}
export type TotalsGame = Omit<TotalsRow, "total" | "pHome">;

const implied = (o: number) => (o < 0 ? -o / (-o + 100) : 100 / (o + 100));
export const profit = (o: number) => (o < 0 ? 100 / -o : o / 100);
/** Chance of the first side with the book's cut removed. */
export const noVig = (a: number, b: number) => implied(a) / (implied(a) + implied(b));
const clip = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Inverse normal (Acklam). */
export function probit(p: number): number {
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const poly = (k: number[], x: number) => k.reduce((s, v) => s * x + v, 0);
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    return poly(c, q) / (poly(d, q) * q + 1);
  }
  if (p > 1 - 0.02425) return -probit(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (poly(a, r) * q) / (poly(b, r) * r + 1);
}

/** The closing total nudged by its prices (8.5 with a dear over is a bit more than 8.5). */
export const closingTotal = (line: number, over: number, under: number) =>
  line + probit(clip(noVig(over, under), 0.2, 0.8)) * TOTAL_SD;

const COMPASS = "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split(" ");

/** Null when an open-air park has no forecast yet. Roofed parks count as no weather. */
export function weatherTerms(home: string, w: GameWeather | null | undefined): WeatherTerms | null {
  const team = home.toUpperCase();
  const park = MLB_PARKS[team];
  if (!park || indoors(park)) return [0, 0, 0, 0, 0, 0];
  if (!w || w.tempF == null) return null;
  const temp = (w.tempF - 72) / 10;
  const from = COMPASS.indexOf((w.windFrom ?? "").toUpperCase());
  const mph = Math.max(0, w.windMph ?? 0) / 10;
  if (from < 0 || !mph) return [temp, 0, 0, 0, 0, 0];
  // degrees between where the wind blows to and the line from home plate to center
  const off = Math.abs(((((from * 22.5 + 180 - park.azimuth) % 360) + 540) % 360) - 180);
  const out = off <= 22.5 ? mph : off <= 67.5 ? 0.8 * mph : 0;
  const inn = off >= 157.5 ? mph : off >= 112.5 ? 0.8 * mph : 0;
  const cubs = team === "CHC";
  return [temp, out, inn, out || inn ? 0 : mph, cubs ? out : 0, cubs ? inn : 0];
}

export interface TotalRating {
  /** Expected total from the teams, starters and park, in ordinary weather. */
  base: number;
  /** Runs the weather adds to the game. */
  weather: number;
}

/** Solves the symmetric system in place (Cholesky); `m` is n x n, row by row. */
function solve(m: Float64Array, y: Float64Array, n: number): Float64Array {
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) {
      const v = m[j * n + k];
      if (v) for (let i = j; i < n; i++) m[i * n + j] -= m[i * n + k] * v;
    }
    const s = Math.sqrt(m[j * n + j]);
    for (let i = j; i < n; i++) m[i * n + j] /= s;
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) y[i] -= m[i * n + k] * y[k];
    y[i] /= m[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) y[i] -= m[k * n + i] * y[k];
    y[i] /= m[i * n + i];
  }
  return y;
}

/** Rates games on the day of `now` from finished games before that day; null with too few of them. */
export function totalRatings(
  rows: TotalsRow[],
  now: string,
): ((g: TotalsGame) => TotalRating) | null {
  const t0 = Date.parse(now);
  const past = rows.filter((r) => {
    const age = (t0 - Date.parse(r.date)) / DAY;
    return age > 0 && age < WINDOW;
  });
  if (past.length <= MIN_GAMES) return null;
  // columns: average, home side, six weather terms, then one per bats / arms / starter / park
  const at = new Map<string, number>();
  const ridge = [1e-3, 1e-3, ...Array<number>(6).fill(RIDGE.weather)];
  const col = (kind: string, id: string, penalty: number) => {
    const key = `${kind}:${id}`;
    let c = at.get(key);
    if (c === undefined) {
      c = ridge.push(penalty) - 1;
      at.set(key, c);
    }
    return c;
  };
  const sides = past.flatMap((r) => {
    const margin = probit(clip(r.pHome, 0.15, 0.85)) * MARGIN_SD;
    const w = 0.5 ** ((t0 - Date.parse(r.date)) / DAY / HALF_LIFE);
    const park = col("park", r.home, RIDGE.park);
    const side = (bat: string, arm: string, sp: string, home: boolean, y: number) => ({
      cols: [
        0,
        ...(home ? [1] : []),
        col("bat", bat, RIDGE.team),
        col("arm", arm, RIDGE.team),
        ...(sp ? [col("sp", sp, RIDGE.starter)] : []),
        park,
      ],
      x: r.weather,
      y,
      w,
    });
    return [
      side(r.away, r.home, r.homeSp, false, (r.total - margin) / 2),
      side(r.home, r.away, r.awaySp, true, (r.total + margin) / 2),
    ];
  });
  const n = ridge.length;
  const m = new Float64Array(n * n);
  const y = new Float64Array(n);
  for (const s of sides) {
    const cells: [number, number][] = s.cols.map((c) => [c, 1]);
    s.x.forEach((v, i) => v && cells.push([2 + i, v]));
    for (const [i, a] of cells) {
      y[i] += s.w * a * s.y;
      for (const [j, b] of cells) m[i * n + j] += s.w * a * b;
    }
  }
  for (let i = 0; i < n; i++) m[i * n + i] += ridge[i];
  const beta = solve(m, y, n);
  const of = (kind: string, id: string) => {
    const c = at.get(`${kind}:${id}`);
    return c === undefined ? 0 : beta[c];
  };
  return (g) => ({
    base:
      2 * beta[0] +
      beta[1] +
      of("bat", g.away) +
      of("arm", g.home) +
      of("sp", g.homeSp) +
      of("bat", g.home) +
      of("arm", g.away) +
      of("sp", g.awaySp) +
      2 * of("park", g.home),
    weather: 2 * g.weather.reduce((s, v, i) => s + v * beta[2 + i], 0),
  });
}

export interface TotalCall {
  side: "over" | "under";
  /** The model's chance of the side. */
  chance: number;
  /** Expected profit per unit at the price. */
  ev: number;
  /** The model's expected total. */
  runs: number;
}

/** The better side of a total at its prices. */
export function callTotal(r: TotalRating, line: number, over: number, under: number): TotalCall {
  const q = noVig(over, under);
  const fair = line + (q - 0.5) * 11;
  const w = OPEN_TOTAL_WEIGHTS;
  const x = Math.log(q / (1 - q)) + w.base + w.gap * (r.base - fair) + w.weather * r.weather;
  const p = 1 / (1 + Math.exp(-x));
  const evOver = p * (1 + profit(over)) - 1;
  const evUnder = (1 - p) * (1 + profit(under)) - 1;
  const runs = r.base + r.weather;
  return evOver > evUnder
    ? { side: "over", chance: p, ev: evOver, runs }
    : { side: "under", chance: 1 - p, ev: evUnder, runs };
}

/* ---------- the tracked record ---------- */

export interface TrackedTotal {
  id: string;
  /** "NYY @ BOS" */
  game: string;
  tip: string;
  side: "over" | "under";
  line: number;
  price: number;
  chance: number;
  ev: number;
  runs: number;
  /** When it was logged. */
  at: string;
  close?: number | null;
  /** Away, home. */
  score?: [number, number];
  result?: "win" | "loss" | "push" | "void";
}
export interface TrackedTotals {
  updated: string;
  /** Games the model has priced. */
  checked: number;
  picks: TrackedTotal[];
}

export function gradeTotal(
  p: Pick<TrackedTotal, "side" | "line">,
  score: [number, number],
): "win" | "loss" | "push" {
  const t = score[0] + score[1];
  return t === p.line ? "push" : t > p.line === (p.side === "over") ? "win" : "loss";
}

export function trackedRecord(picks: TrackedTotal[]) {
  const r = { wins: 0, losses: 0, pushes: 0, units: 0 };
  for (const p of picks) {
    if (p.result === "win") {
      r.wins += 1;
      r.units += profit(p.price);
    } else if (p.result === "loss") {
      r.losses += 1;
      r.units -= 1;
    } else if (p.result === "push") r.pushes += 1;
  }
  return r;
}

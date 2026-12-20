/**
 * Moneyline / cover / over-under probabilities through a college lacrosse game, for the game page's
 * Markets tab (the same chart as the NFL and PLL pages). College lacrosse plays four 15-minute quarters
 * and 4-minute sudden-victory overtimes.
 *
 * The PLL's lacrosse model (src/lib/pll/pll-probabilities.ts) with settings fitted to the 2,249 college
 * games (2023-2026) that have a saved DraftKings line:
 * - the final margin lands about 4.7 goals either side of the spread, and the final total about 4.7
 *   goals either side of the total;
 * - at halftime the second half's margin and total each vary about 3.3 goals, close to what the square
 *   root of the time left predicts.
 * College games have no play-by-play here, so the graph is drawn at each quarter break (and, live, at
 * the current score).
 *
 * Pure functions (browser- and server-safe).
 */
import type { GameProbabilityPoint } from "@/data/shared/games";
import type { GraphClock } from "@/components/shared/ProbabilityGraph";
import {
  lacrosseMarkets,
  noVigHome,
  parseLiveDetail,
  PLL_MODEL,
} from "@/lib/pll/pll-probabilities";
import type { ClaxGame } from "./clax";

export const CLAX_CLOCK: GraphClock = { periodSeconds: 900, periods: 4, otSeconds: 240 };

const REG = 3600;

export const CLAX_MODEL: typeof PLL_MODEL = {
  marginSd: 4.8,
  lateMarginVar: 0.2,
  totalSd: 4.7,
  totalDecay: 1.1,
  lateTotalVar: 0.5,
};

interface Line {
  spread: number | null;
  total: number | null;
  mlHome: number | null;
  mlAway: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const clockText = (sec: number) => `${Math.floor(sec / 60)}:${pad(Math.round(sec % 60))}`;
const elapsedAt = (period: number, left: number) =>
  period <= 4 ? (period - 1) * 900 + (900 - left) : REG + (period - 5) * 240 + (240 - left);
const label = (q: number) =>
  q <= 4 ? ["1st", "2nd", "3rd", "4th"][q - 1] : q === 5 ? "OT" : `OT${q - 4}`;

function point(
  period: number,
  left: number,
  home: number,
  away: number,
  text: string,
  line: Line,
): GameProbabilityPoint {
  const p = lacrosseMarkets(
    { elapsed: elapsedAt(period, left), homeScore: home, awayScore: away },
    line,
    CLAX_MODEL,
    REG,
  );
  return {
    homeWinProbability: p.win,
    homeCoverProbability: p.cover ?? undefined,
    overProbability: p.over ?? undefined,
    probabilitySource: "estimated",
    estimatedMarkets: ["cover", "over"],
    quarter: period,
    clock: clockText(left),
    homeScore: home,
    awayScore: away,
    playText: text,
  };
}

/** The game's line in the model's shape, or null when it has none. */
export function claxLine(game: ClaxGame): Line | null {
  const o = game.odds;
  if (!o) return null;
  const line = {
    spread: o.spread ?? null,
    total: o.total ?? null,
    mlHome: o.mlHome ?? null,
    mlAway: o.mlAway ?? null,
  };
  if (line.spread == null && line.total == null && noVigHome(line) == null) return null;
  return line;
}

/**
 * The probability series: the pregame point, the end of each finished quarter (and overtime), live the
 * current moment, and a finished game's result. Empty without a line or before faceoff.
 */
export function buildClaxProbabilities(game: ClaxGame): GameProbabilityPoint[] {
  const line = claxLine(game);
  if (!line || game.status === "scheduled") return [];
  const out: GameProbabilityPoint[] = [point(1, 900, 0, 0, "Pregame", line)];
  const live = game.status === "live" ? parseLiveDetail(game.statusDetail) : null;
  const played = Math.max(game.home.periods.length, game.away.periods.length);
  const periods = game.status === "final" ? played : live ? Math.min(played, live.period - 1) : 0;
  let hs = 0;
  let as = 0;
  for (let q = 0; q < periods; q++) {
    hs += game.home.periods[q] ?? 0;
    as += game.away.periods[q] ?? 0;
    out.push(point(q + 1, 0, hs, as, `End of ${label(q + 1)}`, line));
  }
  if (live && live.left > 0) {
    out.push(
      point(live.period, live.left, game.home.score ?? hs, game.away.score ?? as, "Now", line),
    );
  }
  if (game.status === "final" && game.home.score != null && game.away.score != null) {
    const last = out[out.length - 1];
    const h = game.home.score;
    const a = game.away.score;
    const settle = (d: number) => (d > 0 ? 1 : d < 0 ? 0 : 0.5);
    out.push({
      ...last,
      quarter: Math.max(4, periods),
      homeScore: h,
      awayScore: a,
      homeWinProbability: settle(h - a),
      homeCoverProbability: line.spread == null ? undefined : settle(h - a + line.spread),
      overProbability: line.total == null ? undefined : settle(h + a - line.total),
      clock: "0:00",
      playText: "Final",
    });
  }
  return out;
}

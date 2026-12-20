/**
 * Moneyline / cover / over-under probabilities through a PLL game, for the game page's Markets tab (the
 * same chart as the NFL and NBA pages, with lacrosse's clock: four 12-minute quarters, sudden-victory
 * overtime).
 *
 * A normal model on the score, the clock and the pregame line, fitted to the 109 games (2023, 2025,
 * 2026) that have both play-by-play and a saved line:
 * - Goals still to come follow the pregame total, not the pace so far (first-half and second-half
 *   scoring against the line are uncorrelated, r ≈ 0).
 * - Moneyline: the expected final margin is the one the no-vig moneyline implies (the spread when there
 *   is no moneyline). Fitted on 2023 + 2025 and tested on 2026, it scored a log loss of 0.457 against
 *   0.462 for the PLL's own in-game win probability on the same games.
 * - Possession (a faceoff win, a caused turnover, a save) is worth about 0.15 of a goal to the margin
 *   over the next minute and nothing measurable to the total, and adding it didn't sharpen the fit, so
 *   it isn't in the model: the score and the clock carry it.
 *
 * Pure functions (browser- and server-safe).
 */
import type { GameProbabilityPoint } from "@/data/shared/games";
import type { GraphClock } from "@/components/shared/ProbabilityGraph";
import type { PllLine } from "./lines";
import type { PllGame } from "./pll";
import { periodLabel, type PllPlay } from "./play-by-play";

export const PLL_CLOCK: GraphClock = { periodSeconds: 720, periods: 4, otSeconds: 600 };

const REG = 2880;

/** The fitted settings (goals). */
export const PLL_MODEL = {
  /** How much the full-game margin varies around the line. */
  marginSd: 7.0,
  /** Extra margin variance near the end (empty-net-style late scoring), faded in over the last minutes. */
  lateMarginVar: 0.3,
  /** How much the full-game total varies, and how quickly that shrinks with the clock (fraction^1.2). */
  totalSd: 6.0,
  totalDecay: 1.2,
  /** Floor on total variance: a tied game can still add an overtime goal. */
  lateTotalVar: 1.0,
};

export function normCdf(z: number): number {
  // Abramowitz-Stegun 7.1.26 erf
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

function normInv(p: number): number {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (normCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const implied = (ml: number) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

/** The home team's no-vig win chance from the two moneylines. */
export function noVigHome(line: Pick<PllLine, "mlHome" | "mlAway">): number | null {
  if (line.mlHome == null || line.mlAway == null) return null;
  const h = implied(line.mlHome);
  const a = implied(line.mlAway);
  return h / (h + a);
}

export interface PllState {
  /** Seconds played (past 2880 = overtime). */
  elapsed: number;
  homeScore: number;
  awayScore: number;
}

/** Probabilities at one moment: home win, home cover (null without a spread), over (null without a total). */
export function pllMarkets(
  s: PllState,
  line: Pick<PllLine, "spread" | "total" | "mlHome" | "mlAway">,
) {
  return lacrosseMarkets(s, line, PLL_MODEL, REG);
}

/** The settings of a lacrosse league's model (goals): see PLL_MODEL. */
export type LacrosseModel = typeof PLL_MODEL;

/**
 * The same model for any lacrosse league: its fitted settings and regulation length (seconds). Shared by
 * the PLL and college lacrosse (src/lib/clax/clax-probabilities.ts).
 */
export function lacrosseMarkets(
  s: PllState,
  line: Pick<PllLine, "spread" | "total" | "mlHome" | "mlAway">,
  m: LacrosseModel,
  REG: number,
) {
  const margin = s.homeScore - s.awayScore;
  const scored = s.homeScore + s.awayScore;
  const fullSd = Math.sqrt(m.marginSd ** 2 + m.lateMarginVar);
  const pw = noVigHome(line);
  const drift =
    pw != null ? fullSd * normInv(Math.min(0.99, Math.max(0.01, pw))) : -(line.spread ?? 0);
  // overtime is sudden victory: a tied game ends one goal apart, the favorite a little likelier to score it
  const otHome = 0.5 + Math.max(-0.12, Math.min(0.12, drift * 0.03));

  let win: number;
  let cover: number | null = null;
  let over: number | null = null;
  if (s.elapsed >= REG) {
    win = margin > 0 ? 1 : margin < 0 ? 0 : otHome;
    if (line.spread != null) {
      const res = (d: number) => (d + line.spread! > 0 ? 1 : d + line.spread! < 0 ? 0 : 0.5);
      cover = margin !== 0 ? res(margin) : otHome * res(1) + (1 - otHome) * res(-1);
    }
    if (line.total != null) {
      const finalTotal = margin === 0 ? scored + 1 : scored;
      over = finalTotal > line.total ? 1 : finalTotal < line.total ? 0 : 0.5;
    }
    return { win, cover, over };
  }

  const frac = Math.max(0.004, (REG - s.elapsed) / REG);
  const sd = Math.sqrt(m.marginSd ** 2 * frac + m.lateMarginVar * Math.min(1, frac * 8 + 0.2));
  const mu = margin + drift * frac;
  const pTie = normCdf((0.5 - mu) / sd) - normCdf((-0.5 - mu) / sd);
  win = 1 - normCdf((0.5 - mu) / sd) + pTie * otHome;
  if (line.spread != null) {
    const muC = margin - line.spread * frac;
    cover = 1 - normCdf((-line.spread - muC) / sd);
  }
  if (line.total != null) {
    if (scored > line.total) over = 1;
    else {
      const tsd = Math.sqrt(m.totalSd ** 2 * frac ** m.totalDecay + m.lateTotalVar);
      over = Math.min(0.995, 1 - normCdf((line.total - (scored + line.total * frac)) / tsd));
    }
  }
  return { win, cover, over };
}

const pad = (n: number) => String(n).padStart(2, "0");
const clockText = (sec: number) => `${Math.floor(sec / 60)}:${pad(Math.round(sec % 60))}`;

/** Elapsed seconds from a period and the clock left in it. */
const elapsedAt = (period: number, left: number) =>
  period <= 4 ? (period - 1) * 720 + (720 - left) : REG + (period - 5) * 600 + (600 - left);

function point(
  period: number,
  left: number,
  home: number,
  away: number,
  text: string,
  line: Pick<PllLine, "spread" | "total" | "mlHome" | "mlAway">,
): GameProbabilityPoint {
  const p = pllMarkets(
    { elapsed: elapsedAt(period, left), homeScore: home, awayScore: away },
    line,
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

/** "Q3 8:12" / "OT 4:01" / "Halftime" / "End of 2nd" → period and clock left. */
export function parseLiveDetail(detail: string): { period: number; left: number } | null {
  const q = /Q(\d)\s+(\d+):(\d{2})/i.exec(detail);
  if (q) return { period: Number(q[1]), left: Number(q[2]) * 60 + Number(q[3]) };
  const ot = /(\d*)OT\s+(\d+):(\d{2})/i.exec(detail);
  if (ot) return { period: 4 + Number(ot[1] || 1), left: Number(ot[2]) * 60 + Number(ot[3]) };
  if (/half/i.test(detail)) return { period: 2, left: 0 };
  const end = /End of (?:the )?(\d)/i.exec(detail);
  if (end) return { period: Number(end[1]), left: 0 };
  return null;
}

/**
 * The game's probability series. With play-by-play (finished 2021-2026 games): one point per play.
 * Without it (live games, older games): the pregame point, the end of each finished quarter and, live,
 * the current moment. Empty without a line.
 */
export function buildPllProbabilities(
  game: PllGame,
  line: PllLine | undefined,
  plays: PllPlay[] | null,
): GameProbabilityPoint[] {
  if (!line || (line.spread == null && line.total == null && noVigHome(line) == null)) return [];
  if (game.status === "scheduled") return [];
  const out: GameProbabilityPoint[] = [point(1, 720, 0, 0, "Pregame", line)];
  let hs = 0;
  let as = 0;
  if (plays?.length) {
    for (const p of plays) {
      if (p.homeScore != null) hs = p.homeScore;
      if (p.awayScore != null) as = p.awayScore;
      out.push(point(p.period, Math.max(0, clockLeft(p.clock)), hs, as, p.text, line));
    }
  } else {
    const live = game.status === "live" ? parseLiveDetail(game.detail) : null;
    const periods =
      game.status === "final" ? game.home.quarters.length : live ? live.period - 1 : 0;
    for (let q = 0; q < periods; q++) {
      hs += game.home.quarters[q] ?? 0;
      as += game.away.quarters[q] ?? 0;
      out.push(point(q + 1, 0, hs, as, `End of ${periodLabel(q + 1)}`, line));
    }
    if (live && live.left > 0) {
      out.push(
        point(live.period, live.left, game.home.score ?? hs, game.away.score ?? as, "Now", line),
      );
    }
  }
  // a finished game ends on its result
  if (game.status === "final" && game.home.score != null && game.away.score != null) {
    const last = out[out.length - 1];
    const h = game.home.score;
    const a = game.away.score;
    const margin = h - a;
    const settle = (d: number) => (d > 0 ? 1 : d < 0 ? 0 : 0.5);
    out.push({
      ...last,
      homeScore: h,
      awayScore: a,
      homeWinProbability: settle(margin),
      homeCoverProbability: line.spread == null ? undefined : settle(margin + line.spread),
      overProbability: line.total == null ? undefined : settle(h + a - line.total),
      clock: "0:00",
      playText: "Final",
    });
  }
  return out;
}

function clockLeft(clock: string): number {
  const [m, s] = clock.split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
}

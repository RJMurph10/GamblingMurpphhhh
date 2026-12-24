/**
 * Keeps a basketball game page's display (score, clock, period, points by period) in step with its
 * play-by-play: during a live game both are read from the same ESPN response, and the display follows the
 * newest play in the list, so a basket can't be in the plays and missing from the score.
 *
 * Pure functions (browser- and server-safe).
 */

/** Regulation periods and their length, and overtime length, in seconds. */
export interface PeriodRules {
  periods: number;
  periodSeconds: number;
  overtimeSeconds: number;
}
/** Women's basketball (WNBA and college): four 10-minute quarters, 5-minute overtimes. */
export const TEN_MINUTE_QUARTERS: PeriodRules = {
  periods: 4,
  periodSeconds: 600,
  overtimeSeconds: 300,
};

interface SyncSide {
  score: number | null;
  periods: number[];
}
interface SyncGame {
  status: string;
  statusDetail: string;
  period: number;
  clock: string;
  possessionTeamId?: string;
  away: SyncSide;
  home: SyncSide;
}
interface SyncPlay {
  period: number;
  clock: string;
  text: string;
  awayScore: number | null;
  homeScore: number | null;
}

/** How often to ask for a live game again (the NFL game page's pace is 3.5 seconds). */
export const LIVE_POLL_MS = 4_000;

/** How soon a game page should refresh: quickly while live, and around tip-off so it goes live by itself. */
export function gamePollMs(
  game: { status: string; date: string } | undefined,
  now = Date.now(),
): number | false {
  if (!game) return 15_000; // the first request failed: try again
  if (game.status === "live") return LIVE_POLL_MS;
  if (game.status !== "scheduled") return false;
  const until = Date.parse(game.date) - now;
  return until < 15 * 60_000 && until > -6 * 3_600_000 ? 15_000 : 5 * 60_000;
}

const seconds = (clock: string): number | null => {
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(clock.trim());
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
};

/** Game time played, in seconds. */
function elapsed(period: number, clock: string, rules: PeriodRules): number | null {
  const left = seconds(clock);
  if (left === null || period < 1) return null;
  const regulation = Math.min(period - 1, rules.periods) * rules.periodSeconds;
  const overtime = Math.max(0, period - 1 - rules.periods) * rules.overtimeSeconds;
  const length = period > rules.periods ? rules.overtimeSeconds : rules.periodSeconds;
  return regulation + overtime + (length - left);
}

const ordinal = (period: number, rules: PeriodRules) => {
  const ot = period - rules.periods;
  if (ot > 0) return ot === 1 ? "OT" : `${ot}OT`;
  return ["1st", "2nd", "3rd", "4th"][period - 1] ?? `${period}th`;
};
const isBreakText = (detail: string) => /halftime|end of/i.test(detail);

/** ESPN's plays have stopped coming if the scoreboard is this much game time ahead, with more points. */
const STALLED_SECONDS = 90;

/** Points by period with the current period filled in from the score, when the earlier ones are known. */
function periodsFor(side: SyncSide, score: number, period: number): number[] {
  const before = side.periods.slice(0, period - 1);
  if (period < 1 || before.length < period - 1) return side.periods;
  const current = score - before.reduce((sum, n) => sum + n, 0);
  return current >= 0 ? [...before, current] : side.periods;
}

/** A live game with its score, clock and period as of the newest play. */
export function syncToPlays<G extends SyncGame>(
  game: G,
  plays: readonly SyncPlay[],
  rules: PeriodRules,
): G {
  if (game.status !== "live") return game;
  let last: SyncPlay | undefined;
  for (let i = plays.length - 1; i >= 0 && !last; i--) {
    const p = plays[i];
    if (p.awayScore !== null && p.homeScore !== null && p.period > 0) last = p;
  }
  if (!last || last.awayScore === null || last.homeScore === null) return game;
  const { awayScore, homeScore } = last;

  const boardAt = elapsed(game.period, game.clock, rules);
  const playAt = elapsed(last.period, last.clock, rules);
  const boardPoints = (game.away.score ?? 0) + (game.home.score ?? 0);
  if (
    boardAt !== null &&
    playAt !== null &&
    boardAt - playAt >= STALLED_SECONDS &&
    boardPoints > awayScore + homeScore
  )
    return game;

  let { period, clock, statusDetail } = game;
  const playEndsPeriod = /^end of /i.test(last.text.trim());
  const boardOnBreak = isBreakText(statusDetail);
  if (playEndsPeriod) {
    // once the scoreboard moves to the next period it's right; until then show the break
    if (game.period <= last.period && !boardOnBreak) {
      period = last.period;
      clock = "0.0";
      statusDetail =
        last.period * 2 === rules.periods ? "Halftime" : `End of ${ordinal(last.period, rules)}`;
    }
  } else if (!(boardOnBreak && game.period === last.period)) {
    period = last.period;
    clock = last.clock;
    statusDetail = `${last.clock} - ${ordinal(last.period, rules)}`;
  }

  return {
    ...game,
    period,
    clock,
    statusDetail,
    away: {
      ...game.away,
      score: awayScore,
      periods: periodsFor(game.away, awayScore, last.period),
    },
    home: {
      ...game.home,
      score: homeScore,
      periods: periodsFor(game.home, homeScore, last.period),
    },
  };
}

/**
 * The game a page shows: `merged` (the schedule's teams, lines and venue), with everything that changes
 * during a game taken from the same response as the plays. The page loads the schedule only once, so its
 * score is out of date within seconds.
 */
export function withLiveDetail<G extends SyncGame>(
  merged: G,
  detail: { game: G; plays: readonly SyncPlay[] } | undefined,
  rules: PeriodRules,
): G {
  if (!detail) return merged;
  const from = detail.game;
  if (from.status !== "live" && from.status !== "final") return merged;
  if (merged.status === "final" && from.status === "live") return merged;
  const side = <S extends SyncSide>(shown: S, fresh: S): S => ({
    ...shown,
    score: fresh.score ?? shown.score,
    periods: fresh.periods.length ? fresh.periods : shown.periods,
  });
  return syncToPlays(
    {
      ...merged,
      status: from.status,
      statusDetail: from.statusDetail,
      period: from.period,
      clock: from.clock,
      possessionTeamId: from.possessionTeamId,
      away: side(merged.away, from.away),
      home: side(merged.home, from.home),
    },
    detail.plays,
    rules,
  );
}

/**
 * Live-game helpers for the NBA game page's court card, all read from ESPN's play-by-play:
 * timeouts left, the latest made basket (with its court spot), the current scoring run and a
 * short status badge ("TIMEOUT · UTA", "END OF 2ND").
 *
 * Pure functions (browser- and server-safe).
 */
import type { NbaGame, NbaPlay } from "./nba";

/**
 * The game rules the live helpers need (the NBA's by default; men's college basketball passes its own):
 * regulation periods and their length, overtime length, the shot clock and its reset after an
 * offensive rebound or a defensive foul.
 */
export interface LiveRules {
  periods: number;
  periodSeconds: number;
  overtimeSeconds: number;
  shotClock: number;
  shortReset: number;
}
export const NBA_RULES: LiveRules = {
  periods: 4,
  periodSeconds: 720,
  overtimeSeconds: 300,
  shotClock: 24,
  shortReset: 14,
};
/** NCAA men: two 20-minute halves, 5-minute overtimes, a 30-second shot clock reset to 20. */
export const COLLEGE_RULES: LiveRules = {
  periods: 2,
  periodSeconds: 1200,
  overtimeSeconds: 300,
  shotClock: 30,
  shortReset: 20,
};

/** Timeouts per team in regulation, and per overtime period. */
const REGULATION_TIMEOUTS = 7;
const OVERTIME_TIMEOUTS = 2;
/** Most a team can still have in the 4th quarter, and after its 3:00 mark. */
const FOURTH_QUARTER_MAX = 4;
const LAST_THREE_MINUTES_MAX = 2;

const clockSeconds = (clock: string): number => {
  const m = /^(\d+):(\d{1,2}(?:\.\d+)?)/.exec(clock);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = Number(clock);
  return Number.isFinite(n) ? n : 0;
};

const isTimeoutCall = (text: string) =>
  /\bfull timeout\b|\b\d{2}-sec(?:ond)? timeout\b|\btimeout: (?:regular|short)\b/i.test(text);
const isRetained = (text: string) => /retain(?:s|ed)? their timeout/i.test(text);

/**
 * Timeouts each team has left. NBA rules: 7 a game; at most 4 left in the 4th quarter and 2
 * after its 3:00 mark; 2 per overtime. A timeout spent on a successful coach's challenge is
 * given back ("… retain their timeout" at the same clock).
 */
export function nbaTimeoutsLeft(plays: NbaPlay[], game: NbaGame): { away: number; home: number } {
  const ids = [game.away.team.id, game.home.team.id];
  const calls = plays.filter((p) => p.teamId && ids.includes(p.teamId) && isTimeoutCall(p.text));
  const given = new Set(
    plays
      .filter((p) => p.teamId && isRetained(p.text))
      .map((p) => `${p.teamId}|${p.period}|${p.clock}`),
  );
  const counted = calls.filter((p) => !given.has(`${p.teamId}|${p.period}|${p.clock}`));
  const period = game.period || Math.max(0, ...plays.map((p) => p.period));
  const secondsLeft = clockSeconds(game.clock ?? "");

  const left = (teamId: string): number => {
    const mine = counted.filter((p) => p.teamId === teamId);
    if (period > 4)
      return Math.max(0, OVERTIME_TIMEOUTS - mine.filter((p) => p.period === period).length);
    let n = REGULATION_TIMEOUTS - mine.filter((p) => p.period <= 4).length;
    if (period === 4) {
      n = Math.min(n, FOURTH_QUARTER_MAX - mine.filter((p) => p.period === 4).length);
      if (secondsLeft <= 180)
        n = Math.min(
          n,
          LAST_THREE_MINUTES_MAX -
            mine.filter((p) => p.period === 4 && clockSeconds(p.clock) <= 180).length,
        );
    }
    return Math.max(0, n);
  };
  return { away: left(game.away.team.id), home: left(game.home.team.id) };
}

export interface NbaMadeShot {
  play: NbaPlay;
  teamId: string;
  /** Feet across the court (0–50) and from the baseline (0–47), at the basket the team attacks. */
  x: number;
  y: number;
  value: number;
}

/** The most recent made field goal that ESPN placed on the court (free throws are skipped). */
export function latestMadeShot(plays: NbaPlay[]): NbaMadeShot | undefined {
  for (let i = plays.length - 1; i >= 0; i--) {
    const p = plays[i];
    if (!p.scoring || !p.teamId || p.scoreValue < 2 || /free throw/i.test(p.text)) continue;
    if (!p.shot) return undefined; // the newest basket has no spot; don't show an older one
    return { play: p, teamId: p.teamId, x: p.shot.x, y: p.shot.y, value: p.scoreValue };
  }
  return undefined;
}

/** Unanswered points by the team that scored last ("MEM 8-0 run"), when it's 6 or more. */
export function currentRun(plays: NbaPlay[]): { teamId: string; points: number } | undefined {
  let teamId: string | undefined;
  let points = 0;
  for (let i = plays.length - 1; i >= 0; i--) {
    const p = plays[i];
    if (!p.scoring || !p.teamId || p.scoreValue <= 0) continue;
    if (teamId === undefined) teamId = p.teamId;
    if (p.teamId !== teamId) break;
    points += p.scoreValue;
  }
  return teamId && points >= 6 ? { teamId, points } : undefined;
}

const ordinal = (n: number) =>
  n > 4 ? (n === 5 ? "OT" : `${n - 4}OT`) : (["1ST", "2ND", "3RD", "4TH"][n - 1] ?? "");

/** A short badge over the clock: a timeout, the end of a period, or halftime. */
export function liveBadge(
  plays: NbaPlay[],
  game: NbaGame,
  rules: LiveRules = NBA_RULES,
): string | undefined {
  if (/halftime/i.test(game.statusDetail)) return rules.periods === 2 ? "HALFTIME" : "END OF 2ND";
  const last = plays[plays.length - 1];
  if (!last) return undefined;
  if (/^end of /i.test(last.text) || /end of (?:the )?\d/i.test(game.statusDetail))
    return `END OF ${ordinal(last.period || game.period)}`;
  if (isTimeoutCall(last.text) || /official timeout|tv timeout/i.test(last.text)) {
    const team =
      last.teamId === game.away.team.id
        ? game.away.team
        : last.teamId === game.home.team.id
          ? game.home.team
          : null;
    return team ? `TIMEOUT · ${team.abbr}` : "TIMEOUT";
  }
  return undefined;
}

/** True between periods, when the court is shown plain. */
export const isBreak = (game: NbaGame) => /halftime|end of/i.test(game.statusDetail);

/* ---------- who's on the court, the latest action, the shot clock ---------- */

/** A box-score team for the lineup helpers: its players, with ESPN's starter flag. */
export interface LineupTeam {
  teamId: string;
  players: { id: string; starter: boolean }[];
}

/**
 * The five players each team has on the court now: the starters, then every substitution (ESPN lists
 * the player coming in first, the one going out second). A player who takes part in a play this
 * period while not on the court (a substitution ESPN missed, often between periods) is put on, in
 * place of the teammate whose last play is oldest. Returns team id → player ids.
 */
export function onCourt(plays: NbaPlay[], teams: LineupTeam[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const teamOf = new Map<string, string>();
  for (const t of teams) {
    out.set(
      t.teamId,
      t.players
        .filter((p) => p.starter)
        .map((p) => p.id)
        .slice(0, 5),
    );
    for (const p of t.players) teamOf.set(p.id, t.teamId);
  }
  const lastSeen = new Map<string, number>();
  plays.forEach((p, i) => {
    const who = p.who ?? [];
    if (/^substitution$/i.test(p.kind ?? "") || / enters the game for /i.test(p.text)) {
      const [inId, outId] = who;
      const team = teamOf.get(inId ?? "") ?? teamOf.get(outId ?? "");
      const five = team ? out.get(team) : undefined;
      if (!five || !inId) return;
      const next = five.filter((id) => id !== outId && id !== inId);
      next.push(inId);
      out.set(team!, next.slice(-5));
      lastSeen.set(inId, i);
      return;
    }
    // shooter / rebounder / fouler / ball handler (the 2nd participant may be a defender: skip it)
    const id = who[0];
    const team = id ? teamOf.get(id) : undefined;
    if (!id || !team) return;
    lastSeen.set(id, i);
    const five = out.get(team)!;
    if (five.includes(id) || /technical|ejection/i.test(p.kind ?? p.text)) return;
    if (five.length < 5) five.push(id);
    else {
      const stale = [...five].sort((a, b) => (lastSeen.get(a) ?? -1) - (lastSeen.get(b) ?? -1))[0];
      five.splice(five.indexOf(stale), 1, id);
    }
  });
  return out;
}

/** The newest shot, free throw or rebound, for the court. */
export type NbaAction =
  | {
      kind: "shot";
      play: NbaPlay;
      teamId: string;
      x: number;
      y: number;
      made: boolean;
      value: number;
      shooterId?: string;
      /** On a make, the passer (ESPN gives where the shot was taken, not where the pass came from). */
      assistId?: string;
      /** On a miss, the player who blocked it. */
      blockId?: string;
    }
  | {
      kind: "free throw";
      play: NbaPlay;
      teamId: string;
      made: boolean;
      /** "1 of 2", "2 of 2", "technical"… */
      label: string;
      shooterId?: string;
    }
  | {
      kind: "rebound";
      play: NbaPlay;
      teamId?: string;
      offensive: boolean;
      reboundId?: string;
      /** The missed shot it came off: its team and spot (ESPN puts the rebound at the shot's spot). */
      shot?: { teamId: string; x: number; y: number };
    };

const isFreeThrow = (p: NbaPlay) => /free throw/i.test(p.kind ?? p.text);
const isRebound = (p: NbaPlay) => /rebound/i.test(p.kind ?? "");
const isShot = (p: NbaPlay) =>
  !!p.teamId &&
  !isFreeThrow(p) &&
  (p.shooting || !!p.shot) &&
  /shot|jumper|layup|dunk|hook|tip|fadeaway|jump/i.test(`${p.kind ?? ""} ${p.text}`);
const made = (p: NbaPlay) => p.scoring || / makes /i.test(p.text);

/** The latest shot (made or missed), free throw or rebound, skipping substitutions, fouls and timeouts. */
export function latestAction(plays: NbaPlay[]): NbaAction | undefined {
  for (let i = plays.length - 1; i >= 0; i--) {
    const p = plays[i];
    if (isFreeThrow(p) && p.teamId) {
      const label =
        /(\d) of (\d)/i
          .exec(p.kind ?? p.text)
          ?.slice(1, 3)
          .join(" of ") ??
        (/technical/i.test(p.kind ?? p.text)
          ? "technical"
          : /flagrant/i.test(p.text)
            ? "flagrant"
            : "");
      return {
        kind: "free throw",
        play: p,
        teamId: p.teamId,
        made: made(p),
        label,
        shooterId: p.who?.[0],
      };
    }
    if (isRebound(p)) {
      const offensive = /offensive/i.test(p.kind ?? "");
      // the shot it came off: the newest field-goal miss before it
      let shot: { teamId: string; x: number; y: number } | undefined;
      for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
        const q = plays[j];
        if (isShot(q) && q.shot && q.teamId) {
          shot = { teamId: q.teamId, x: q.shot.x, y: q.shot.y };
          break;
        }
        if (isFreeThrow(q) && q.teamId) break;
      }
      return { kind: "rebound", play: p, teamId: p.teamId, offensive, reboundId: p.who?.[0], shot };
    }
    if (isShot(p)) {
      if (!p.shot) return undefined; // no spot for the newest shot: show nothing rather than an older one
      const m = made(p);
      return {
        kind: "shot",
        play: p,
        teamId: p.teamId!,
        x: p.shot.x,
        y: p.shot.y,
        made: m,
        value: m
          ? p.scoreValue || (/three point/i.test(p.text) ? 3 : 2)
          : /three point/i.test(p.text)
            ? 3
            : 2,
        shooterId: p.who?.[0],
        ...(m && p.who?.[1] ? { assistId: p.who[1] } : {}),
        ...(!m && /blocks/i.test(p.text) && p.who?.[1] ? { blockId: p.who[1] } : {}),
      };
    }
  }
  return undefined;
}

/** This period's field-goal attempts that have a court spot (oldest first). */
export function periodShots(plays: NbaPlay[], period: number) {
  return plays
    .filter((p) => p.period === period && isShot(p) && p.shot)
    .map((p) => ({
      id: p.id,
      teamId: p.teamId!,
      x: p.shot!.x,
      y: p.shot!.y,
      made: made(p),
      three: /three point/i.test(p.text),
    }));
}

/**
 * An estimate of the shot clock, from the play-by-play (ESPN doesn't report it): 24 seconds from the
 * last change of possession (a make, the last free throw made, a defensive rebound, a turnover or the
 * start of the period), 14 from an offensive rebound, and at least 14 after a defensive foul or a
 * kicked ball; minus the game time since. Null when it can't be told, or when the game clock is
 * under the shot clock (the shot clock is off).
 */
export function estimateShotClock(
  plays: NbaPlay[],
  game: NbaGame,
  rules: LiveRules = NBA_RULES,
): number | null {
  if (game.status !== "live" || isBreak(game)) return null;
  const now = clockSeconds(game.clock);
  const period = game.period;
  const periodLen = period > rules.periods ? rules.overtimeSeconds : rules.periodSeconds;
  const FULL = rules.shotClock;
  const SHORT = rules.shortReset;
  let resetAt = periodLen;
  let value = FULL;
  const left = (at: number) => value - (resetAt - at);
  for (const p of plays) {
    if (p.period !== period) continue;
    const at = clockSeconds(p.clock);
    const kind = p.kind ?? "";
    const text = p.text;
    if (isFreeThrow(p)) {
      const m = /(\d) of (\d)/i.exec(kind || text);
      if (m && m[1] === m[2] && made(p)) {
        resetAt = at;
        value = FULL;
      }
    } else if (isShot(p) && made(p)) {
      resetAt = at;
      value = FULL;
    } else if (/defensive rebound/i.test(kind)) {
      resetAt = at;
      value = FULL;
    } else if (/offensive rebound/i.test(kind)) {
      // a team rebound off a missed free throw or a shot-clock violation keeps 24: treat all as 14
      resetAt = at;
      value = SHORT;
    } else if (/turnover|steal|jump ball/i.test(kind) || /turnover|steals/i.test(text)) {
      resetAt = at;
      value = FULL;
    } else if (
      /(personal|loose ball|kicked ball|defensive 3-seconds|flagrant)/i.test(`${kind} ${text}`)
    ) {
      // a defensive foul or kicked ball: back up to 14 if under it
      if (left(at) < SHORT) {
        resetAt = at;
        value = SHORT;
      }
    }
  }
  const shot = left(now);
  if (shot < 0 || shot > FULL) return null;
  if (now < shot) return null; // shot clock off
  return Math.floor(shot);
}

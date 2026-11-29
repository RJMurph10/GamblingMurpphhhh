/**
 * One NLL game from the league's own stats feed (nllstatsapp.aordev.com, what nll.com reads):
 * team stats, each player's line, every goal and every penalty. Browser-safe: the server fetches,
 * this file only shapes. scripts/nll/export-feed.mjs writes the same shape for the history branch.
 */

export interface NllMatchTeam {
  code: string;
  score: number | null;
  /** Goals per quarter, then overtimes. */
  q: (number | null)[] | null;
  sog?: number;
  fo?: number;
  fow?: number;
  pp?: number;
  ppg?: number;
  pim?: number;
}

export interface NllMatchPlayer {
  id: number;
  name: string | null;
  team: string | null;
  /** Season position: F, D, T (transition), G. */
  pos: string | null;
  /** Game-day slot; "BN" = dressed but on the bench. */
  dressed: string | null;
  g?: number;
  a?: number;
  pts?: number;
  pim?: number;
  sog?: number;
  lb?: number;
  blk?: number;
  to?: number;
  ct?: number;
  w?: number;
  l?: number;
  ga?: number;
  sv?: number;
  /** Goalie minutes, "mm:ss" or a number of minutes. */
  min?: number | string;
}

export interface NllMatchGoal {
  q: number;
  /** Time left in the quarter. */
  t: string | null;
  team: string | null;
  by: string | null;
  byId: number | null;
  ast: (string | null)[];
  pp: boolean;
  h: number | null;
  a: number | null;
}

export interface NllMatchPenalty {
  q: number;
  t: string | null;
  team: string | null;
  by: string | null;
  what: string | null;
  min: number | null;
}

export interface NllMatch {
  id: number;
  date: string | null;
  week: number | null;
  phase: "REG" | "PO";
  /** "Live", "Complete", "Fixture", ... */
  status: string | null;
  /** Clock for a live game ("Q3 04:12"). */
  clock?: string | null;
  venue: string | null;
  att: number | null;
  home: NllMatchTeam;
  away: NllMatchTeam;
  players: NllMatchPlayer[];
  goals: NllMatchGoal[];
  penalties: NllMatchPenalty[];
}

const STAT: Record<string, string> = {
  GOAL: "g",
  ASSIST_GOAL: "a",
  POINTS: "pts",
  PENALTY_MINUTES: "pim",
  SHOT_ON_GOAL: "sog",
  LOOSE_BALL: "lb",
  BLOCKED_SHOT: "blk",
  TURNOVER: "to",
  TURNOVER_CAUSED: "ct",
  GOALKEEPER_WIN: "w",
  GOALKEEPER_LOSS: "l",
  GOAL_ALLOWED: "ga",
  SAVE: "sv",
  TIME_ON_FIELD_GK: "min",
  FACEOFF: "fo",
  FACEOFF_WIN: "fow",
  POWER_PLAY: "pp",
  GOAL_POWER_PLAY: "ppg",
};

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function statLine(o: Raw | undefined): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(o ?? {})) {
    if (k === "team_cell_data" || v == null) continue;
    const val = typeof v === "object" ? (v.value ?? v.valueDisplay) : v;
    if (val == null || val === "-") continue;
    out[STAT[k] ?? k.toLowerCase()] =
      typeof val === "string" && /^\d+(\.\d+)?$/.test(val) ? Number(val) : val;
  }
  return out;
}

function quarters(b: Raw | undefined): (number | null)[] | null {
  if (!b) return null;
  const q = [b.q1, b.q2, b.q3, b.q4].map((x) => (typeof x === "number" ? x : null));
  for (const k of ["ot1", "ot2", "ot3"]) if (typeof b[k] === "number") q.push(b[k]);
  return q;
}

const clock = (s: unknown) => (typeof s === "string" ? s.slice(0, 5) : null);
const nameOf = (p: Raw | undefined): string | null => p?.fullname ?? p?.displayName ?? null;

/** Shapes the feed's data_type=match record. */
export function compactNllMatch(m: Raw, phase: "REG" | "PO" = "REG"): NllMatch {
  const d: Raw = m.details ?? {};
  const code: Record<string, string> = {
    [d.home?.id]: d.home?.code,
    [d.away?.id]: d.away?.code,
  };
  const roster: Raw = m.players ?? {};
  const players = Object.entries((m.stats_players?.player_stats ?? {}) as Raw)
    .map(([pid, s]): NllMatchPlayer => {
      const r: Raw = roster[pid] ?? {};
      return {
        id: Number(pid),
        name: r.fullname ?? null,
        team: code[r.team_id] ?? null,
        pos: r.positions?.season?.code ?? null,
        dressed: r.positions?.selected?.code ?? null,
        ...statLine(s as Raw),
      };
    })
    .filter((p) => p.team);
  const goals = Object.entries((m.goals ?? {}) as Raw).flatMap(([q, list]) =>
    ((list ?? []) as Raw[]).map((x): NllMatchGoal => ({
      q: Number(q),
      t: clock(x.remaining_time),
      team: code[x.team_id] ?? null,
      by: nameOf(x.player),
      byId: x.player?.id ?? null,
      ast: ((x.assists ?? []) as Raw[]).map(nameOf),
      pp: Boolean(x.power_play_goal),
      h: x.current_score?.home ?? null,
      a: x.current_score?.away ?? null,
    })),
  );
  const penalties = Object.entries((m.penalties ?? {}) as Raw).flatMap(([q, list]) =>
    ((list ?? []) as Raw[]).map((x): NllMatchPenalty => ({
      q: Number(q),
      t: clock(x.remainingTime),
      team: x.squad?.code ?? null,
      by: nameOf(x.player),
      what: x.penaltyName ?? null,
      min: Number(String(x.displayValue ?? "").match(/\d+/)?.[0] ?? 0) || null,
    })),
  );
  const side = (k: "home" | "away"): NllMatchTeam => ({
    code: d[k]?.code ?? "",
    score: d[k]?.score?.score ?? null,
    q: quarters(m.box_score?.[k]),
    ...(statLine(m.stats_squad?.[k]) as Partial<NllMatchTeam>),
  });
  return {
    id: d.id,
    date: d.date?.utcMatchStart ?? null,
    week: d.weekNumber ?? null,
    phase,
    status: d.status?.typeName ?? null,
    clock: d.status?.typeName === "Live" ? (d.status?.remainingDisplay ?? null) : null,
    venue: d.venue?.name ?? null,
    att: d.attendance ?? null,
    home: side("home"),
    away: side("away"),
    players,
    goals,
    penalties,
  };
}

/** Feed team as it appears in the schedule. */
export interface NllFeedSquad {
  code?: string;
  name?: string;
  nickname?: string;
  displayName?: string;
}

const norm = (s?: string) => (s ?? "").toLowerCase().replace(/[^a-z]/g, "");

/** Whether a feed team is this ESPN team (by code, then nickname or full name). */
export function sameNllTeam(
  f: NllFeedSquad | undefined,
  t: { abbr: string; name: string; short: string } | undefined,
): boolean {
  if (!f || !t) return false;
  if (f.code && norm(f.code) === norm(t.abbr)) return true;
  const full = norm(t.name);
  if (f.displayName && norm(f.displayName) === full) return true;
  return Boolean(f.nickname && norm(f.nickname).length > 2 && full.endsWith(norm(f.nickname)));
}

/** Seconds of goalie time from "mm:ss" or a minutes number. */
export const goalieSecs = (min: number | string | undefined): number => {
  if (min == null) return 0;
  if (typeof min === "number") return min * 60;
  const [m, s] = min.split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
};

/** Feed season id for a season start year (2026 = 2026-27 = 226); null where the feed has none. */
export const nllFeedSeasonId = (season: number): number | null =>
  season >= 2022 || season === 2017 ? 200 + (season % 100) : null;

/** A row of the league's own standings. */
export interface NllFeedStanding {
  name: string;
  nickname: string;
  /** "z" clinched first overall, "x" clinched a playoff spot, "y" eliminated; "" none. */
  clinch: string;
  position: number;
}

/**
 * The feed's clinch marks, only when they fit the table: early in a season the feed carries stale marks
 * (every team marked after one game), so they're shown only if z is first place and every x sits
 * above every y. Keyed by team name.
 */
export function trustedClinch(rows: NllFeedStanding[]): Map<string, "x" | "y" | "z"> {
  const marked = rows.filter((r) => r.clinch === "x" || r.clinch === "y" || r.clinch === "z");
  const out = new Map<string, "x" | "y" | "z">();
  if (!marked.length) return out;
  const pos = (c: string) => marked.filter((r) => r.clinch === c).map((r) => r.position);
  const z = pos("z");
  const x = pos("x");
  const y = pos("y");
  if (z.some((p) => p !== 1)) return out;
  if (x.length && y.length && Math.max(...x) > Math.min(...y)) return out;
  for (const r of marked) out.set(r.name, r.clinch as "x" | "y" | "z");
  return out;
}

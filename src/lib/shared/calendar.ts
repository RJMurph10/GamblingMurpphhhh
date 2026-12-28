/**
 * Every day's ★ best bets, all leagues together, for the calendar page. The current seasons come from the
 * same grading as the home page (HomeModel.days); older ones from `calendar-past.json`, a backtest of
 * today's rules at the lines saved then (research/calendar).
 */
import { easternDayOf } from "@/lib/shared/home-dates";

/** [won, lost, pushed, units] */
export type DayRec = [w: number, l: number, p: number, u: number];
/** Eastern date ("2026-12-27") → that day's record. */
export type Days = Record<string, DayRec>;
/** League id → its days. */
export type LeagueDays = Record<string, Days>;
type RecLike = { wins: number; losses: number; pushes: number; units: number };

export const sumRec = (list: DayRec[]): DayRec =>
  list.reduce<DayRec>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]], [0, 0, 0, 0]);

const isEmpty = (r: DayRec) => !r[0] && !r[1] && !r[2];

/** The preseason's own row under each league: league id + this. */
export const PRE = "-pre";
export const PRE_NAMES: Record<string, string> = {
  nfl: "NFL preseason",
  nba: "NBA Summer League",
  nhl: "NHL preseason",
  mlb: "MLB spring training",
};
/** A bet's row on the calendar: exhibition games never mix with a league's regular season. */
export const calendarLeague = (b: { league: string; preseason?: boolean }) =>
  b.preseason ? `${b.league}${PRE}` : b.league;

/** Bets as [when, result, units] added up by Eastern day. */
export function daysOfBets(
  bets: { when: Date | string | number; result: string | null | undefined; units: number }[],
): Days {
  const out: Days = {};
  for (const b of bets) {
    const one: DayRec | null =
      b.result === "win"
        ? [1, 0, 0, b.units]
        : b.result === "loss"
          ? [0, 1, 0, b.units]
          : b.result === "push"
            ? [0, 0, 1, 0]
            : null;
    if (!one) continue;
    const day = easternDayOf(b.when);
    out[day] = sumRec([out[day] ?? [0, 0, 0, 0], one]);
  }
  return out;
}

/** Each day's record from a league's own season grading, run on that day's games alone. */
export function daysOfRows<R>(
  rows: R[],
  when: (r: R) => string | undefined,
  grade: (rows: R[]) => RecLike,
): Days {
  const by = new Map<string, R[]>();
  for (const r of rows) {
    const t = when(r);
    if (!t) continue;
    const day = easternDayOf(t);
    const list = by.get(day);
    if (list) list.push(r);
    else by.set(day, [r]);
  }
  const out: Days = {};
  for (const [day, list] of by) {
    const g = grade(list);
    const rec: DayRec = [g.wins, g.losses, g.pushes, g.units];
    if (!isEmpty(rec)) out[day] = rec;
  }
  return out;
}

export function addDays(...all: Days[]): Days {
  const out: Days = {};
  for (const days of all)
    for (const [d, r] of Object.entries(days)) out[d] = out[d] ? sumRec([out[d], r]) : r;
  return out;
}

/** Past seasons and the current one: a league's current season replaces the saved file from its first day on. */
export function mergeDays(past: LeagueDays, live: LeagueDays): LeagueDays {
  const out: LeagueDays = {};
  for (const league of new Set([...Object.keys(past), ...Object.keys(live)])) {
    const now = live[league] ?? {};
    const first = Object.keys(now).sort()[0] ?? "9999";
    out[league] = {
      ...Object.fromEntries(Object.entries(past[league] ?? {}).filter(([d]) => d < first)),
      ...now,
    };
  }
  return out;
}

/** The record of every day whose date starts with `prefix` ("2026", "2026-12" or a full date). */
export const totalFor = (days: Days, prefix: string): DayRec =>
  sumRec(
    Object.entries(days)
      .filter(([d]) => d.startsWith(prefix))
      .map(([, r]) => r),
  );

/** Each league with bets on a day, most units first. */
export const leaguesOn = (all: LeagueDays, prefix: string): [league: string, rec: DayRec][] =>
  Object.entries(all)
    .map(([l, days]) => [l, totalFor(days, prefix)] as [string, DayRec])
    .filter(([, r]) => !isEmpty(r))
    .sort((a, b) => b[1][3] - a[1][3]);

/** A month's weeks, Sunday first; null pads the days outside it. `month` is "2026-12". */
export function monthWeeks(month: string): (string | null)[][] {
  const [y, m] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** The month `by` months away ("2026-01", -1 → "2025-12"). */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

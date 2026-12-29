/**
 * Where a player-prop pick stands in its game: the player's number so far from the page's own box score (which
 * already refreshes by itself), and what's left before the line. Same stats the picks are graded on
 * (scripts/line-history/prop-grading.mjs).
 */
import type { BoxScoreLine } from "@/data/shared/games";
import { propKey } from "./model-props";

export interface TrackedProp {
  player: string;
  market: string;
  side: "over" | "under";
  line: number;
}
/** The player's number so far; null when he has no line in the box score (yet). */
export type StatNow = (p: TrackedProp) => number | null;

const same = (a: string, b: string) => propKey("", a) === propKey("", b);
/** "7/12" → 7, "" → null. */
const num = (v: string | undefined, part = 0) => {
  const n = v === undefined || v === "" ? NaN : Number(v.split(/(?<=\d)[-/]/)[part]);
  return Number.isFinite(n) ? n : null;
};

type Get = (key: string) => number | null;
/** Adds stats up; a missing one counts as 0 as long as the player has a box score line. */
const plus =
  (...keys: string[]) =>
  (g: Get) =>
    keys.reduce((t, k) => t + (g(k) ?? 0), 0);

const FOOTBALL: Record<string, string[]> = {
  "Pass yds": ["passingYards"],
  "Pass TDs": ["passingTouchdowns"],
  Completions: ["completions/passingAttempts"],
  "Rush yds": ["rushingYards"],
  Carries: ["rushingAttempts"],
  "Rec yds": ["receivingYards"],
  Receptions: ["receptions"],
  "Rush+Rec yds": ["rushingYards", "receivingYards"],
  "Pass+Rush yds": ["passingYards", "rushingYards"],
  "Tackles+Ast": ["totalTackles"],
  Tackles: ["soloTackles"],
  "FGs made": ["fieldGoalsMade/fieldGoalAttempts"],
};

/** NFL and college football. */
export function footballStat(box: BoxScoreLine[]): StatNow {
  return ({ player, market }) => {
    const s = box.find((l) => same(l.name, player))?.stats;
    if (!s) return null;
    if (market === "Pass att") return num(s["completions/passingAttempts"], 1) ?? 0;
    const keys = FOOTBALL[market];
    return keys ? plus(...keys)((k) => num(s[k])) : null;
  };
}

const BASKETBALL: Record<string, string[]> = {
  Points: ["PTS"],
  Rebounds: ["REB"],
  Assists: ["AST"],
  Blocks: ["BLK"],
  Steals: ["STL"],
  Turnovers: ["TO"],
  "3-pointers": ["3PT"],
  "Reb+Ast": ["REB", "AST"],
  "Pts+Reb": ["PTS", "REB"],
  "Pts+Ast": ["PTS", "AST"],
  "Pts+Reb+Ast": ["PTS", "REB", "AST"],
};
// ESPN's "SOG" column is always 0; "S" is shots on goal
const HOCKEY: Record<string, string[]> = { "Shots on goal": ["S"], "Blocked shots": ["BS"] };

type Table = { labels: string[]; rows: { name: string; stats: string[] }[] };
const fromTables =
  (tables: Table[], markets: Record<string, string[]>): StatNow =>
  ({ player, market }) => {
    const keys = markets[market];
    if (!keys) return null;
    for (const t of tables) {
      const row = t.rows.find((r) => same(r.name, player));
      if (row?.stats.length) return plus(...keys)((k) => num(row.stats[t.labels.indexOf(k)]));
    }
    return null;
  };

export const nbaStat = (
  box: { labels: string[]; players: { name: string; stats: string[] }[] }[],
): StatNow =>
  fromTables(
    box.map((t) => ({ labels: t.labels, rows: t.players })),
    BASKETBALL,
  );
export const nhlStat = (
  box: { groups: { labels: string[]; athletes: { name: string; stats: string[] }[] }[] }[],
): StatNow =>
  fromTables(
    box.flatMap((t) => t.groups.map((g) => ({ labels: g.labels, rows: g.athletes }))),
    HOCKEY,
  );

/**
 * Why a player has no number in a finished game: "dnp" when the box score says he didn't play (books void the
 * bet), "none" when he just isn't in it. Football only lists players with a stat, so "none" can also mean he
 * played without one, and then the bet stands. Null when he's listed or the box score hasn't loaded.
 */
export type Missing = "dnp" | "none" | null;
export const missingFrom =
  (rows: { name: string; dnp?: string }[]) =>
  (player: string): Missing => {
    if (!rows.length) return null;
    const row = rows.find((r) => same(r.name, player));
    return !row ? "none" : row.dnp ? "dnp" : null;
  };

export interface Progress {
  text: string;
  /** Share of the line used up, 0 to 1. */
  share: number;
  /** Past the line: good for an over, bad for an under. Yards can still come back, so it isn't a result. */
  past: boolean;
  tone: "good" | "bad" | "even";
  /** Only once the game is over. */
  result: "win" | "loss" | "push" | null;
}

/**
 * The color of every live over/under (owner, Dec 28): an under is winning until the number is passed, whatever the
 * pace says; an over stays plain until it gets there. Nothing recorded yet, or exactly on the number at the end: plain.
 */
export function overUnderTone(
  over: boolean,
  value: number,
  line: number,
  final = false,
): "good" | "bad" | "even" {
  if (value > line) return over ? "good" : "bad";
  if (final) return value === line ? "even" : over ? "bad" : "good";
  return over ? "even" : "good";
}

export function progressOf(p: TrackedProp, now: number | null, final: boolean): Progress | null {
  if (now === null)
    return final
      ? null
      : { text: "No stats yet", share: 0, past: false, tone: "even", result: null };
  const share = Math.max(0, Math.min(1, now / p.line));
  const past = now > p.line;
  if (final)
    return {
      text: `Finished with ${now}`,
      share,
      past,
      tone: overUnderTone(p.side === "over", now, p.line, true),
      result: now === p.line ? "push" : past === (p.side === "over") ? "win" : "loss",
    };
  // the most an under can end on, or the least an over needs
  const goal = p.side === "over" ? Math.floor(p.line) + 1 : Math.ceil(p.line) - 1;
  const left = goal - now;
  const rest =
    p.side === "over"
      ? left > 0
        ? `needs ${left} more`
        : "over the line"
      : past
        ? "over the line"
        : left > 0
          ? `up to ${left} more still wins`
          : left === 0
            ? "no room left"
            : "on the line";
  return {
    text: `${now} so far · ${rest}`,
    share,
    past,
    tone: overUnderTone(p.side === "over", now, p.line),
    result: null,
  };
}

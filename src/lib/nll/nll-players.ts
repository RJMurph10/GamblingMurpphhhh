/**
 * NLL players from the daily file the "NLL game history" job writes (nll-history:site/players-<season>.json,
 * built by scripts/nll/build-players.mjs from the league's own stats feed). Browser-safe.
 */
import { nllSeasonOf, type NllTeam } from "./nll";

export interface NllGoalieLine {
  gp: number;
  /** Starts (the lineup's GT slot). */
  gs: number;
  w: number;
  l: number;
  sv: number;
  ga: number;
  secs: number;
}

/** A player's regular-season totals plus his bio and photo. */
export interface NllPlayerRow {
  id: number;
  n: string;
  /** Feed team code of the last team he played for (or is rostered on). */
  t: string | null;
  /** F, D, T (transition), G. */
  pos: string | null;
  gp: number;
  g: number;
  a: number;
  pts: number;
  sog: number;
  lb: number;
  to: number;
  ct: number;
  blk: number;
  pim: number;
  gk?: NllGoalieLine;
  no?: string | null;
  ht?: string | null;
  wt?: number | null;
  dob?: string | null;
  img?: string | null;
  home?: string | null;
  shoots?: string | null;
}

export interface NllPlayersFile {
  season: string;
  updated: string;
  cols: string[];
  players: NllPlayerRow[];
  /** Game log rows by player id, in `cols` order. */
  logs: Record<string, (number | string)[][]>;
}

/** One game from a player's log. */
export interface NllLogGame {
  match: number;
  date: string;
  playoffs: boolean;
  team: string;
  opp: string;
  home: boolean;
  for: number;
  against: number;
  ot: boolean;
  g: number;
  a: number;
  pts: number;
  sog: number;
  lb: number;
  to: number;
  ct: number;
  blk: number;
  pim: number;
  sv: number;
  ga: number;
  secs: number;
  started: boolean;
}

/** Turns the file's compact log rows back into objects, by the file's own column list. */
export function decodeNllLog(cols: string[], rows: (number | string)[][]): NllLogGame[] {
  return rows.map((r) => {
    const o: Record<string, number | string> = {};
    cols.forEach((c, i) => (o[c] = r[i]));
    return {
      match: Number(o.match),
      date: String(o.date),
      playoffs: o.po === 1,
      team: String(o.team),
      opp: String(o.opp),
      home: o.home === 1,
      for: Number(o.for),
      against: Number(o.against),
      ot: o.ot === 1,
      g: Number(o.g) || 0,
      a: Number(o.a) || 0,
      pts: Number(o.pts) || 0,
      sog: Number(o.sog) || 0,
      lb: Number(o.lb) || 0,
      to: Number(o.to) || 0,
      ct: Number(o.ct) || 0,
      blk: Number(o.blk) || 0,
      pim: Number(o.pim) || 0,
      sv: Number(o.sv) || 0,
      ga: Number(o.ga) || 0,
      secs: Number(o.secs) || 0,
      started: o.started === 1,
    };
  });
}

/** Seasons the player pages offer (start years): the feed's full game records begin in 2022-23. */
export const NLL_PLAYER_SEASONS = Array.from({ length: nllSeasonOf() - 2021 }, (_, i) => 2022 + i);

/** Feed codes that differ from ESPN's, and old franchises' codes for the team that's now there. */
const CODE_ALIAS: Record<string, string> = { SSK: "SAS", ALB: "OSH" };

/** The ESPN team for a feed team code; undefined for a team that's gone (e.g. NY Riptide, Panther City). */
export function nllTeamByCode(
  teams: NllTeam[] | undefined,
  code: string | null | undefined,
): NllTeam | undefined {
  if (!code || !teams) return undefined;
  const c = (CODE_ALIAS[code] ?? code).toUpperCase();
  return teams.find((t) => t.abbr.toUpperCase() === c);
}

export const isGoalieRow = (p: NllPlayerRow) => p.pos === "G" || Boolean(p.gk?.secs);

export const savePct = (sv: number, ga: number) =>
  sv + ga ? (sv / (sv + ga)).toFixed(3).replace(/^0/, "") : "—";

/** Goals against per 60 minutes. */
export const gaa = (ga: number, secs: number) => (secs ? ((ga * 3600) / secs).toFixed(2) : "—");

export const posName = (p: string | null | undefined) =>
  p === "F"
    ? "Forward"
    : p === "D"
      ? "Defense"
      : p === "T"
        ? "Transition"
        : p === "G"
          ? "Goalie"
          : "";

/** Age in whole years on a date. */
export function ageOn(dob: string | null | undefined, at = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  let age = at.getFullYear() - d.getFullYear();
  if (
    at.getMonth() < d.getMonth() ||
    (at.getMonth() === d.getMonth() && at.getDate() < d.getDate())
  )
    age--;
  return age;
}

export type NllLeaderStat = "pts" | "g" | "a" | "sog" | "lb" | "ct" | "blk" | "pim";

/** Skaters sorted by a stat (ties broken by points, then games played). */
export function nllLeaders(
  players: NllPlayerRow[],
  stat: NllLeaderStat,
  perGame = false,
): NllPlayerRow[] {
  const val = (p: NllPlayerRow) => (perGame ? (p.gp ? p[stat] / p.gp : 0) : p[stat]);
  return players
    .filter((p) => !isGoalieRow(p) && p.gp > 0 && (!perGame || p.gp >= 5))
    .sort((a, b) => val(b) - val(a) || b.pts - a.pts || a.gp - b.gp);
}

/** Goalies with enough minutes (a third of the most-played goalie's), best save % first. */
export function nllGoalieLeaders(players: NllPlayerRow[]): NllPlayerRow[] {
  const gs = players.filter((p) => p.gk && p.gk.secs > 0);
  const most = Math.max(0, ...gs.map((p) => p.gk!.secs));
  return gs
    .filter((p) => p.gk!.secs >= most / 3)
    .sort((a, b) => b.gk!.sv / (b.gk!.sv + b.gk!.ga || 1) - a.gk!.sv / (a.gk!.sv + a.gk!.ga || 1));
}

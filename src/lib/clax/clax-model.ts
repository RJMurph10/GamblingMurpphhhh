/**
 * The GamblingCLAX model (built by scripts/clax/model.py into props-site clax/model.json): a totals model
 * and four ★ best-bet rules, each positive in every season with lines (2023-2026). Research and records:
 * GamblingNFL project doc claude/clax-model.md.
 *
 * Saved games carry their prediction and picks (history graded on leave-one-season-out fits). A game the
 * file doesn't have yet (this season's upcoming games) is predicted here from the teams' current rates.
 */
import { useQuery } from "@tanstack/react-query";
import type { ClaxGame } from "./clax";

const FILE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/clax/model-v2.json";

/**
 * The model's picks (Dec 20): one total and one side a game, tiered by how many seasons 2023-2026 the
 * pick made money: ★★ all four, ★ three, lean two or fewer.
 */
export type ClaxRule = "stack" | "altitude" | "model" | "home-dog" | "lean-total" | "road-dog";
/** The original rules (Dec 19), kept as documented history. */
export type ClaxOriginalRule = "cold" | "shooting" | "luck" | "model";
export type ClaxTier = "★★" | "★" | "lean";
/** [rule, side, line, price, result (1 win, 0 loss, 0.5 push, null not played), tier]. */
export type ClaxPick = [
  ClaxRule,
  "over" | "under" | "home" | "away",
  number,
  number | null,
  number | null,
  ClaxTier,
];

export interface ClaxTeamRates {
  n: number;
  ns: number;
  gf: number;
  ga: number;
  fo: number;
  sv: number;
  shp: number;
  pace: number;
  clr: number;
  to: number;
}

export interface ClaxModelFile {
  updated: string;
  season: number;
  model: {
    features: string[];
    mean: number[];
    sd: number[];
    weights: number[];
    intercept: number;
    tempDefault: number;
    trainedOn: number;
    /** The sides model: the home team's result against the spread from the teams' rate gaps. */
    sides?: {
      features: string[];
      mean: number[];
      sd: number[];
      weights: number[];
      intercept: number;
    };
    rules: { coldF: number; shooting: number; luck: number; edge: number; starEdge: number };
  };
  /** id → [predicted total, edge vs the total, picks, every-game picks]. */
  games: Record<string, [number | null, number | null, ClaxPick[], ClaxEvery?]>;
  teams: Record<string, ClaxTeamRates>;
  /** The model's picks: rule → season → [wins, losses, pushes, units]. */
  record: Record<string, Record<string, [number, number, number, number]>>;
  /** The original Dec 19 rules, same shape (history). */
  original?: Record<string, Record<string, [number, number, number, number]>>;
  /** Every-game picks by season: winner / ats / ou → season → [wins, losses, pushes]. */
  every?: Record<EveryKind, Record<string, [number, number, number]>>;
}

export type EveryKind = "winner" | "ats" | "ou";
type Side = "home" | "away";
/**
 * The every-game picks, like the NFL model: [predicted home margin, winner, result, spread side,
 * result, over/under, result] (result 1 win, 0 loss, 0.5 push, null not played). A best bet on the
 * game sets its side.
 */
export type ClaxEvery = [
  number,
  Side,
  number | null,
  Side,
  number | null,
  "over" | "under",
  number | null,
];

export const RULES: Record<ClaxRule, { name: string; what: string; tier: ClaxTier }> = {
  stack: {
    name: "Stacked under",
    what: "2+ under signals agree: cold (< 45°F, outdoors), hot shooting (.600+), model leaning under",
    tier: "★★",
  },
  altitude: {
    name: "Altitude over",
    what: "Denver, Colorado Springs or Salt Lake City, a sea-level visitor, 45°F+ at faceoff (no stack)",
    tier: "★★",
  },
  model: {
    name: "Model total",
    what: "Totals model 1.5+ goals off the posted total (no stack)",
    tier: "★",
  },
  "home-dog": {
    name: "Home underdog",
    what: "Every home underdog against the spread",
    tier: "★★",
  },
  "lean-total": {
    name: "Total lean",
    what: "One under signal alone, or the model 1–1.5 goals off",
    tier: "lean",
  },
  "road-dog": { name: "Unlucky road dog", what: "The same luck gap, on the road", tier: "lean" },
};

/** The original rules as first documented (Dec 19, 2026): research doc claude/clax-model.md. */
export const ORIGINAL_RULES: Record<ClaxOriginalRule, { name: string; what: string }> = {
  cold: { name: "Cold under", what: "Under 45°F at faceoff, outdoors → under" },
  shooting: { name: "Hot-shooting under", what: "Combined shooting % .600+ → under" },
  luck: { name: "Unlucky underdog", what: "Underdog's PDO .040+ lower → underdog spread" },
  model: { name: "Model total", what: "Model 1+ goal off the total" },
};

export function useClaxModel() {
  return useQuery({
    queryKey: ["clax-model"],
    queryFn: async (): Promise<ClaxModelFile | null> => {
      try {
        const r = await fetch(FILE);
        return r.ok ? ((await r.json()) as ClaxModelFile) : null;
      } catch {
        return null;
      }
    },
    staleTime: 30 * 60_000,
  });
}

export interface ClaxModelView {
  predicted: number | null;
  edge: number | null;
  picks: ClaxPick[];
  every: ClaxEvery | null;
  /** Worked out here from the teams' current rates (no saved prediction yet). */
  live: boolean;
}

/** Places at 4,000+ ft and the schools there (kept in step with ALTITUDE in scripts/clax/model.py). */
const ALTITUDE = /denver|colorado springs|air force|usaf|salt lake/i;
const ALTITUDE_TEAMS = new Set(["air-force", "denver", "utah"]);

/** A game at altitude against a visitor from sea level. */
export function altitudeGame(game: ClaxGame): boolean {
  if (ALTITUDE_TEAMS.has(game.away.team.id)) return false;
  return game.location ? ALTITUDE.test(game.location) : ALTITUDE_TEAMS.has(game.home.team.id);
}

/** The model's view of a game: the saved one, or one worked out from the teams' rates. */
export function claxModelFor(
  game: ClaxGame,
  file: ClaxModelFile | null | undefined,
): ClaxModelView | null {
  if (!file) return null;
  const saved = file.games[game.id];
  if (saved)
    return {
      predicted: saved[0],
      edge: saved[1],
      picks: saved[2],
      every: saved[3] ?? null,
      live: false,
    };
  const total = game.odds?.total;
  const spread = game.odds?.spread;
  const h = file.teams[game.home.team.id];
  const a = file.teams[game.away.team.id];
  if (total == null || !h || !a || Math.min(h.ns, a.ns) < 4) return null;
  const m = file.model;
  const temp = game.indoor ? 68 : (game.weather?.tempF ?? m.tempDefault);
  const x: Record<string, number> = {
    s_shp: h.shp + a.shp,
    s_pace: h.pace + a.pace,
    temp,
    total,
    s_gf: h.gf + a.gf,
    s_clr: h.clr + a.clr,
    s_fo: h.fo + a.fo,
    s_to: h.to + a.to,
    d_to: h.to - a.to,
  };
  const diff = m.features.reduce(
    (t, f, i) => t + ((x[f] - m.mean[i]) / m.sd[i]) * m.weights[i],
    m.intercept,
  );
  const r = m.rules;
  const picks: ClaxPick[] = [];
  const cold = !game.indoor && game.weather != null && game.weather.tempF < r.coldF;
  const shooting = h.shp + a.shp >= r.shooting;
  const modelSide = Math.abs(diff) >= r.edge ? (diff > 0 ? "over" : "under") : null;
  const signals = Number(cold) + Number(shooting) + Number(modelSide === "under");
  if (signals >= 2) picks.push(["stack", "under", total, null, null, "★★"]);
  else if (altitudeGame(game) && !cold) picks.push(["altitude", "over", total, null, null, "★★"]);
  else if (Math.abs(diff) >= r.starEdge)
    picks.push(["model", diff > 0 ? "over" : "under", total, null, null, "★"]);
  else if (signals === 1 || modelSide)
    picks.push(["lean-total", modelSide ?? "under", total, null, null, "lean"]);
  if (spread != null && spread > 0) picks.push(["home-dog", "home", spread, null, null, "★★"]);
  else if (spread != null && spread < 0 && h.shp + h.sv - (a.shp + a.sv) >= r.luck)
    picks.push(["road-dog", "away", -spread, null, null, "lean"]);
  let every: ClaxEvery | null = null;
  if (m.sides && spread != null) {
    const sx: Record<string, number> = {
      spread,
      d_gf: h.gf - a.gf,
      d_ga: h.ga - a.ga,
      d_shp: h.shp - a.shp,
      d_sv: h.sv - a.sv,
      d_fo: h.fo - a.fo,
      d_to: h.to - a.to,
      d_clr: h.clr - a.clr,
    };
    const sm = m.sides;
    const ats = sm.features.reduce(
      (t, f, i) => t + ((sx[f] - sm.mean[i]) / sm.sd[i]) * sm.weights[i],
      sm.intercept,
    );
    const margin = -spread + ats;
    let atsSide: Side = ats >= 0 ? "home" : "away";
    let ou: "over" | "under" = diff > 0 ? "over" : "under";
    for (const p of picks) {
      if (p[1] === "home" || p[1] === "away") atsSide = p[1];
      else ou = p[1];
    }
    every = [
      margin,
      margin > 0 || (margin === 0 && spread <= 0) ? "home" : "away",
      null,
      atsSide,
      null,
      ou,
      null,
    ];
  }
  return { predicted: total + diff, edge: diff, picks, every, live: true };
}

/** A rule's record over the given seasons (all when omitted). */
export function ruleRecord(
  file: ClaxModelFile,
  rule: string,
  seasons?: string[],
  book: "record" | "original" = "record",
) {
  const by = (book === "original" ? file.original : file.record)?.[rule] ?? {};
  const keys = seasons ?? Object.keys(by);
  let w = 0;
  let l = 0;
  let p = 0;
  let u = 0;
  for (const k of keys) {
    const v = by[k];
    if (!v) continue;
    w += v[0];
    l += v[1];
    p += v[2];
    u += v[3];
  }
  return { w, l, p, u, roi: w + l ? u / (w + l) : 0 };
}

/** The every-game record over the given seasons (all when omitted). */
export function everyRecord(file: ClaxModelFile, kind: EveryKind, seasons?: string[]) {
  const by = file.every?.[kind] ?? {};
  let w = 0;
  let l = 0;
  let p = 0;
  for (const k of seasons ?? Object.keys(by)) {
    const v = by[k];
    if (!v) continue;
    w += v[0];
    l += v[1];
    p += v[2];
  }
  return { w, l, p, pct: w + l ? w / (w + l) : null };
}

/** The ★ best bets (★★ and ★, not leans) over the given seasons: record and units. */
export function bestBetRecord(file: ClaxModelFile, seasons?: string[]) {
  let w = 0;
  let l = 0;
  let u = 0;
  for (const [rule, info] of Object.entries(RULES)) {
    if (info.tier === "lean") continue;
    const r = ruleRecord(file, rule, seasons);
    w += r.w;
    l += r.l;
    u += r.u;
  }
  return { w, l, u, roi: w + l ? u / (w + l) : 0 };
}

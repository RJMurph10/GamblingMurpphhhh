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
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/clax/model.json";

export type ClaxRule = "cold" | "shooting" | "luck" | "model";
/** [rule, side, line, price, result (1 win, 0 loss, 0.5 push, null not played)]. */
export type ClaxPick = [
  ClaxRule,
  "over" | "under" | "home" | "away",
  number,
  number | null,
  number | null,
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
    rules: { coldF: number; shooting: number; luck: number; edge: number };
  };
  /** id → [predicted total, edge vs the total, picks]. */
  games: Record<string, [number | null, number | null, ClaxPick[]]>;
  teams: Record<string, ClaxTeamRates>;
  /** rule → season → [wins, losses, pushes, units]. */
  record: Record<string, Record<string, [number, number, number, number]>>;
}

export const RULES: Record<ClaxRule, { name: string; what: string }> = {
  cold: { name: "Cold under", what: "Under 45°F at faceoff, outdoors → under" },
  shooting: {
    name: "Hot-shooting under",
    what: "Both teams' shooting % adds to .600+ (4+ games each) → under",
  },
  luck: {
    name: "Unlucky underdog",
    what: "Underdog's shooting % + save % is .040+ below the favorite's → underdog spread",
  },
  model: { name: "Model total", what: "Totals model 1+ goal off the posted total" },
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
  /** Worked out here from the teams' current rates (no saved prediction yet). */
  live: boolean;
}

/** The model's view of a game: the saved one, or one worked out from the teams' rates. */
export function claxModelFor(
  game: ClaxGame,
  file: ClaxModelFile | null | undefined,
): ClaxModelView | null {
  if (!file) return null;
  const saved = file.games[game.id];
  if (saved) return { predicted: saved[0], edge: saved[1], picks: saved[2], live: false };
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
  if (!game.indoor && game.weather && game.weather.tempF < r.coldF)
    picks.push(["cold", "under", total, null, null]);
  if (h.shp + a.shp >= r.shooting) picks.push(["shooting", "under", total, null, null]);
  if (spread != null && spread !== 0) {
    const dogHome = spread > 0;
    const gap = dogHome ? a.shp + a.sv - (h.shp + h.sv) : h.shp + h.sv - (a.shp + a.sv);
    if (gap >= r.luck)
      picks.push(["luck", dogHome ? "home" : "away", dogHome ? spread : -spread, null, null]);
  }
  if (Math.abs(diff) >= r.edge)
    picks.push(["model", diff > 0 ? "over" : "under", total, null, null]);
  return { predicted: total + diff, edge: diff, picks, live: true };
}

/** A rule's record over the given seasons (all when omitted). */
export function ruleRecord(file: ClaxModelFile, rule: string, seasons?: string[]) {
  const by = file.record[rule] ?? {};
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

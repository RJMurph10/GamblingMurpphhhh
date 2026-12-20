/**
 * The GamblingPLL model (built by scripts/pll/model.py into props-site pll/model.json): a totals model
 * and ★ rules, each rule's tier set by its own record (★★ positive all four seasons 2023-2026, ★ three).
 * Early: about 40 lined games a season. Research: GamblingNFL project doc claude/pll-model.md.
 */
import { useQuery } from "@tanstack/react-query";

const FILE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/pll/model.json";

export type PllRule = "model" | "hot" | "altitude" | "home-dog" | "playoff";
export type PllTier = "★★" | "★" | "lean";
/** [rule, side, line, price, result (1 win, 0 loss, 0.5 push, null not played), tier]. */
export type PllPick = [
  PllRule,
  "over" | "under" | "home" | "away",
  number,
  number | null,
  number | null,
  PllTier,
];

export interface PllModelFile {
  updated: string;
  /** game id → [predicted total, edge vs the total, picks]. */
  games: Record<string, [number | null, number | null, PllPick[]]>;
  /** rule → season → [wins, losses, pushes, units]. */
  record: Record<string, Record<string, [number, number, number, number]>>;
  tiers: Record<string, PllTier>;
}

export const PLL_RULES: Record<PllRule, { name: string; what: string }> = {
  model: { name: "Model total", what: "Totals model 1+ goal off the posted total" },
  hot: { name: "Hot over", what: "85°F+ at faceoff → over (when the model has no pick)" },
  altitude: { name: "Altitude under", what: "Denver or Salt Lake City → under" },
  "home-dog": {
    name: "Home underdog",
    what: "Regular season: the listed home team as a moneyline underdog",
  },
  playoff: { name: "Playoff favorite", what: "Playoffs: the moneyline favorite" },
};

export function usePllModel() {
  return useQuery({
    queryKey: ["pll-model"],
    queryFn: async (): Promise<PllModelFile | null> => {
      try {
        const r = await fetch(FILE);
        return r.ok ? ((await r.json()) as PllModelFile) : null;
      } catch {
        return null;
      }
    },
    staleTime: 30 * 60_000,
  });
}

export function pllRuleRecord(f: PllModelFile, rule: string, seasons?: string[]) {
  const by = f.record[rule] ?? {};
  let w = 0;
  let l = 0;
  let u = 0;
  for (const k of seasons ?? Object.keys(by)) {
    const v = by[k];
    if (!v) continue;
    w += v[0];
    l += v[1];
    u += v[3];
  }
  return { w, l, u, roi: w + l ? u / (w + l) : 0 };
}

/**
 * The GamblingPLL model (built by scripts/pll/model.py into props-site pll/model.json): a totals model
 * and ★ rules, each rule's tier set by its own record (★★ positive every season since the rule began, at
 * least three; ★ all but one).
 * Early: about 40 lined games a season. Research: GamblingNFL project doc claude/pll-model.md.
 */
import { useQuery } from "@tanstack/react-query";

const FILE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/pll/model.json";

export type PllRule =
  "model" | "hot" | "altitude" | "faceoff-under" | "home-dog" | "faceoff" | "playoff";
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
  /** The totals model (ridge, goals vs the posted total per SD of each input) and the sides model. */
  model?: {
    features: string[];
    weights: number[];
    trainedOn: number;
    sides?: { features: string[]; weights: number[] };
  };
  /** game id → [predicted total, edge vs the total, picks, every-game picks]. */
  games: Record<string, [number | null, number | null, PllPick[], PllEvery | null]>;
  /** rule → season → [wins, losses, pushes, units]. */
  record: Record<string, Record<string, [number, number, number, number]>>;
  tiers: Record<string, PllTier>;
  /** Every-game picks by season: winner / ats / ou → season → [wins, losses, pushes]. */
  every?: Record<PllEveryKind, Record<string, [number, number, number]>>;
}

export type PllEveryKind = "winner" | "ats" | "ou";
type Side = "home" | "away";
/**
 * The every-game picks, like the NFL model: [predicted home margin, winner, result, spread side,
 * result, over/under, result, home spread, total] (result 1 win, 0 loss, 0.5 push, null not played).
 * A total best bet sets the over/under.
 */
export type PllEvery = [
  number,
  Side,
  number | null,
  Side,
  number | null,
  "over" | "under",
  number | null,
  number,
  number,
];

export const PLL_RULES: Record<PllRule, { name: string; what: string }> = {
  model: { name: "Model total", what: "Totals model 1+ goal off the posted total" },
  hot: { name: "Hot over", what: "85°F+ at faceoff → over (when the model has no pick)" },
  altitude: { name: "Altitude under", what: "Denver or Salt Lake City → under" },
  "faceoff-under": {
    name: "Faceoff under",
    what: "Since 2024: a 10+ point faceoff gap → under, when no stronger total pick",
  },
  "home-dog": {
    name: "Home underdog",
    what: "Regular season: the home team as a moneyline underdog, when its roster agrees (a 3+ bigger one-college group, or a rebuilt roster: 15%+ fewer of last season's players)",
  },
  faceoff: {
    name: "Faceoff edge",
    what: "Since 2024: season faceoff % 10+ points better → moneyline, when there's no home-dog pick",
  },
  playoff: {
    name: "Playoff favorite",
    what: "Playoffs: the moneyline favorite, when there's no faceoff pick",
  },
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

export function pllEveryRecord(f: PllModelFile, kind: PllEveryKind, seasons?: string[]) {
  const by = f.every?.[kind] ?? {};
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
  return { w, l, p };
}

/** The ★ best bets (★★ and ★ rules, not leans) over the given seasons. */
export function pllBestBetRecord(f: PllModelFile, seasons?: string[]) {
  let w = 0;
  let l = 0;
  let u = 0;
  for (const rule of Object.keys(f.record)) {
    if ((f.tiers[rule] ?? "lean") === "lean") continue;
    const r = pllRuleRecord(f, rule, seasons);
    w += r.w;
    l += r.l;
    u += r.u;
  }
  return { w, l, u, roi: w + l ? u / (w + l) : 0 };
}

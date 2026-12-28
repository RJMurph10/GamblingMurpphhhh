/**
 * Live against backtest: each rule's picks made before their games (props-site review/live.json, written by
 * scripts/review/review.mjs) next to the record it got its stars from. Browser-safe.
 */
import {
  LIVE_BETS,
  liveDrop,
  returnOf,
  starsOf,
  TIER_RULES,
  type LiveRecords,
  type TierRule,
  type TierRuleId,
} from "./star-tiers";

export interface LiveFile {
  updated: string;
  rules: LiveRecords;
  /** [toward the pick, against it, all]: where the closing line went. */
  clv?: Partial<Record<string, [number, number, number]>>;
  /** Day of the first live pick. */
  since?: Partial<Record<string, string>>;
  /** Units on the same picks at the best big book and at DraftKings. */
  shop?: { bets: number; best: number; dk: number };
}

export type LiveStatus = "losing" | "behind" | "early" | "ok" | "none";
export interface LiveRow {
  id: TierRuleId;
  rule: TierRule;
  stars: 0 | 1 | 2 | 3;
  won: number;
  lost: number;
  units: number;
  /** Units the backtest's return would have made on the same number of bets. */
  expected: number;
  clv?: [number, number, number];
  status: LiveStatus;
}

export const STATUS_TEXT: Record<LiveStatus, string> = {
  losing: "Lost a star",
  behind: "Losing",
  early: "Too early",
  ok: "Holding up",
  none: "No live picks yet",
};

/** Under LIVE_BETS bets says little either way; after that a rule is ahead, losing, or down enough to lose a star. */
export function liveRows(file: LiveFile | null | undefined): LiveRow[] {
  return (Object.entries(TIER_RULES) as [TierRuleId, TierRule][]).map(([id, rule]) => {
    const live = file?.rules[id];
    const [won, lost, units] = live ?? [0, 0, 0];
    const n = won + lost;
    const status: LiveStatus = !n
      ? "none"
      : liveDrop(id, live)
        ? "losing"
        : n < LIVE_BETS
          ? "early"
          : units < 0
            ? "behind"
            : "ok";
    return {
      id,
      rule,
      stars: rule.tracked ? 0 : starsOf(id),
      won,
      lost,
      units,
      expected: n * returnOf(rule),
      clv: file?.clv?.[id],
      status,
    };
  });
}

export function liveTotal(rows: LiveRow[]) {
  const t = { won: 0, lost: 0, units: 0, expected: 0, toward: 0, against: 0, moves: 0 };
  for (const r of rows) {
    t.won += r.won;
    t.lost += r.lost;
    t.units += r.units;
    t.expected += r.expected;
    if (r.clv) {
      t.toward += r.clv[0];
      t.against += r.clv[1];
      t.moves += r.clv[2];
    }
  }
  return t;
}

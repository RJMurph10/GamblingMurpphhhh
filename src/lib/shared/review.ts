/** Why the picks won and lost: the files scripts/review/review.mjs writes every day. Browser-safe. */
export type WLU = [won: number, lost: number, units: number];
/** Reason → [wins, losses]. */
export type Reasons = Partial<Record<string, [won: number, lost: number]>>;

export interface ReviewPick {
  league: "nba" | "nfl";
  rule: string;
  date: string;
  game: string;
  team?: string;
  text: string;
  price: number;
  result: "win" | "loss";
  reason: string;
  story: string;
}

/** A pregame factor on trial: only picks made after `since` count in `after`. */
export interface Trial {
  rule: string;
  factor: string;
  kind: "worse" | "better";
  since: string;
  before: { with: WLU; without: WLU };
  after: { with: WLU; without: WLU };
  status: "running" | "passed" | "failed";
  decided?: string;
}

export interface ReviewReport {
  updated: string;
  from: string;
  week: { record: WLU; reasons: Reasons };
  season: { record: WLU; reasons: Reasons };
  rules: Record<
    string,
    {
      league: string;
      season: WLU;
      week: WLU;
      live: WLU;
      reasons: Reasons;
      factors: { factor: string; with: WLU; without: WLU; gap: number }[];
    }
  >;
  trials: Trial[];
  picks: ReviewPick[];
}

export const TRIAL_BETS = 50;

/** In the order the page lists them. */
export const REASONS: [key: string, label: string][] = [
  ["close", "Close to the line"],
  ["playedMore", "Played more than usual"],
  ["playedLess", "Played less than usual"],
  ["more", "Usual time, bigger numbers"],
  ["less", "Usual time, smaller numbers"],
  ["overtime", "Overtime"],
  ["clear", "Not close"],
];
export const reasonLabel = (key: string) => REASONS.find((r) => r[0] === key)?.[1] ?? key;

/**
 * NBA model props: rebound and block unders from scripts/nba-props (hourly job), one unit each. Every pick keeps
 * the DraftKings line and price from when it first qualified. Assist unders are tracked but aren't bets.
 */
export type ModelPropPick = {
  id: string;
  date: string;
  game: string;
  player: string;
  team: string;
  market: string;
  side: "under";
  line: number;
  price: number;
  /** projected count, our chance of the under, and that chance minus what the price needs */
  proj: number;
  chance: number;
  edge: number;
  /** 2 = edge over 3 points, 1 = 1 to 3 points, 0 = tracked only */
  stars: 0 | 1 | 2;
  /** the worst price that still leaves a 1-point edge */
  worst: number;
  at: string;
  actual?: number;
  result?: "win" | "loss" | "push" | "void";
};
export type ModelPropsFile = {
  updated: string;
  season: string;
  liveFrom: string;
  picks: ModelPropPick[];
};
export type ModelPropsRecord = { wins: number; losses: number; pushes: number; units: number };

/** Opening lines, one unit a bet, using only what was known before each game. [bets, win %, ROI %, units] */
export const MODEL_PROPS_BACKTEST: Record<1 | 2, [number, number, number, number]> = {
  2: [3483, 59.2, 11.6, 405],
  1: [5797, 55.8, 5.0, 292],
};

const payout = (price: number) => (price > 0 ? price / 100 : 100 / -price);

export function modelPropsRecord(picks: ModelPropPick[]): ModelPropsRecord {
  const r = { wins: 0, losses: 0, pushes: 0, units: 0 };
  for (const p of picks) {
    if (p.result === "win") {
      r.wins += 1;
      r.units += payout(p.price);
    } else if (p.result === "loss") {
      r.losses += 1;
      r.units -= 1;
    } else if (p.result === "push") r.pushes += 1;
  }
  return r;
}

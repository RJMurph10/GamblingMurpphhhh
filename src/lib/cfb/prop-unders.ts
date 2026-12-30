/**
 * College football prop unders, browser-safe types for props-site cfb/prop-unders-<season>.json
 * (scripts/cfb/prop-unders.mjs): the under on QB passing or receiving when a player's season average is 20%+
 * below the line, 4+ games, under −160 or better. Tracked, not a ★ yet: two of its three seasons were graded
 * at assumed prices.
 */

/** [wins, losses, pushes, units] at 1 unit a bet */
export type UndersRecord = [number, number, number, number];

/** [date, gameId, game, player, team, market, closing line, under price, season average, actual, result] */
export type UndersPick = [
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  "win" | "loss" | "push",
];

/** proj: projected stat; under: chance of going under the line; edge: expected return at the price. */
export interface ModelView {
  proj: number;
  under: number;
  edge: number;
  pos: string;
}

export interface PostedUnder {
  id: string;
  date: string;
  game: string;
  player: string;
  team: string;
  market: string;
  avg: number;
  games: number;
  /** when it first qualified: the bet as posted */
  first: { at: string; line: number; under: number; book: string | null };
  line: number;
  under: number | null;
  live: boolean;
  best: [number, string] | null;
  /** the projection model's view when the pick was posted */
  model?: ModelView | null;
  actual?: number | null;
  result?: "win" | "loss" | "push" | "void" | null;
}

export interface PropUndersFile {
  season: string;
  updated: string;
  rule: { gap: number; minGames: number; worstPrice: number };
  /** the season replayed at each game's closing line */
  record: UndersRecord;
  /** picks posted before kickoff, at the line and price when first posted */
  live: UndersRecord;
  picks: UndersPick[];
  posted: PostedUnder[];
}

/** [market, projection, season average, line, under price, chance of going under]; the last three once a line is up */
export type ProjectedStat = [string, number, number, number | null, number | null, number | null];
export interface PlayerOutlook {
  id: string;
  game: string;
  date: string;
  rows: ProjectedStat[];
}
export type TrackedUnder = Omit<PostedUnder, "avg" | "games"> & { model: ModelView };

/** props-site cfb/projection-unders-<season>.json: the model's own unders, tracked without a star. */
export interface ModelUndersFile {
  season: string;
  updated: string;
  rule: { edge: number; worstPrice: number };
  live: UndersRecord;
  posted: TrackedUnder[];
  /** by ESPN player id */
  board: Record<string, PlayerOutlook>;
}

/** A quarterback under counts as backed by the model from this return at the posted price. */
export const AGREE_EDGE = 0.1;
/** The chance of going under that puts one on top. */
export const SURE = 0.7;
/** The first games ranked with the model's view; earlier days keep their order. */
const AGREE_FROM = "2026-12-30T12:00Z";

/** Bowls and the playoff: December 14 through January. */
export const isBowl = (when: string) => {
  const day = when.slice(5, 10);
  return day >= "12-14" || day < "02-01";
};

/** Rule records (star-tiers.ts) a quarterback under ranks by when the model likes it too. */
export type Backing = "cfb-prop-sure" | "cfb-prop-both";
type Viewed = Pick<PostedUnder, "market" | "date" | "model">;

/**
 * The rule and the model like the same quarterback under: at a 70%+ chance it ranks above every other one, else by
 * the pair's record. Not in bowls: the backtests behind it (48-9 and 120-42, regular season) say nothing about them,
 * and neither showed an edge there.
 */
export function backing(p: Viewed): Backing | undefined {
  if (p.date < AGREE_FROM || isBowl(p.date) || /^rec/i.test(p.market) || !p.model) return undefined;
  if (p.model.under >= SURE) return "cfb-prop-sure";
  return p.model.edge >= AGREE_EDGE ? "cfb-prop-both" : undefined;
}

/** The model's chance that a pick wins, for ordering equal bets; undefined before it was used. */
export const modelChance = (p: Pick<PostedUnder, "date" | "model">) =>
  p.date >= AGREE_FROM ? p.model?.under : undefined;

/** The backtest behind each tracked under (2024 to 2026, regular season, 1 unit a bet). */
export const MODEL_BACKTEST: { label: string; record: string; units: number; last: number }[] = [
  { label: "WR receiving yards", record: "292-179", units: 77.6, last: 10.4 },
  { label: "RB receiving yards", record: "69-31", units: 29.5, last: 18.0 },
  { label: "TE catches", record: "77-51", units: 17.3, last: -0.8 },
  { label: "RB rushing yards", record: "192-157", units: 12.3, last: -5.0 },
];

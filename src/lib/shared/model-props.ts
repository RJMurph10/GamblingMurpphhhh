/**
 * Model props from scripts/model-props (hourly job), one unit each: NBA rebound and block unders, NHL shots and
 * blocked shots unders. Every pick keeps the DraftKings line and price from when it first qualified.
 */
import { starsOf, type StarCount } from "./star-tiers";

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
  /** NBA edge size as the job saves it: 2 = over 3 points, 1 = 1 to 3. Shown stars: modelPropStars */
  stars: 0 | 1 | 2;
  /** the worst price that still leaves a 1-point edge */
  worst: number;
  /** the line and price on the board at the job's last run */
  now?: [line: number, price: number];
  at: string;
  actual?: number;
  result?: "win" | "loss" | "push" | "void";
};
export type ModelPropsFile = {
  updated: string;
  season: string;
  liveFrom: string;
  picks: ModelPropPick[];
  /** NBA: "gameId|name" of rebound unders the model says to skip (propKey) */
  against?: string[];
  /** NBA: "gameId|player|market" → the best under across the big books this morning */
  best?: Record<string, [line: number, price: number, book: string]>;
};
export type ModelPropsRecord = { wins: number; losses: number; pushes: number; units: number };

export type ModelPropsLeague = "nba" | "nhl";
export type ModelPropsGroup = {
  /** "★★" for proven groups; empty for ones still being tracked */
  stars: string;
  label: string;
  test: (p: ModelPropPick) => boolean;
  /** backtest at the saved lines, one unit a bet: win %, ROI %, bets */
  past: [number, number, number];
};

/** What each league's job looks for, with its backtest (only what was known before each game). */
export const MODEL_PROPS: Record<
  ModelPropsLeague,
  { groups: ModelPropsGroup[]; about: string; caution: string }
> = {
  nba: {
    groups: [
      {
        stars: "★".repeat(starsOf("nba-prop-strong")),
        label: "edge 3+",
        test: (p) => p.stars === 2,
        past: [57.8, 7.8, 1434],
      },
      {
        stars: "★".repeat(starsOf("nba-prop")),
        label: "edge 1 to 3",
        test: (p) => p.stars === 1,
        past: [57.4, 7.2, 3569],
      },
    ],
    about:
      "Rebound and block unders, saved at the DraftKings line and price when each first qualified. Stars show the size of the edge; every bet is 1 unit. Earlier is better: lines move toward this side twice as often as away from it.",
    caution:
      "Backtest: 2023-24 to now at the last line before each game, using only what was known then. Up in all four seasons. Expect less live. Pass once the line drops or the price goes past the limit: from there they only broke even.",
  },
  nhl: {
    groups: [
      {
        stars: "",
        label: "Shots on goal, edge 3+",
        test: (p) => p.market === "Shots on goal",
        past: [56.6, 11.4, 512],
      },
      {
        stars: "★".repeat(starsOf("nhl-blocks")),
        label: "Blocked shots, edge 1+",
        test: (p) => p.market === "Blocked shots",
        past: [58.8, 4.1, 1430],
      },
      {
        stars: "",
        label: "Goalie saves, edge 2+",
        test: (p) => p.market === "Saves",
        past: [58.1, 9.5, 840],
      },
    ],
    about:
      "Shots on goal, blocked shots and goalie saves unders, saved at the DraftKings line and price when each first qualified. Skaters come from projected ice time, rate and opponent; saves from the shot-quality model. 1 unit each. Take shots and saves early; blocked shots held up closer to the game.",
    caution:
      "Shots and saves are tracked, not ★ yet: shots lines only go back two seasons, and saves are new (December 28, 2026). Blocked shots were up in all three seasons with good lines (2024-25 is left out: its saved lines are wrong). Expect less live than the backtest.",
  },
};

/**
 * Too late to bet an NBA under: the line has dropped (701 of them made −0.4% from there, whether or not the model still
 * liked the new line), or the price is past `worst` (+0.3%). Same line at a fair price: +5.8% (research/props/when_to_pass.md).
 */
export function passNow(p: Pick<ModelPropPick, "line" | "worst" | "now" | "result">): boolean {
  if (!p.now || p.result) return false;
  const [line, price] = p.now;
  return line < p.line || (line === p.line && payout(price) < payout(p.worst));
}

/** A pick's stars, from its rule's record (star-tiers.ts). */
export function modelPropStars(
  league: ModelPropsLeague,
  p: Pick<ModelPropPick, "market" | "stars">,
): StarCount {
  if (league === "nhl") return p.market === "Blocked shots" ? starsOf("nhl-blocks") : 0;
  return p.stars === 2 ? starsOf("nba-prop-strong") : p.stars === 1 ? starsOf("nba-prop") : 0;
}

/** "gameId|name" the way scripts/model-props writes it. */
export const propKey = (gameId: string, player: string) =>
  `${gameId}|${player
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/ /g, "")}`;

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

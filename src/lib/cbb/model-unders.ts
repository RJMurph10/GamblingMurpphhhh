/**
 * Men's college basketball: the projection model's unders on rebounds, assists and 3-pointers, tracked without a star
 * (scripts/cbb/model-unders.mjs → props-site cbb/model-unders-<season>.json). Browser-safe types.
 */
import type { ModelView } from "@/lib/cfb/prop-unders";

export interface CbbModelUnder {
  /** The sportsbook feed's game id. */
  pull: string;
  /** ESPN's game id, once the game is graded. */
  id?: string;
  date: string;
  game: string;
  player: string;
  team: string;
  market: string;
  first: { at: string; line: number; under: number; book: string };
  model: Omit<ModelView, "pos">;
  actual?: number;
  result?: "win" | "loss" | "push" | "void";
}
export interface CbbModelUndersFile {
  season: string;
  updated: string;
  live: [number, number, number, number];
  posted: CbbModelUnder[];
}

/**
 * The pregame outcome tables, one lazily loaded chunk per league (built by scripts/nfl, scripts/nba and
 * scripts/pregame/outcomes.py). Only a game page's Markets tab loads its league's file.
 */
import type { OutcomeTables } from "./pregame";

export type PregameLeague = "nfl" | "nba" | "cbb" | "wcbb" | "cfb" | "nhl" | "clax";

const LOADERS: Record<PregameLeague, () => Promise<{ default: unknown }>> = {
  nfl: () => import("@/data/nfl/pregame-outcomes.json"),
  nba: () => import("@/data/nba/pregame-outcomes.json"),
  cbb: () => import("@/data/cbb/pregame-outcomes.json"),
  wcbb: () => import("@/data/wcbb/pregame-outcomes.json"),
  cfb: () => import("@/data/cfb/pregame-outcomes.json"),
  nhl: () => import("@/data/nhl/pregame-outcomes.json"),
  clax: () => import("@/data/clax/pregame-outcomes.json"),
};

export async function loadPregameTables(league: PregameLeague): Promise<OutcomeTables> {
  return (await LOADERS[league]()).default as OutcomeTables;
}

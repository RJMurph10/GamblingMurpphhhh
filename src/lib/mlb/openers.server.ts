/**
 * The last finished season's opening totals and first-pitch weather, saved with the site. ESPN drops opening
 * totals from finished games, and the ★ unders are graded at the opener, so without these the season has no
 * ★ record at all. The weather saves asking the archive for every park. Add a file each fall.
 */
import SAVED from "@/data/mlb/openers-2026.json";
import type { MlbGame } from "./mlb";
import type { GameWeather } from "./game-day";

type Row = [open: number | null, tempF?: number | null, mph?: number | null, from?: string | null];
const ROWS = SAVED.games as unknown as Record<string, Row>;

/** Finished games with the saved opening total where ESPN's is gone. */
export function withStoredOpeners(games: MlbGame[]): MlbGame[] {
  return games.map((g) => {
    const total = ROWS[g.id]?.[0];
    if (g.status !== "final" || !g.odds || total == null || g.odds.open?.total != null) return g;
    const open = { spread: null, mlHome: null, mlAway: null, ...g.odds.open, total };
    return { ...g, odds: { ...g.odds, open } };
  });
}

/** Recorded first-pitch weather, or undefined when that game isn't saved. */
export function storedWeather(id: string): GameWeather | undefined {
  const r = ROWS[id];
  return r && r.length > 1
    ? { tempF: r[1] ?? null, windMph: r[2] ?? null, windFrom: r[3] ?? null }
    : undefined;
}

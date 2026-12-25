import type { Game } from "@/data/shared/games";

const noSpread = (g: Game) => !g.spread || g.spread === "—";
const noTotal = (g: Game) => !(Number.isFinite(g.total) && g.total > 0);

/**
 * A football game with any missing spread, total or prices taken from the schedule's copy of it, so a game
 * page never shows "—" for a line the dashboard has. Lines the game already has are kept.
 */
export async function withScheduleLines(
  game: Game,
  scheduled: () => Promise<Game | undefined>,
): Promise<Game> {
  if (!noSpread(game) && !noTotal(game)) return game;
  const from = await scheduled().catch(() => undefined);
  if (!from) return game;
  return {
    ...game,
    spread: noSpread(game) ? from.spread : game.spread,
    total: noTotal(game) ? from.total : game.total,
    odds: from.odds || game.odds ? { ...from.odds, ...game.odds } : undefined,
  };
}

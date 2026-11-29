/**
 * Heisman contenders by season, for the ★ "Heisman contender's last game" rule
 * (claude/cfb-heisman-last-game.md): the players at the top of the Heisman odds the week before
 * rivalry week (each team's last regular-season game). Site team ids ("cfb-" + ESPN id).
 *
 * Update every November before rivalry week: the top 5 in the Heisman odds (any major book).
 * A team with two contenders is listed once.
 */
export interface HeismanContender {
  teamId: string;
  player: string;
  /** American odds when the list was taken. */
  odds?: number;
}

export const CFB_HEISMAN: Record<number, HeismanContender[]> = {
  // FanDuel, rivalry week (Bleacher Report / FOX, Nov 28, 2026)
  2026: [
    { teamId: "cfb-194", player: "Jeremiah Smith", odds: -2500 }, // Ohio State
    { teamId: "cfb-254", player: "Devon Dampier", odds: 1600 }, // Utah
    { teamId: "cfb-2390", player: "Darian Mensah" }, // Miami
    { teamId: "cfb-87", player: "CJ Carr" }, // Notre Dame
    { teamId: "cfb-61", player: "Gunner Stockton" }, // Georgia
  ],
};

/** Season (start year) of a game: August–December is that year, January the year before. */
export const cfbSeasonOf = (iso: string | undefined): number | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
};

/** The contender on a team that season, if any. */
export function heismanContender(
  teamId: string,
  season: number | null,
): HeismanContender | undefined {
  if (season === null) return undefined;
  return CFB_HEISMAN[season]?.find((c) => c.teamId === teamId);
}

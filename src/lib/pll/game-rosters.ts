import data from "@/data/pll-game-rosters.json";
import graphics from "@/data/pll-roster-graphics.json";
import type { PllGame, PllSeason } from "./pll";
import { PLL_CLUB_IDS, playerSlug, pllPlayers, sheetGameRoster } from "./player-stats";

/**
 * PLL game-day rosters (2026), from the Lacrosse API's player box scores: everyone with a box-score line
 * dressed that week (scripts/lacrosse/laxapi-rosters.mjs). The feed's box scores from early August on
 * list only a few players, so for those a club's last complete game-day roster stands in, labelled with
 * the game it's from. Where the site owner entered a club's PLL box-score sheet for the game, that
 * sheet's list is used instead of the feed. Where the owner sent the club's game-day roster graphic, that
 * comes first: everyone dressed plus the protected list, checked against the box score.
 */
export interface PllRosterLine {
  name: string;
  num: number | null;
  pos: string;
  college: string | null;
  /**
   * From a roster graphic: "protected" (on the protected list, didn't play), "activated" (on the protected
   * list but in the box score), "noBox" (dressed but no box-score line: no stats, or scratched late),
   * "added" (in the box score but not on the graphic).
   */
  status?: "protected" | "activated" | "noBox" | "added";
}
interface SavedGame {
  date: string;
  clubs: string[];
  rosters: Record<string, { complete: boolean; players: PllRosterLine[] }>;
}
export interface PllGameRoster {
  players: PllRosterLine[];
  /** The players are from this game's own box score. */
  exact: boolean;
  /** When standing in: the date of the game the roster is from. */
  from?: string;
  /** From the club's game-day roster graphic. */
  graphic?: boolean;
}

interface RosterGraphic {
  season: number;
  date: string;
  team: string;
  active: [number | null, string, string][];
  protected: [number | null, string, string][];
}
const posted = (graphics as unknown as { games: RosterGraphic[] }).games;

/** A club's game-day roster from its posted graphic, checked against the game's box score. */
function graphicRoster(teamId: string, date: string): PllGameRoster | undefined {
  const t = new Date(date).getTime();
  // the nearest one (a club can play Friday and Saturday)
  const day = new Date(t - 5 * 3_600_000).toISOString().slice(0, 10); // the game's Eastern date
  const off = (x: RosterGraphic) =>
    x.date === day ? -1 : Math.abs(new Date(`${x.date}T12:00:00Z`).getTime() - t);
  const g = posted
    .filter((x) => (PLL_CLUB_IDS[x.team] ?? x.team) === teamId && off(x) <= 1.5 * DAY)
    .sort((a, b) => off(a) - off(b))[0];
  if (!g) return undefined;
  const box = sheetGameRoster(teamId, date);
  const inBox = new Set((box ?? []).map((p) => playerSlug(p.name)));
  const players = pllPlayers();
  const line = (
    [num, name, pos]: [number | null, string, string],
    status?: PllRosterLine["status"],
  ): PllRosterLine => ({
    name,
    num,
    pos,
    college: players.get(playerSlug(name))?.bio.college ?? null,
    ...(status ? { status } : {}),
  });
  const listed = new Set([...g.active, ...g.protected].map((r) => playerSlug(r[1])));
  return {
    players: [
      ...g.active.map((r) => line(r, box && !inBox.has(playerSlug(r[1])) ? "noBox" : undefined)),
      ...(box ?? [])
        .filter((p) => !listed.has(playerSlug(p.name)))
        .map((p) => ({ ...p, status: "added" as const })),
      ...g.protected.map((r) => line(r, inBox.has(playerSlug(r[1])) ? "activated" : "protected")),
    ],
    exact: true,
    graphic: true,
  };
}

const games = (data as unknown as { games: SavedGame[] }).games;
const DAY = 24 * 3_600_000;

/** A club's roster for a game: its own game-day list, else its last complete one before the game. */
export function gameRoster(
  game: PllGame,
  season: PllSeason | undefined,
  teamId: string,
): PllGameRoster | undefined {
  const club = season?.teams.find((t) => t.id === teamId)?.short;
  if (!club) return undefined;
  const fromGraphic = graphicRoster(teamId, game.date);
  if (fromGraphic) return fromGraphic;
  const sheet = sheetGameRoster(teamId, game.date);
  if (sheet) return { players: sheet, exact: true } satisfies PllGameRoster;
  const t = new Date(game.date).getTime();
  const near = games
    .filter((g) => g.clubs.includes(club) && Math.abs(new Date(g.date).getTime() - t) <= 1.5 * DAY)
    .sort(
      (a, b) => Math.abs(new Date(a.date).getTime() - t) - Math.abs(new Date(b.date).getTime() - t),
    )[0];
  const own = near?.rosters[club];
  if (own?.complete) return { players: own.players, exact: true } satisfies PllGameRoster;
  // stand-in: the club's latest complete roster up to this game (else its nearest one)
  const complete = games.filter((g) => g.rosters[club]?.complete);
  const before = complete.filter((g) => new Date(g.date).getTime() < t - DAY / 2).at(-1);
  const stand = before ?? complete[0];
  if (!stand)
    return own ? ({ players: own.players, exact: true } satisfies PllGameRoster) : undefined;
  return {
    players: stand.rosters[club].players,
    exact: false,
    from: stand.date,
  } satisfies PllGameRoster;
}

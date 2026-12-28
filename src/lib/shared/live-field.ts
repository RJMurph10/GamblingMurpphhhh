import type { Game, PlayByPlayItem } from "@/data/shared/games";
import { isScoreOrKickoffPlay } from "@/lib/shared/use-running-game-clock";

export type FieldSituation = Pick<
  Game,
  "possession" | "possessionText" | "downDistance" | "distance" | "isRedZone"
>;

/** ESPN sometimes writes a team differently in play text than on the scoreboard. */
const ALIAS: Record<string, string> = { LA: "LAR", WAS: "WSH", JAC: "JAX", OAK: "LV" };

const isKickoff = (text: string) => /kicks off|kickoff|touchback/i.test(text);
const isStoppage = (text: string) => /^timeout\b|two-minute warning/i.test(text);

/** The newest play, looking past timeouts and the two-minute warning. */
export const latestPlay = (game: Game): PlayByPlayItem | undefined =>
  game.playByPlay?.find((p) => !isStoppage(p.text));

/** A field goal try, good or not. A fake, or a block run back for a touchdown, isn't one. */
const isFieldGoal = (text: string) =>
  /field goal/i.test(text) && !/touchdown|\bfake|formation/i.test(text);

/** Where a play was snapped, from its header ("4th & 3 at DAL 37"). */
function snapSpot(
  play: PlayByPlayItem,
  game: Game,
  abbrs: { away: string; home: string },
): FieldSituation | null {
  const m = (play.header ?? "")
    .toUpperCase()
    .match(/^(\d(?:ST|ND|RD|TH)) & (\d+|GOAL)\s+AT\s+(?:THE\s+)?(?:([A-Z&]{2,5})\s+)?(\d{1,2})$/);
  if (!m) return null;
  const [away, home] = [abbrs.away.toUpperCase(), abbrs.home.toUpperCase()];
  const side = m[3] === away || m[3] === home ? m[3] : ALIAS[m[3] ?? ""];
  const yard = Number(m[4]);
  if (yard !== 50 && side !== away && side !== home) return null;
  const possession =
    play.teamId === game.awayTeamId ? "away" : play.teamId === game.homeTeamId ? "home" : null;
  if (!possession) return null;
  const inOwnHalf = side === (possession === "away" ? away : home);
  const toGoal = yard === 50 ? 50 : inOwnHalf ? 100 - yard : yard;
  return {
    possession,
    possessionText: yard === 50 ? "50" : `${side} ${yard}`,
    downDistance: `${m[1].toLowerCase()} & ${m[2] === "GOAL" ? "Goal" : m[2]}`,
    distance: m[2] === "GOAL" ? toGoal : Number(m[2]),
    isRedZone: toGoal <= 20,
  };
}

/**
 * The line of scrimmage to draw on the live field, or null for a plain field. After a field goal the
 * kick's line stays up until the other team has the ball. After a touchdown (and its conversion) or a
 * safety, the field is plain until the next snap.
 */
export function fieldSituation(
  game: Game,
  abbrs: { away: string; home: string },
): FieldSituation | null {
  if (/half/i.test(game.clock ?? "")) return null;
  const plays = (game.playByPlay ?? []).filter((p) => !isStoppage(p.text));
  const newest = plays[0];
  if (newest && (newest.scoring || isScoreOrKickoffPlay(newest.text))) {
    const kickoff = isKickoff(newest.text) && !newest.scoring;
    const before = kickoff ? plays.find((p) => !isKickoff(p.text)) : newest;
    if (!before || !isFieldGoal(before.text)) return null;
    // kicked off: the receiving team's first down once ESPN has it
    if (!(kickoff && game.possession && /^1st/i.test(game.downDistance ?? "")))
      return snapSpot(before, game, abbrs);
  }
  return game.possession ? game : null;
}

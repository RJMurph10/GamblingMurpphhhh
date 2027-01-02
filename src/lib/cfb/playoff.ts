/**
 * The College Football Playoff as it fills in: each winner goes into the next round's game as soon as its own game is
 * final (ESPN's listing takes over when it has the team), and a side still open says whose winner it gets. The title
 * game stays off the schedule until the first semifinal is over (owner, January 1, 2027). Pure functions.
 */
import { gameScore, type Game } from "@/data/shared/games";
import type { Team } from "@/data/shared/teams";

const ROUND: [RegExp, "quarter" | "semi" | "title"][] = [
  [/playoff quarterfinal/i, "quarter"],
  [/playoff semifinal/i, "semi"],
  [/playoff national championship/i, "title"],
];
export const playoffRound = (note: string | undefined) =>
  ROUND.find(([re]) => re.test(note ?? ""))?.[1];
/** ESPN's placeholder teams have negative ids. */
export const isOpenSide = (teamId: string) => /^cfb--\d+$/.test(teamId);

const winnerOf = (g: Game): string | null => {
  if (g.status !== "final") return null;
  const s = gameScore(g);
  return s.away === s.home ? null : s.away > s.home ? g.awayTeamId : g.homeTeamId;
};
/** Seeds 1 and 4 share a half of the bracket, 2 and 3 the other. A quarterfinal's better seed is one of the four. */
const halfOf = (g: Game) => {
  const seed = Math.min(g.awayRank ?? 99, g.homeRank ?? 99);
  return seed === 1 || seed === 4 ? 1 : seed === 2 || seed === 3 ? 2 : null;
};

export function fillPlayoff(games: Game[]): Game[] {
  const of = (round: string) => games.filter((g) => playoffRound(g.note) === round);
  const [semis, title] = [of("semi"), of("title")[0]];
  if (!semis.length && !title) return games;
  const refs = new Map<string, Team>(games.flatMap((g) => g.teamRefs ?? []).map((t) => [t.id, t]));
  const ranks = new Map<string, number>();
  for (const g of games)
    for (const [id, r] of [
      [g.awayTeamId, g.awayRank],
      [g.homeTeamId, g.homeRank],
    ] as const)
      if (r && !isOpenSide(id)) ranks.set(id, r);

  /** Puts the feeding games' winners in a game's open sides, and the games still to play on `from`. */
  const fill = (g: Game, feeders: Game[]): Game => {
    const next: Game = { ...g, from: undefined };
    const placed = () => [next.awayTeamId, next.homeTeamId];
    for (const f of feeders) {
      const w = winnerOf(f);
      if (!w || placed().includes(w)) continue;
      const side = (["home", "away"] as const).find((s) => isOpenSide(next[`${s}TeamId`]));
      if (!side) break;
      next[`${side}TeamId`] = w;
      next[`${side}Rank`] = ranks.get(w);
    }
    // what's left to play goes with the open sides, in order
    const left = feeders.filter((f) => f.status !== "final");
    for (const s of ["away", "home"] as const)
      if (isOpenSide(next[`${s}TeamId`])) {
        const f = left.shift();
        if (f && !isOpenSide(f.awayTeamId) && !isOpenSide(f.homeTeamId))
          next.from = {
            ...next.from,
            [s]: { teams: [f.awayTeamId, f.homeTeamId], when: f.kickoffIso },
          };
      }
    const ids = [...placed(), ...Object.values(next.from ?? {}).flatMap((x) => x.teams)];
    next.teamRefs = ids.map((id) => refs.get(id)).filter((t): t is Team => !!t);
    // a side nobody has won yet isn't a small school
    if (
      !placed().some(isOpenSide) &&
      placed().some((id, i) => id !== [g.awayTeamId, g.homeTeamId][i])
    )
      next.fcs = false;
    if (!next.from) delete next.from;
    return next;
  };

  const quarters = of("quarter");
  const filled = new Map<string, Game>();
  for (const g of semis) {
    if (![g.awayTeamId, g.homeTeamId].some(isOpenSide)) continue;
    const teams = [g.awayTeamId, g.homeTeamId];
    const first = quarters.find((q) => teams.includes(winnerOf(q) ?? ""));
    const half = first && halfOf(first);
    const other = semis.find((s) => s.id !== g.id);
    const taken = other
      ? quarters.filter((q) => [other.awayTeamId, other.homeTeamId].includes(winnerOf(q) ?? ""))
      : [];
    // the other semifinal has both its teams, so the quarterfinals left are this one's; else go by seed.
    // No team in yet: which half it is can't be told.
    const feeders =
      taken.length === 2
        ? quarters.filter((q) => !taken.includes(q))
        : half
          ? quarters.filter((q) => halfOf(q) === half)
          : [];
    if (feeders.length) filled.set(g.id, fill(g, feeders));
  }
  const now = semis.map((g) => filled.get(g.id) ?? g);
  if (title && [title.awayTeamId, title.homeTeamId].some(isOpenSide))
    filled.set(title.id, fill(title, now));
  const hidden = filled.get(title?.id ?? "") ?? title;
  return games
    .map((g) => filled.get(g.id) ?? g)
    .filter(
      (g) => g.id !== title?.id || ![hidden!.awayTeamId, hidden!.homeTeamId].every(isOpenSide),
    );
}

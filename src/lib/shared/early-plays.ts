import type { Game, PlayByPlayItem } from "@/data/shared/games";

/**
 * ESPN's scoreboard has a football play before its game summary does. The server puts the
 * scoreboard's newest play on top of the summary's list, marked `early`; these helpers keep that
 * list in order until the summary catches up.
 */

/** ESPN's play ids count up through a game. Ids that aren't numbers can't be placed. */
export function isNewerPlay(id: string, than: string | undefined): boolean {
  if (!/^\d+$/.test(id)) return false;
  if (than === undefined) return true;
  if (!/^\d+$/.test(than)) return false;
  return BigInt(id) > BigInt(than);
}

/**
 * The refreshed game with any early plays seen on the last refresh that the summary still lacks.
 * The scoreboard only carries one play, so without this a play would vanish when the next one
 * replaced it and come back once the summary had it.
 */
export function keepEarlyPlays(before: Game | null | undefined, next: Game | null): Game | null {
  if (!next || next.status !== "live" || before?.id !== next.id) return next;
  const plays = next.playByPlay ?? [];
  const listed = new Set(plays.map((p) => p.id));
  const summaryNewest = plays.find((p) => !p.early)?.id;
  const kept = (before?.playByPlay ?? []).filter(
    (p) => p.early && !listed.has(p.id) && isNewerPlay(p.id, summaryNewest),
  );
  if (!kept.length) return next;
  const early: PlayByPlayItem[] = [...plays.filter((p) => p.early), ...kept].sort((a, b) =>
    isNewerPlay(a.id, b.id) ? -1 : 1,
  );
  return { ...next, playByPlay: [...early, ...plays.filter((p) => !p.early)] };
}

/** Regulars each women's team is missing (props-site wcbb/out.json, scripts/model-props/college_out.py). */
import type { WcbbGame } from "./wcbb";

export interface WcbbOutFile {
  season: string;
  updated: string;
  /** Game id → team id → minutes missing going into that game. */
  games: Record<string, Record<string, number>>;
  /** Team id → its newest box score, and who sat it out: [name, minutes a game]. */
  teams: Record<string, { last: string; min: number; players: [string, number][] }>;
}

/**
 * Puts the missing minutes on each game: finished games as they stood before tip-off, upcoming games from each
 * team's newest box score. A team whose newest final isn't in the file yet gets nothing, so no pick is made on
 * old news.
 */
export function withOut(games: WcbbGame[], file: WcbbOutFile | null | undefined): WcbbGame[] {
  if (!file) return games;
  const last = new Map<string, WcbbGame>();
  for (const g of games) {
    if (g.status !== "final") continue;
    for (const id of [g.home.team.id, g.away.team.id]) {
      const l = last.get(id);
      if (!l || l.date < g.date) last.set(id, g);
    }
  }
  const upcoming = (id: string) => {
    const t = file.teams[id];
    return t && last.get(id)?.id === t.last ? t.min : undefined;
  };
  return games.map((g) => {
    const saved = file.games[g.id];
    const next = g.status === "scheduled" || g.status === "live";
    const home = saved?.[g.home.team.id] ?? (next ? upcoming(g.home.team.id) : undefined);
    const away = saved?.[g.away.team.id] ?? (next ? upcoming(g.away.team.id) : undefined);
    return home === undefined || away === undefined ? g : { ...g, out: { home, away } };
  });
}

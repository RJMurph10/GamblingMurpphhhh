/**
 * The college projection model's file (scripts/cfb/projections/project.py → props-site cfb/projections.json) and its
 * place on the game page: where the model has a player's stat, it replaces the simpler recent-average projection, so
 * the game and player pages show the same number.
 */
import type { PlayerProjection, ProjStat, StatProjection } from "./cfb-projections";

/** [average outcome, games this season, season average, spread] */
type Projected = [number, number, number, number[]];
export interface ProjectionsFile {
  season: number;
  updated: string;
  /** the percentiles the spread is saved at */
  qs: number[];
  /** markets whose spread is the chance of k or fewer instead */
  small: string[];
  games: { id: string; date: string; name: string }[];
  players: {
    id: string;
    n: string;
    t: string;
    pos: string;
    g: string;
    m: Record<string, Projected>;
  }[];
}

const MARKET: Record<ProjStat, string> = {
  passYds: "Pass yds",
  passTd: "Pass TDs",
  rushYds: "Rush yds",
  rushAtt: "Carries",
  recYds: "Rec yds",
  rec: "Receptions",
};

/** The middle outcome for yards and the average for counts, with the range 8 in 10 games land in. */
export function statOf(file: ProjectionsFile, stat: ProjStat, p: Projected): StatProjection {
  const [mean, , , dist] = p;
  if (file.small.includes(MARKET[stat])) {
    const at = (c: number) =>
      Math.max(
        0,
        dist.findIndex((v) => v >= c),
      );
    return { stat, median: mean, low: at(0.1), high: at(0.9) };
  }
  const q = (n: number) => dist[file.qs.indexOf(n)];
  return { stat, median: /yds$/.test(MARKET[stat]) ? q(50) : mean, low: q(10), high: q(90) };
}

export function withModel<T extends { players: PlayerProjection[] }>(
  own: T,
  file: ProjectionsFile | null,
  gameId: string,
): T {
  const id = gameId.replace(/^espn-/, "");
  const by = new Map((file?.players ?? []).filter((p) => p.g === id).map((p) => [p.id, p]));
  if (!file || !by.size) return own;
  return {
    ...own,
    players: own.players.map((p) => {
      const m = by.get(p.playerId);
      if (!m) return p;
      const have = (Object.keys(MARKET) as ProjStat[]).flatMap((s) => {
        const x = m.m[MARKET[s]];
        return x ? [statOf(file, s, x)] : [];
      });
      const got = new Set(have.map((s) => s.stat));
      return { ...p, stats: [...have, ...p.stats.filter((s) => !got.has(s.stat))] };
    }),
  };
}

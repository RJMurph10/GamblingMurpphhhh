/**
 * The NFL projection model's file (scripts/nfl/projections/project.py → props-site nfl/projections.json) and its place
 * on the props page: where the model has a player's stat it replaces the recent-form projection, and "earlier games"
 * shows the same model on those games. It's learned from every game since 2014, with who's out. Passing yards and
 * passing touchdowns stay on the page's own model: this one didn't beat it there.
 */
import {
  summarizeAccuracy,
  type BacktestPoint,
  type GamePropProjections,
} from "@/lib/shared/player-projection-model";
import { marketByKey, type PropCategory } from "@/lib/shared/prop-model";

/** [projection, low, high] */
type Projected = [number, number, number];
/** [week, opponent, projection, low, high, result] */
type Past = [number, string, number, number, number, number];
export interface NflProjectionsFile {
  season: number;
  updated: string;
  hidden: string[];
  games: { id: string; date: string; name: string }[];
  players: {
    id: string;
    n: string;
    t: string;
    pos: string;
    g: string;
    m: Record<string, Projected>;
    log: Record<string, Past[]>;
  }[];
}

const KEY: Record<string, string> = {
  Receptions: "receptions",
  "Rec yds": "rec_yds",
  Carries: "rush_att",
  "Rush yds": "rush_yds",
  "Pass att": "pass_att",
  Completions: "pass_cmp",
};

export function withNflModel(
  own: GamePropProjections,
  file: NflProjectionsFile | null,
  eventId: string,
): GamePropProjections {
  const id = eventId.replace(/^espn-/, "");
  const by = new Map((file?.players ?? []).filter((p) => p.g === id).map((p) => [p.id, p]));
  if (!file || !by.size) return own;
  const players: GamePropProjections["players"] = {};
  for (const [pid, models] of Object.entries(own.players)) {
    const p = by.get(pid);
    players[pid] = { ...models };
    // a backup quarterback stays at zero, and a player ruled out since the file was made keeps the page's own numbers
    if (!p || own.usage[pid]?.role === "backup" || own.usage[pid]?.ruledOut) continue;
    for (const [market, key] of Object.entries(KEY)) {
      const x = p.m[market];
      const was = models[key];
      if (!x || !was || file.hidden.includes(market)) continue;
      const [projected, lower, upper] = x;
      const history: BacktestPoint[] = (p.log[market] ?? []).map(
        ([week, opponent, proj, lo, hi, actual]) => ({
          week,
          opponent,
          projected: proj,
          lower: lo,
          upper: hi,
          actual,
        }),
      );
      players[pid][key] = {
        projection: {
          form: projected,
          defense: 1,
          script: 1,
          opportunity: 1,
          games: history.length,
          role: own.usage[pid]?.role ?? "starter",
          ...was.projection,
          projected,
          lower,
          upper,
          learned: true,
        },
        accuracy: summarizeAccuracy(history),
        history,
      };
    }
  }
  const all: { category?: PropCategory; point: BacktestPoint }[] = Object.values(players).flatMap(
    (m) =>
      Object.entries(m).flatMap(([key, s]) =>
        s.history.map((point) => ({ category: marketByKey(key)?.category, point })),
      ),
  );
  const byCategory: GamePropProjections["accuracy"]["byCategory"] = {};
  for (const c of new Set(all.map((x) => x.category)))
    if (c)
      byCategory[c] = summarizeAccuracy(all.filter((x) => x.category === c).map((x) => x.point));
  return {
    ...own,
    players,
    accuracy: { overall: summarizeAccuracy(all.map((x) => x.point)), byCategory },
  };
}

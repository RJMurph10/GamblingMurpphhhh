/**
 * A league's ★ best bets for the season, as its dashboard and the home page count them: the ★ picks on games
 * plus the ★ player props. Games and props from before a rule went live are filled in at the lines and prices
 * saved then (`filled`), so every league covers its whole season. 1 unit a bet, each bet once.
 */
import { tally, type Tally } from "@/lib/shared/model-tabs";
import { mergePropPicks, propTally, type PropPick } from "@/lib/shared/prop-picks";

export type Rec = { wins: number; losses: number; pushes: number; units: number };
export const tallyOf = (r: Rec): Tally => ({
  ...tally([]),
  w: r.wins,
  l: r.losses,
  p: r.pushes,
  u: r.units,
  n: r.wins + r.losses,
});
export const recOf = (t: Tally): Rec => ({ wins: t.w, losses: t.l, pushes: t.p, units: t.u });
export const addTallies = (a: Tally, b: Tally): Tally => ({
  w: a.w + b.w,
  l: a.l + b.l,
  p: a.p + b.p,
  u: a.u + b.u,
  n: a.n + b.n,
});

/** The graded ★ props, each bet once. */
export const starProps = (picks: PropPick[]) =>
  mergePropPicks(picks.filter((p) => p.stars > 0 && p.result && p.result !== "void"));

export interface SeasonBest {
  all: Tally;
  lines: Tally;
  props: Tally;
  /** The props from before their rule went live. */
  filled: Tally;
  /** `all` a week ago, when the league gave its lines record from then. */
  weekAgo: Tally | null;
}
export function seasonBest(
  lines: Rec,
  picks: PropPick[],
  weekAgo?: { lines: Rec; at: Date } | null,
): SeasonBest {
  const stars = starProps(picks);
  const game = tallyOf(lines);
  const props = propTally(stars);
  const before = weekAgo ? stars.filter((p) => Date.parse(p.when) < weekAgo.at.getTime()) : [];
  return {
    all: addTallies(game, props),
    lines: game,
    props,
    filled: propTally(stars.filter((p) => p.backtest)),
    weekAgo: weekAgo ? addTallies(tallyOf(weekAgo.lines), propTally(before)) : null,
  };
}

/** A units-over-time line ([time, units so far]) with the ★ props added on the day they finished. */
export function addPropPoints(points: [number, number][], picks: PropPick[]): [number, number][] {
  const done = starProps(picks)
    .map((p) => [Date.parse(p.when) + 3 * 3_600_000, p.units] as const)
    .sort((a, b) => a[0] - b[0]);
  if (!done.length) return points;
  const lines = [...points].sort((a, b) => a[0] - b[0]);
  // the props' own days too: they can start before, or run past, the league's game picks
  const days = new Map(done.map(([t]) => [Math.floor(t / 86_400_000), t]));
  const times = [...new Set([...lines.map((p) => p[0]), ...days.values()])].sort((a, b) => a - b);
  let i = 0;
  let j = 0;
  let game = 0;
  let props = 0;
  return times.map((t) => {
    while (i < lines.length && lines[i][0] <= t) game = lines[i++][1];
    while (j < done.length && done[j][0] <= t) props += done[j++][1];
    return [t, game + props];
  });
}

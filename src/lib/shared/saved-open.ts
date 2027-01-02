/** A basketball game's opening line as the season files keep it (scripts/cbb/build-season.mjs), with its prices. */
export interface SavedOpen {
  spread: number | null;
  total: number | null;
  spreadOddsHome?: number | null;
  spreadOddsAway?: number | null;
  overOdds?: number | null;
  underOdds?: number | null;
}

/** [home spread, total, home spread price, away, over, under]; files from before January 2027 have only the first two. */
export const savedOpen = (o: readonly (number | null)[]): SavedOpen => ({
  spread: o[0] ?? null,
  total: o[1] ?? null,
  ...(o.slice(2).some((x) => x != null)
    ? {
        spreadOddsHome: o[2] ?? null,
        spreadOddsAway: o[3] ?? null,
        overOdds: o[4] ?? null,
        underOdds: o[5] ?? null,
      }
    : {}),
});

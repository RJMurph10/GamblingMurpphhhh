import { describe, expect, it } from "vitest";
import ts2019 from "@/data/pll-team-stats-2019.json";
import ts2020 from "@/data/pll-team-stats-2020.json";
import results from "@/data/pll-2019-2021.json";
import { PLL_CLUB_IDS } from "@/lib/pll/player-stats";

/**
 * 2019 and 2020 have no play-by-play or box sheets on the site, so the team sheets are checked against
 * the official results and against themselves.
 */
type File = {
  fields: [string, string, string, string][];
  games: { date: string; home: string; away: string; file: string; stats: (number | null)[][] }[];
};
type Result = {
  date: string;
  season: number;
  phase: string;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
};
const all = (results as { games: Result[] }).games;

/**
 * 2019 games where a side's shots on goal are one off the other goalie's saves + goals (the PLL's own
 * numbers; the sheet is kept). File → clubs whose shots on goal are off.
 */
const SOG_OFF_BY_ONE: Record<string, string[]> = {
  "6_8 Redwoods vs Archers.xlsx": ["Redwoods", "Archers"],
  "6_15 Archers vs Whipsnakes.xlsx": ["Archers", "Whipsnakes"],
  "6_15 Chaos vs Redwoods.xlsx": ["Chaos", "Redwoods"],
  "8_10 Chrome vs Whipsnakes.xlsx": ["Whipsnakes"],
  "8_10 Redwoods vs Chaos.xlsx": ["Redwoods", "Chaos"],
};

describe.each([
  [2019, ts2019 as unknown as File, 30, "regular"],
  [2020, ts2020 as unknown as File, 20, "champ"],
])("PLL team stats %i", (season, file, count, phase) => {
  const at = (k: string) => file.fields.findIndex((f) => f[0] === k);
  const games = all.filter((g) => g.season === season);

  it(`has all ${count} ${phase === "regular" ? "regular-season" : "Championship Series"} games`, () => {
    expect(file.games).toHaveLength(count);
    expect(games.filter((g) => g.phase === phase)).toHaveLength(count);
  });

  it.each(file.games.map((g) => [g.file, g] as const))(
    "%s matches the result and adds up",
    (_, g) => {
      const r = games.filter(
        (x) =>
          x.date.slice(0, 10) === g.date &&
          new Set([x.home, x.away]).has(PLL_CLUB_IDS[g.home]) &&
          new Set([x.home, x.away]).has(PLL_CLUB_IDS[g.away]),
      );
      expect(r).toHaveLength(1);
      const score = { [r[0].home]: r[0].homeScore, [r[0].away]: r[0].awayScore };
      const n = (k: string, side: number) => g.stats[at(k)][side] as number;
      for (const [side, club] of [
        [0, g.home],
        [1, g.away],
      ] as const) {
        expect(n("score", side)).toBe(score[PLL_CLUB_IDS[club]]);
        expect(n("g1", side) + 2 * n("g2", side)).toBe(n("score", side));
        // this side's shots on goal = the other goalie's saves + this side's goals
        const expected = n("sv", 1 - side) + n("g1", side) + n("g2", side);
        const off = Math.abs(n("sog", side) - expected);
        expect(off).toBe(SOG_OFF_BY_ONE[g.file]?.includes(club) ? 1 : 0);
      }
      // not tracked in 2019 or 2020
      expect(g.stats[at("pass")]).toEqual([null, null]);
    },
  );
});

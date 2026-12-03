import { describe, expect, it } from "vitest";
import ts2020 from "@/data/pll-team-stats-2020.json";
import results from "@/data/pll-2019-2021.json";
import { PLL_CLUB_IDS } from "@/lib/pll/player-stats";

/**
 * 2020 (the Championship Series bubble) has no play-by-play or box sheets, so the team sheets are
 * checked against the official results and against themselves.
 */
describe("PLL team stats 2020", () => {
  const file = ts2020 as unknown as {
    fields: [string, string, string, string][];
    games: { date: string; home: string; away: string; file: string; stats: (number | null)[][] }[];
  };
  const at = (k: string) => file.fields.findIndex((f) => f[0] === k);
  const games = (
    results as {
      games: {
        date: string;
        season: number;
        home: string;
        away: string;
        homeScore: number;
        awayScore: number;
      }[];
    }
  ).games.filter((g) => g.season === 2020);

  it("has 19 of the 20 games (7/26 Atlas vs Waterdogs's sheet was empty)", () => {
    expect(file.games).toHaveLength(19);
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
        // the other side's shots on goal = this goalie's saves + goals allowed
        expect(n("sog", 1 - side)).toBe(n("sv", side) + n("g1", 1 - side) + n("g2", 1 - side));
      }
      // not tracked in 2020
      expect(g.stats[at("pass")]).toEqual([null, null]);
    },
  );
});

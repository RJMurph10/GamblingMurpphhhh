import { describe, expect, it } from "vitest";
import { finalCfbRank, loadPastCfbTeamSeason } from "@/data/cfb/past-seasons";
import { teamById } from "@/data/shared/teams";
import type { Game } from "@/data/shared/games";

const pts = (g: Game) => [g.quarters.away[0]!, g.quarters.home[0]!] as const;
const record = (games: Game[], id: string) => {
  const won = games.filter((g) =>
    g.homeTeamId === id ? pts(g)[1] > pts(g)[0] : pts(g)[0] > pts(g)[1],
  );
  return `${won.length}-${games.length - won.length}`;
};

describe("past college football seasons", () => {
  it("has whole seasons: bowls, the playoff and FCS opponents", async () => {
    for (const [season, id, want] of [
      [2023, "cfb-130", "15-0"],
      [2024, "cfb-194", "14-2"],
      [2019, "cfb-99", "15-0"],
      [2013, "cfb-52", "14-0"],
    ] as const)
      expect(record(await loadPastCfbTeamSeason(season, id), id)).toBe(want);
  });

  it("shows each team's rank when the game was played", async () => {
    const games = await loadPastCfbTeamSeason(2023, "cfb-130");
    const last = games[games.length - 1]!;
    expect([last.awayRank, last.homeRank]).toEqual([2, 1]);
    expect(games[0]!.homeRank).toBe(2);
    expect(games[0]!.awayRank).toBeUndefined();
  });

  it("uses the 2024 playoff's ranks, not its seeds", async () => {
    const boise = await loadPastCfbTeamSeason(2024, "cfb-68");
    const g = boise[boise.length - 1]!;
    expect(g.homeTeamId === "cfb-68" ? g.homeRank : g.awayRank).toBe(9);
  });

  it("has every season's final poll", () => {
    // Florida State, Michigan, Ohio State and Indiana finished No. 1
    for (const [y, id] of [
      [2013, 52],
      [2023, 130],
      [2024, 194],
      [2025, 84],
    ] as const)
      expect(finalCfbRank(y, `cfb-${id}`)).toBe(1);
    expect(finalCfbRank(2023, "cfb-0")).toBeUndefined();
  });

  it("knows FCS opponents by name", async () => {
    // Alabama's November 2022 game with Austin Peay
    const games = await loadPastCfbTeamSeason(2022, "cfb-333");
    expect(games).toHaveLength(13);
    expect(teamById("cfb-2046")?.city).toBe("Austin Peay");
  });
});

import { describe, expect, it } from "vitest";
import { MLB_PAST_SEASONS, loadPastMlbSeason } from "@/data/mlb/past-seasons";
import { buildMlbStandings } from "@/lib/mlb/mlb";

describe("MLB past seasons (team page season picker)", () => {
  it("covers 2010-2025, newest first", () => {
    expect(MLB_PAST_SEASONS[0]).toBe("2025");
    expect(MLB_PAST_SEASONS.at(-1)).toBe("2010");
  });

  it("loads a season with scores and closing lines; records match", async () => {
    const games = await loadPastMlbSeason("2024", []);
    expect(games.length).toBeGreaterThan(2400);
    const lad = buildMlbStandings(games).find((r) => r.team.abbr === "LAD")!;
    expect([lad.wins, lad.losses]).toEqual([98, 64]);
    const withLines = games.filter((g) => g.odds?.mlHome != null && g.odds?.total != null);
    expect(withLines.length / games.length).toBeGreaterThan(0.9);
    expect(await loadPastMlbSeason("1999", [])).toEqual([]);
  });
});

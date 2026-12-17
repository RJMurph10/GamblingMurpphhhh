import { describe, expect, it } from "vitest";
import { WNBA_PAST_SEASONS, loadPastWnbaSeason } from "@/data/wnba/past-seasons";
import { buildWnbaStandings } from "@/lib/wnba/wnba";
import { wnbaLineRecord } from "@/components/wnba/WnbaTeamDetail";

describe("WNBA past seasons (team page season picker)", () => {
  it("covers 2021-2025, newest first", () => {
    expect(WNBA_PAST_SEASONS).toEqual(["2025", "2024", "2023", "2022", "2021"]);
  });

  it("records match the real standings (Cup finals and All-Star games left out)", async () => {
    for (const [season, abbr, w, l] of [
      ["2024", "NY", 32, 8],
      ["2023", "LV", 34, 6],
      ["2021", "CON", 26, 6],
    ] as const) {
      const games = await loadPastWnbaSeason(season, []);
      const st = buildWnbaStandings(
        games.filter((g) => g.part === "reg"),
        [],
      );
      const row = [...st.values()].find((r) => r.team.abbr === abbr)!;
      expect([row.overall.wins, row.overall.losses]).toEqual([w, l]);
      expect(wnbaLineRecord(games, abbr).su).toEqual({ w, l, t: 0 });
    }
  });

  it("nearly every game has a closing spread and total", async () => {
    const games = await loadPastWnbaSeason("2023", []);
    expect(
      games.filter((g) => g.odds?.spread != null && g.odds?.total != null).length / games.length,
    ).toBeGreaterThan(0.95);
  });
});

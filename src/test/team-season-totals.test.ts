import { describe, expect, it, vi } from "vitest";

const stat = (name: string, displayValue: string) => ({ name, displayValue });
const summary = {
  header: {
    competitions: [
      {
        competitors: [
          { team: { id: "25" }, score: "27" },
          { team: { id: "26" }, score: "20" },
        ],
      },
    ],
  },
  boxscore: {
    players: [],
    teams: [
      {
        team: { id: "25", abbreviation: "SF" },
        statistics: [
          stat("totalYards", "400"),
          stat("netPassingYards", "260"),
          stat("rushingYards", "140"),
          stat("totalOffensivePlays", "64"),
          stat("firstDowns", "22"),
          stat("thirdDownEff", "6-12"),
          stat("fourthDownEff", "1-2"),
          stat("redZoneAttempts", "3-4"),
          stat("turnovers", "1"),
          stat("totalPenaltiesYards", "5-40"),
          stat("possessionTime", "32:30"),
        ],
      },
      {
        team: { id: "26", abbreviation: "SEA" },
        statistics: [
          stat("totalYards", "300"),
          stat("turnovers", "3"),
          stat("thirdDownEff", "3-11"),
          stat("possessionTime", "27:30"),
        ],
      },
    ],
  },
};

vi.mock("@/lib/cfb/cfb-espn.server", async (orig) => ({
  ...(await orig<object>()),
  teamForKey: async () => ({ id: "49ers" }),
  teamFeed: () => ({ key: "nfl-SF-test" }),
  scheduleForTeam: async () => [
    { id: "espn-1", status: "final", homeTeamId: "49ers", awayTeamId: "seahawks" },
  ],
  fetchSummaryFor: async () => summary,
}));

describe("team season totals", () => {
  it("adds the team's box-score lines and its opponents'", async () => {
    const { fetchTeamSeasonStats } = await import("@/lib/shared/espn-teams-players.server");
    const s = await fetchTeamSeasonStats("SF");
    expect(s.team?.games).toBe(1);
    expect(s.team?.for).toMatchObject({
      points: 27,
      totalYards: 400,
      plays: 64,
      thirdDownMade: 6,
      thirdDownAtt: 12,
      redZoneMade: 3,
      redZoneAtt: 4,
      penalties: 5,
      penaltyYards: 40,
      possession: 1950,
    });
    expect(s.team?.against).toMatchObject({ points: 20, totalYards: 300, turnovers: 3 });
  });
});

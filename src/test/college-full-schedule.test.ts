import { describe, expect, it } from "vitest";

describe("full team schedule", () => {
  it("adds the games beyond next week with the live poll's ranks", async () => {
    const { withFullSchedule } = await import("@/components/shared/CollegeHoopsTeam");
    const t = (id: string) => ({
      id,
      abbr: id,
      name: id,
      short: id,
      nickname: "",
      color: "#000000",
      logo: "",
      confId: "",
    });
    const game = (
      id: string,
      date: string,
      status: "final" | "scheduled",
      h: string,
      a: string,
    ) => ({
      id,
      date,
      status,
      statusDetail: "",
      period: 0,
      clock: "",
      part: "reg" as const,
      neutral: false,
      conference: false,
      home: { team: t(h), score: null, periods: [] },
      away: { team: t(a), score: null, periods: [] },
    });
    const season = [game("1", "2026-11-03T00:00Z", "final", "127", "9")];
    const espn = [season[0], game("2", "2027-02-01T00:00Z", "scheduled", "127", "150")];
    const out = withFullSchedule(season, espn, { "150": 6 });
    expect(out.map((g) => g.id)).toEqual(["1", "2"]);
    expect((out[1].away as { rank?: number }).rank).toBe(6);
  });
});

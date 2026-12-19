import { describe, expect, it } from "vitest";
import { buildQbRatings, type QbStart } from "@/lib/nfl/qb-ratings";

const start = (week: number, qb: string, name: string, epa: number): QbStart => ({
  season: 2026,
  week,
  teamId: "raiders",
  qb,
  name,
  epaPerDropback: epa,
});

describe("regular starter: most starts in the team's last 4 games", () => {
  // Cousins weeks 1–9, Mendoza weeks 10–14 (the Raiders' 2026)
  const starts = [
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((w) => start(w, "cousins", "Kirk Cousins", 0.05)),
    ...[10, 11, 12, 14].map((w) => start(w, "mendoza", "Fernando Mendoza", -0.1)),
  ];
  const adjust = buildQbRatings(starts);

  it("a new starter with the last 4 starts is the regular, not a QB change", () => {
    const side = adjust({
      season: 2026,
      week: 15,
      homeTeamId: "raiders",
      awayTeamId: "x",
      homeQb: "mendoza",
      homeQbName: "Fernando Mendoza",
    })!.home!;
    expect(side.change).toBe(false);
    expect(side.regularName).toBeUndefined();
  });

  it("the old starter coming back is the change", () => {
    const side = adjust({
      season: 2026,
      week: 15,
      homeTeamId: "raiders",
      awayTeamId: "x",
      homeQb: "cousins",
      homeQbName: "Kirk Cousins",
    })!.home!;
    expect(side).toMatchObject({ change: true, regularName: "Fernando Mendoza" });
  });

  it("one spot start doesn't make a backup the regular", () => {
    const one = buildQbRatings([...starts.slice(0, 9), start(10, "backup", "Backup", -0.2)]);
    const side = one({
      season: 2026,
      week: 11,
      homeTeamId: "raiders",
      awayTeamId: "x",
      homeQb: "cousins",
      homeQbName: "Kirk Cousins",
    })!.home!;
    expect(side.change).toBe(false);
  });
});

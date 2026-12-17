import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { addBox, averages, skipGame } from "../../scripts/wnba/build-player-stats.mjs";

const row = (n: string, tm: string, s: Record<string, string>, dnp = false) => ({
  n,
  tm,
  pos: "G",
  s,
  ...(dnp ? { dnp: true } : {}),
});

describe("WNBA player averages from box scores", () => {
  it("averages per game played, shooting from made / attempted totals", () => {
    const totals = {};
    const ids = { LV: "17" };
    addBox(
      totals,
      {
        "1": row("A", "LV", {
          MIN: "30",
          PTS: "20",
          REB: "10",
          FG: "8-16",
          "3PT": "1-4",
          FT: "3-4",
          AST: "2",
          STL: "1",
          BLK: "2",
          TO: "3",
        }),
      },
      ids,
    );
    addBox(
      totals,
      {
        "1": row("A", "LV", {
          MIN: "34",
          PTS: "30",
          REB: "8",
          FG: "12-20",
          "3PT": "3-6",
          FT: "3-3",
          AST: "4",
          STL: "1",
          BLK: "0",
          TO: "1",
        }),
      },
      ids,
    );
    // didn't play, or zero minutes: not a game played
    addBox(totals, { "1": row("A", "LV", {}, true) }, ids);
    addBox(totals, { "1": row("A", "LV", { MIN: "0", PTS: "0" }) }, ids);
    const [a] = averages(totals);
    expect(a).toMatchObject({
      id: "1",
      teamId: "17",
      teamAbbr: "LV",
      gp: 2,
      min: 32,
      pts: 25,
      reb: 9,
    });
    expect(a.fgPct).toBeCloseTo(20 / 36, 3);
    expect(a.fg3Pct).toBeCloseTo(0.4, 3);
  });

  it("leaves out All-Star games, the Commissioner's Cup final and the playoffs", () => {
    expect(
      skipGame({
        name: "Team Clark at Team Collier",
        season: { type: 2 },
        competitions: [{ notes: [{ headline: "WNBA All-Star Game" }] }],
      }),
    ).toBe(true);
    expect(
      skipGame({
        season: { type: 2 },
        competitions: [{ notes: [{ headline: "Commissioner's Cup Championship" }] }],
      }),
    ).toBe(true);
    expect(skipGame({ season: { type: 3 }, competitions: [{}] })).toBe(true);
    // 2021's final had no label
    expect(skipGame({ id: "401353913", season: { type: 2 }, competitions: [{}] })).toBe(true);
    expect(skipGame({ season: { type: 2 }, competitions: [{}] })).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import tablesJson from "@/data/nba/pregame-outcomes.json";
import { outcomes, pregameView, split, type OutcomeTables } from "@/lib/shared/pregame";
import { consensusLines, projectNbaLines, rateNbaTeams } from "@/lib/nba/pregame-model";

const tables = tablesJson as unknown as OutcomeTables;

describe("NBA pregame model", () => {
  it("takes the median line across books, and the median no-vig chance", () => {
    const c = consensusLines([
      { key: "a", spread: [-6.5, -110, -110], total: [224.5, -110, -110], ml: [-260, 215] },
      { key: "b", spread: [-7, -110, -110], total: [225, -110, -110], ml: [-280, 230] },
      { key: "c", spread: [-6.5, -112, -108], total: [224.5, -105, -115], ml: [-250, 205] },
      { key: "d", spread: null, total: null, ml: null },
    ])!;
    expect(c.homeFavoredBy).toBe(6.5);
    expect(c.total).toBe(224.5);
    expect(c.homeWin!).toBeGreaterThan(0.69);
    expect(c.homeWin!).toBeLessThan(0.72);
    expect([c.homeMoneyline, c.awayMoneyline]).toEqual([-260, 215]);
    expect(c.books).toBe(3);
  });

  it("works near even money, where American odds can't be averaged", () => {
    const c = consensusLines([
      { key: "a", spread: null, total: null, ml: [-105, -115] },
      { key: "b", spread: null, total: null, ml: [105, -125] },
    ])!;
    expect(c.homeWin!).toBeGreaterThan(0.45);
    expect(c.homeWin!).toBeLessThan(0.5);
  });

  it("has no ties, and is 50/50 at the posted line", () => {
    const rows = outcomes(tables, "margin", 4.5);
    expect(rows.find((r) => r.value === 0)?.p ?? 0).toBe(0);
    const v = pregameView(
      tables,
      { homeFavoredBy: 4.5, total: 228.5, homeMoneyline: -180, awayMoneyline: 150 },
      undefined,
    )!;
    const s = split(v.margins, 4.5);
    expect(s.above).toBeCloseTo(s.below, 6);
    expect(v.winFrom).toBe("moneyline");
    expect(v.homeWin!).toBeGreaterThan(0.6);
  });

  it("projects a line from past closing lines, with back-to-backs", () => {
    const games = Array.from({ length: 10 }, (_, i) => ({
      season: "2026-27",
      date: new Date(Date.UTC(2026, 10, 1 + i * 3)).toISOString(),
      home: i % 2 ? "BOS" : "WSH",
      away: i % 2 ? "WSH" : "BOS",
      homeFavoredBy: i % 2 ? 14.5 : -9.5,
      total: 222,
    }));
    const r = rateNbaTeams(games);
    const rested = projectNbaLines(r, "BOS", "WSH");
    expect(rested.homeFavoredBy).toBeGreaterThan(8);
    expect(rested.total).toBeGreaterThan(218);
    const tired = projectNbaLines(r, "BOS", "WSH", { homeBackToBack: true });
    expect(tired.homeFavoredBy).toBe(rested.homeFavoredBy - 2);
    // no line posted: the view uses the projection and takes the win chance from the margin table
    const v = pregameView(tables, undefined, rested)!;
    expect(v.source).toBe("projected");
    expect(v.homeWin!).toBeGreaterThan(0.7);
  });
});

describe("matching the books' team names", () => {
  it("matches ESPN's short names by nickname", async () => {
    const { sameTeam } = await import("@/lib/nba/pregame-model");
    expect(sameTeam("Los Angeles Clippers", { name: "LA Clippers", nickname: "Clippers" })).toBe(
      true,
    );
    expect(
      sameTeam("Portland Trail Blazers", {
        name: "Portland Trail Blazers",
        nickname: "Trail Blazers",
      }),
    ).toBe(true);
    expect(sameTeam("Los Angeles Lakers", { name: "LA Clippers", nickname: "Clippers" })).toBe(
      false,
    );
  });
});

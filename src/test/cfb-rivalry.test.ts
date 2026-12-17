import { describe, expect, it, vi } from "vitest";
import type { Game } from "@/data/shared/games";

// home spread straight from the fixture (team abbreviations aren't loaded in tests)
vi.mock("@/lib/shared/season-pulse", () => ({
  homeLine: (g: { _line?: number }) => g._line ?? null,
}));

import { cfbBestBets, isRivalry } from "@/lib/cfb/cfb-model";

const g = (
  id: string,
  home: string,
  away: string,
  line: number,
  hs: number | null,
  as: number | null,
  extra: object = {},
) =>
  ({
    id,
    week: 13,
    status: hs === null ? "scheduled" : "final",
    homeTeamId: home,
    awayTeamId: away,
    kickoffIso: "2025-11-29T20:30:00Z",
    total: 0,
    _line: line,
    quarters: { home: hs === null ? [] : [hs], away: as === null ? [] : [as] },
    ...extra,
  }) as unknown as Game;

describe("college ★: road team in a rivalry game", () => {
  it("knows the rivalries either way round", () => {
    expect(isRivalry("cfb-333", "cfb-2")).toBe(true); // Alabama–Auburn
    expect(isRivalry("cfb-2", "cfb-333")).toBe(true);
    expect(isRivalry("cfb-333", "cfb-2579")).toBe(false); // Alabama–South Carolina
  });
  it("bets the road team at the spread and grades it", () => {
    // Auburn +10.5 at Alabama, loses by 7: covers
    const picks = cfbBestBets([g("iron", "cfb-333", "cfb-2", -10.5, 28, 21)]);
    const p = picks.find((x) => x.rule === "rivalry")!;
    expect(p.side).toBe("away");
    expect(p.line).toBe(10.5);
    expect(p.result).toBe("win");
    expect(p.miles).toBeLessThan(800);
  });
  it("skips neutral sites and cross-country rivalries", () => {
    expect(
      cfbBestBets([g("rr", "cfb-251", "cfb-201", -3, null, null, { neutralSite: true })]).some(
        (x) => x.rule === "rivalry",
      ),
    ).toBe(false);
    // USC (30) vs Notre Dame (87): ~2,000 miles
    expect(
      cfbBestBets([g("nd", "cfb-30", "cfb-87", -3, null, null)]).some((x) => x.rule === "rivalry"),
    ).toBe(false);
  });
});

describe("college ★ rivalry: line movement", () => {
  it("records the opener and how far the line moved toward the home team", () => {
    // Auburn opened +9.5, now +12.5: the home team took 3 points of money
    const picks = cfbBestBets([
      g("iron2", "cfb-333", "cfb-2", -12.5, null, null, { odds: { homeSpreadOpen: -9.5 } }),
    ]);
    const p = picks.find((x) => x.rule === "rivalry")!;
    expect(p.open).toBe(9.5);
    expect(p.moved).toBe(3);
  });
  it("a move toward the road team is negative, and no opener means no move", () => {
    const toward = cfbBestBets([
      g("i3", "cfb-333", "cfb-2", -7, null, null, { odds: { homeSpreadOpen: -9.5 } }),
    ]);
    expect(toward.find((x) => x.rule === "rivalry")!.moved).toBe(-2.5);
    const none = cfbBestBets([g("i4", "cfb-333", "cfb-2", -7, null, null)]);
    expect(none.find((x) => x.rule === "rivalry")!.moved).toBeUndefined();
  });
});

describe("college ★ picks bet at the opener", () => {
  it("grades the rivalry road team at the opening line", () => {
    // Auburn opened +7.5, closed +10.5, lost by 9: a loss at the opener (a win at the close)
    const p = cfbBestBets([
      g("iron5", "cfb-333", "cfb-2", -10.5, 30, 21, { odds: { homeSpreadOpen: -7.5 } }),
    ]).find((x) => x.rule === "rivalry")!;
    expect(p).toMatchObject({ line: 7.5, result: "loss", moved: 3 });
  });
  it("grades academy unders at the opening total", () => {
    // Army (349) vs Navy (2426): opened 38.5, closed 35.5, 37 points: a win at the opener
    const p = cfbBestBets([
      g("an", "cfb-2426", "cfb-349", -3, 20, 17, { total: 35.5, odds: { totalOpen: 38.5 } }),
    ]).find((x) => x.rule === "academy")!;
    expect(p).toMatchObject({ side: "under", line: 38.5, result: "win" });
  });
});

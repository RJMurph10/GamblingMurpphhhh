import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { marketsOf } from "../../scripts/line-history/sgo-markets.mjs";
import { marketName } from "@/lib/nfl/more-markets";

const odd = (
  statID: string,
  who: string,
  period: string,
  bet: string,
  side: string,
  books: Record<string, object>,
) => ({
  statID,
  statEntityID: who,
  periodID: period,
  betTypeID: bet,
  sideID: side,
  byBookmaker: books,
});

describe("NBA game markets", () => {
  const e = {
    odds: {
      a: odd("points", "all", "1q", "ou", "over", { fanduel: { overUnder: "57.5", odds: "-110" } }),
      b: odd("points", "all", "1q", "ou", "under", {
        fanduel: { overUnder: "57.5", odds: "-110" },
      }),
      c: odd("points", "home", "2q", "sp", "home", { betmgm: { spread: "-1.5", odds: "-105" } }),
      d: odd("points", "away", "2q", "sp", "away", { betmgm: { spread: "1.5", odds: "-115" } }),
      f: odd("firstTo20", "home", "game", "ml", "home", { caesars: { odds: "-130" } }),
      g: odd("firstTo20", "away", "game", "ml", "away", { caesars: { odds: "+100" } }),
      h: odd("points", "home", "game", "ou", "over", {
        draftkings: { overUnder: "115.5", odds: "-112" },
      }),
      i: odd("points", "all", "game", "ou", "over", {
        draftkings: { overUnder: "230.5", odds: "-110" },
      }),
    },
  };
  it("keeps quarters, team totals and races, not the full-game main lines", () => {
    const rows = marketsOf(e);
    expect(rows).toContainEqual(["1q", "ou", "all", "points", { fanduel: [57.5, -110, -110] }]);
    expect(rows).toContainEqual(["2q", "sp", "", "points", { betmgm: [-1.5, -105, -115] }]);
    expect(rows).toContainEqual(["game", "ml", "", "firstTo20", { caesars: [null, -130, 100] }]);
    expect(rows).toContainEqual([
      "game",
      "ou",
      "home",
      "points",
      { draftkings: [115.5, -112, null] },
    ]);
    expect(rows.some((r: unknown[]) => r[0] === "game" && r[2] === "all")).toBe(false);
  });
  it("names the race markets", () => {
    expect(marketName(["game", "ml", "", "firstTo20", {}], "Bulls", "Heat")).toBe(
      "First to 20 points",
    );
    expect(marketName(["1h", "yn", "away", "firstTo50", {}], "Bulls", "Heat")).toBe(
      "Heat first to 50 points?",
    );
  });
});

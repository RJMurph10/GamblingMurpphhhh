import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { steamFlag } from "../../scripts/picks/nba-steam.mjs";

const book = (key: string, line: number, home = -110, away = -110) => ({
  key,
  spread: [line, home, away],
});

describe("NBA line steam", () => {
  it("backs the side the stray book leans to, at the best other number", () => {
    // DraftKings has the home team -3.5 while the rest are -4.5: DraftKings rates the road team higher
    const f = steamFlag([
      book("draftkings", -3.5),
      book("fanduel", -4.5, -110, -105),
      book("betmgm", -4.5),
      book("caesars", -5, -110, -110),
      book("hardrockbet", -4.5),
    ]);
    expect(f).toMatchObject({
      side: "away",
      line: -5,
      book: "Caesars",
      stray: "DraftKings",
      gap: 1,
    });
  });
  it("needs a full point and four books", () => {
    expect(
      steamFlag([
        book("draftkings", -4),
        book("fanduel", -4.5),
        book("betmgm", -4.5),
        book("caesars", -4.5),
      ]),
    ).toBeNull();
    expect(
      steamFlag([book("draftkings", -2.5), book("fanduel", -4.5), book("betmgm", -4.5)]),
    ).toBeNull();
  });
  it("counts Caesars once and ignores books we don't bet at", () => {
    expect(
      steamFlag([
        book("caesars", -2.5),
        book("williamhill", -2.5),
        book("pinnacle", -2.5),
        book("fanduel", -4.5),
        book("betmgm", -4.5),
      ]),
    ).toBeNull();
  });
});

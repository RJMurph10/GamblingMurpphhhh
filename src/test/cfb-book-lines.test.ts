import { describe, expect, it } from "vitest";
import { bookPregameLines } from "@/components/shared/GameDetail";

describe("college football model line from the books", () => {
  it("uses the spread and total most books post, and DraftKings' moneyline", () => {
    const lines = bookPregameLines([
      { key: "draftkings", spread: [1.5, -110, -110], total: [43.5, -110, -110], ml: [105, -125] },
      { key: "fanduel", spread: [1.5, -108, -112], total: [43.5, -110, -110], ml: [102, -122] },
      { key: "betmgm", spread: [2.5, -105, -115], total: [44.5, -110, -110], ml: null },
    ]);
    // home (BYU) +1.5: home favored by −1.5
    expect(lines).toEqual({
      homeFavoredBy: -1.5,
      total: 43.5,
      homeMoneyline: 105,
      awayMoneyline: -125,
    });
  });

  it("returns nothing with no books", () => {
    expect(bookPregameLines([])).toBeNull();
  });
});

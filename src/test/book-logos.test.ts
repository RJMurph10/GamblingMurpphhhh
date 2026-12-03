import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { BOOK_DISPLAY, bookKey } from "@/lib/shared/books";

describe("sportsbook logos", () => {
  it("reads every way the site writes a book", () => {
    expect(bookKey("DraftKings")).toBe("draftkings");
    expect(bookKey("DK")).toBe("draftkings");
    expect(bookKey("williamhill_us")).toBe("caesars");
    expect(bookKey("ESPN BET")).toBe("thescorebet");
    expect(bookKey("theScore Bet")).toBe("thescorebet");
    expect(bookKey("Hard Rock")).toBe("hardrockbet");
    expect(bookKey("365")).toBe("bet365");
    expect(bookKey("Bally Bet")).toBe("ballybet");
    expect(bookKey("Consensus")).toBeNull();
    expect(bookKey(undefined)).toBeNull();
  });

  it("has an icon file for every book it knows", () => {
    for (const k of Object.keys(BOOK_DISPLAY))
      expect(existsSync(`public/books/${k}.png`), k).toBe(true);
  });
});

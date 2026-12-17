import { describe, expect, it } from "vitest";
import { linesFromShop } from "@/lib/nba/nba.server";
import type { NbaGame } from "@/lib/nba/nba";
import type { ShopFile } from "@/lib/shared/best-lines";

const game = {
  id: "1",
  date: "2026-12-17T23:00:00Z",
  status: "scheduled",
  home: { team: { name: "Indiana Pacers", abbr: "IND" } },
  away: { team: { name: "Portland Trail Blazers", abbr: "POR" } },
} as unknown as NbaGame;

describe("upcoming NBA lines from the saved book lines", () => {
  it("takes DraftKings' spread and total, else another book's", () => {
    const file: ShopFile = {
      at: "2026-12-17T14:40:00Z",
      league: "nba",
      games: [
        {
          home: "Indiana Pacers",
          away: "Portland Trailblazers",
          commence: "2026-12-17T23:10:00Z",
          books: [
            {
              key: "fanduel",
              spread: [-4, -110, -110],
              total: [229.5, -110, -110],
              ml: [-180, 150],
            },
            { key: "draftkings", spread: [-4.5, -110, -110], total: null, ml: [-185, 155] },
          ],
        },
      ],
    };
    expect(linesFromShop(file, game)).toEqual({
      spread: -4.5,
      total: 229.5,
      mlHome: -185,
      mlAway: 155,
      provider: "DraftKings",
    });
  });

  it("returns nothing for another game or no file", () => {
    expect(linesFromShop(null, game)).toBeNull();
    expect(
      linesFromShop(
        {
          at: null,
          league: "nba",
          games: [
            { home: "Boston Celtics", away: "Washington Wizards", commence: game.date, books: [] },
          ],
        },
        game,
      ),
    ).toBeNull();
  });
});

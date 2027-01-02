import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module without types
import * as rundown from "../../scripts/line-history/rundown-games.mjs";
import { bestOffers, fullGameRows } from "@/lib/nfl/more-markets";

const price = (p: number, main = true) => ({ price: p, is_main_line: main });

/** A game laid out like The Rundown's v2 events (Panthers @ Canadiens, Dec 5, 2026). */
const event = {
  event_id: "e1",
  event_date: "2026-12-06T00:00:00Z",
  teams: [
    { name: "Florida", mascot: "Panthers", abbreviation: "FLA", is_home: false, is_away: true },
    { name: "Montreal", mascot: "Canadiens", abbreviation: "MON", is_home: true, is_away: false },
  ],
  markets: [
    {
      market_id: 1,
      period_id: 0,
      participants: [
        {
          name: "Montreal Canadiens",
          lines: [
            {
              prices: {
                "19": price(-112),
                "23": price(-108),
                "35": price(-114),
                "99": price(-100),
              },
            },
          ],
        },
        {
          name: "Florida Panthers",
          lines: [{ prices: { "19": price(-108), "23": price(-111), "35": price(-104) } }],
        },
      ],
    },
    {
      market_id: 2,
      period_id: 0,
      participants: [
        {
          name: "Montreal Canadiens",
          lines: [
            { value: "-1.5", prices: { "19": price(225), "23": price(235) } },
            // an alternate line: not the main one
            { value: "-2.5", prices: { "19": price(500, false) } },
          ],
        },
        {
          name: "Florida Panthers",
          lines: [{ value: "+1.5", prices: { "19": price(-280), "23": price(-300) } }],
        },
      ],
    },
    {
      market_id: 3,
      period_id: 0,
      participants: [
        {
          name: "Over",
          lines: [{ value: "6.5", prices: { "28": price(-115), "19": price(-110) } }],
        },
        {
          name: "Under",
          lines: [{ value: "6.5", prices: { "28": price(-105), "19": price(-110) } }],
        },
      ],
    },
    // a first-period market: not the full game
    {
      market_id: 1,
      period_id: 1,
      participants: [{ name: "Montreal Canadiens", lines: [{ prices: { "19": price(150) } }] }],
    },
  ],
};

const { BOOKS, booksOf, etDay, sportsOn, teamName } = rundown;

describe("The Rundown game lines", () => {
  it("names teams the way the books do and uses the site's book keys", () => {
    expect(teamName(event.teams[1])).toBe("Montreal Canadiens");
    // The Rundown's spelling, matched to ESPN's
    expect(teamName({ name: "Portland", mascot: "Trailblazers" })).toBe("Portland Trail Blazers");
    expect(Object.values(BOOKS)).toEqual([
      "draftkings",
      "betmgm",
      "fanduel",
      "espnbet",
      "hardrockbet",
      "caesars",
    ]);
  });

  it("reads each book's full-game moneyline, spread and total (home first; main lines only)", () => {
    const { home, away, books } = booksOf(event);
    expect([home, away]).toEqual(["Montreal Canadiens", "Florida Panthers"]);
    const by = Object.fromEntries(books.map((b: { key: string }) => [b.key, b]));
    expect(by.draftkings).toEqual({
      key: "draftkings",
      ml: [-112, -108],
      spread: [-1.5, 225, -280],
      total: [6.5, -110, -110],
    });
    expect(by.fanduel).toEqual({
      key: "fanduel",
      ml: [-108, -111],
      spread: [-1.5, 235, -300],
      total: null,
    });
    expect(by.caesars).toEqual({ key: "caesars", ml: [-114, -104], spread: null, total: null });
    expect(by.hardrockbet).toEqual({
      key: "hardrockbet",
      ml: null,
      spread: null,
      total: [6.5, -115, -105],
    });
    // an unknown book id is ignored
    expect(books).toHaveLength(4);
  });

  it("feeds the All lines board: best price per side with its book", () => {
    const rows = fullGameRows(booksOf(event).books);
    const ml = rows.find((r) => r[1] === "ml")!;
    const [awayBest, homeBest] = bestOffers(ml);
    expect(homeBest).toMatchObject({ book: "FanDuel", price: -108 });
    expect(awayBest).toMatchObject({ book: "Caesars", price: -104 });
  });

  it("asks for days in Eastern time", () => {
    // 11 PM Central on Dec 4 is Dec 5 in UTC but still Dec 4 in Eastern time
    expect(etDay(0, Date.parse("2026-12-05T05:00:00Z"))).toBe("2026-12-05");
    expect(etDay(0, Date.parse("2026-12-05T04:30:00Z"))).toBe("2026-12-04");
    expect(etDay(1, Date.parse("2026-12-05T04:30:00Z"))).toBe("2026-12-05");
  });
});

describe("sportsOn", () => {
  it("asks for the playoffs, which have their own sport number", () => {
    expect(sportsOn("nfl", "2027-01-03")).toEqual([2]);
    expect(sportsOn("nfl", "2027-01-16")).toEqual([2, 26]);
    expect(sportsOn("nba", "2027-04-20")).toEqual([4, 24]);
    expect(sportsOn("nhl", "2027-05-01")).toEqual([6, 28]);
    expect(sportsOn("mlb", "2027-03-01")).toEqual([3, 30]);
    expect(sportsOn("mlb", "2027-07-01")).toEqual([3]);
    expect(sportsOn("mlb", "2027-10-05")).toEqual([3, 31]);
    expect(sportsOn("cbb", "2027-03-20")).toEqual([5]);
  });
});

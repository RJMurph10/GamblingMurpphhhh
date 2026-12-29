import { describe, expect, it } from "vitest";
import type { UpcomingPropGame } from "@/lib/shared/prop-history.server";
import {
  isWorse,
  lineOf,
  propOf,
  shopOf,
  whereProp,
  type PropBet,
} from "@/lib/shared/where-to-bet";

const team = { abbr: "", name: "" };
const board: UpcomingPropGame[] = [
  {
    id: "1",
    date: "2026-12-29T22:30Z",
    name: "OKST VS CLEM",
    away: team,
    home: team,
    props: [
      // FanDuel has both sides; DraftKings only "220+"
      [
        "Broderick Vehrs",
        "OKST",
        "Pass yds",
        224.5,
        -112,
        -112,
        220.5,
        [[219.5, -110, "DraftKings"]],
      ],
      ["Trent Pearman Jr.", "CLEM", "Pass TDs", 1.5, 144, null, null],
      ["Ayo Adeyi", "CLEM", "Receptions", 3.5, -120, 100, null],
    ],
    bk: { "Broderick Vehrs|Pass yds": "FD" },
    bp: { "Broderick Vehrs|Pass yds": [-112, "FanDuel", -112, "FanDuel"] },
  },
];
const bet = (x: Partial<PropBet> = {}): PropBet => ({
  player: "Broderick Vehrs",
  market: "Pass yds",
  side: "under",
  line: 224.5,
  ...x,
});

describe("where to bet a prop", () => {
  it("names the book that takes the under", () => {
    expect(whereProp(board, bet())).toEqual({ book: "FanDuel", line: 224.5, price: -112 });
  });
  it("uses DraftKings' 220+ for an over 219.5, never for an under", () => {
    expect(whereProp(board, bet({ side: "over", line: 219.5 }))).toEqual({
      book: "DraftKings",
      line: 219.5,
      price: -110,
    });
    expect(whereProp(board, bet({ line: 219.5 }))).toMatchObject({ book: "FanDuel", line: 224.5 });
  });
  it("says none when a book posts only the other side, and nothing when the prop isn't up", () => {
    const tds = bet({ player: "Trent Pearman", market: "Pass TDs", line: 1.5 });
    expect(whereProp(board, tds)).toBe("none");
    expect(whereProp(board, { ...tds, side: "over" })).toMatchObject({ book: "DraftKings" });
    expect(whereProp(board, bet({ player: "Someone Else" }))).toBeNull();
    expect(whereProp(board, bet(), "2027-01-05T22:30Z")).toBeNull();
  });
  it("knows when the line has moved the wrong way", () => {
    const w = { book: "FanDuel", line: 220.5, price: -110 };
    expect(isWorse(bet(), w)).toBe(true);
    expect(isWorse(bet({ side: "over" }), w)).toBe(false);
  });
});

describe("reading bets back", () => {
  it("reads the number out of a game bet", () => {
    expect(["Under 165.5", "IND +7.5 (−110)", "−3", "CHI PK", "IND ML"].map(lineOf)).toEqual([
      165.5,
      7.5,
      -3,
      0,
      null,
    ]);
  });
  it("reads a prop out of a top bet", () => {
    expect(
      propOf({
        key: "nba|2026-12-29|jalensuggs|Rebounds|under",
        player: "Jalen Suggs",
        text: "Under 4.5 rebounds",
      }),
    ).toEqual({ player: "Jalen Suggs", market: "Rebounds", side: "under", line: 4.5 });
    expect(propOf({ key: "nba|1|total|over", text: "Over 224.5" })).toBeNull();
  });
  it("reads totals, spreads and moneylines, not team totals or props", () => {
    const home = { abbr: "IND", name: "Indiana Pacers" };
    const away = { abbr: "CHI", name: "Chicago Bulls" };
    const of = (text: string, t?: string) => {
      const s = shopOf(text, t, home, away);
      return s && [s.market, s.side];
    };
    expect(of("Under 41.5")).toEqual(["total", "under"]);
    expect(of("Under 41.5 (−110)")).toEqual(["total", "under"]);
    expect(of("IND +7.5", "IND")).toEqual(["spread", "home"]);
    expect(of("CHI ML", "CHI")).toEqual(["moneyline", "away"]);
    expect(of("CHI over 109.5", "CHI")).toBeNull();
    expect(of("Under 6.5 rebounds")).toBeNull();
  });
});

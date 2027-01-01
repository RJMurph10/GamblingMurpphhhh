import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
// @ts-expect-error plain JS module without types
import { offer, saved } from "../../scripts/line-history/best-books.mjs";
import { BookedPrice } from "@/components/shared/WhereToBet";
import { bestLineFor, type ShopFile } from "@/lib/shared/best-lines";
import { bookedAt, quoteOf, type LinePick } from "@/lib/shared/model-tabs";
import { topFromLines, withResults } from "@/lib/shared/top-bets";

const logos = (el: HTMLElement) => [...el.querySelectorAll("img")].map((i) => i.alt);

describe("a price is only shown beside the books that have it", () => {
  it("shows every tied book's logo before one price", () => {
    const { container } = render(<BookedPrice books={["DraftKings", "FanDuel"]} price={-114} />);
    expect(logos(container)).toEqual(["DraftKings", "FanDuel"]);
    expect(container.textContent).toBe("−114");
  });
  it("shows no price without a book, and just the logo without a price", () => {
    expect(render(<BookedPrice books={[]} price={-110} />).container.textContent).toBe("");
    expect(render(<BookedPrice books={undefined} price={-110} />).container.textContent).toBe("");
    const { container } = render(<BookedPrice books="DraftKings" price={null} />);
    expect([logos(container), container.textContent]).toEqual([["DraftKings"], ""]);
  });
});

describe("books tied at the best price", () => {
  it("are saved on the end of the row, only when there are two or more", () => {
    const row = ["A", "Points", 20.5, null, null, null, null];
    offer(row, 3, -110, "DraftKings");
    offer(row, 3, -105, "FanDuel");
    offer(row, 3, -105, "BetMGM");
    offer(row, 5, -115, "DraftKings");
    offer(row, 5, -120, "FanDuel");
    offer(row, 5, null, "BetMGM");
    expect(saved(row)).toEqual([
      ...["A", "Points", 20.5, -105, "FanDuel", -115, "DraftKings"],
      ["FanDuel", "BetMGM"],
      null,
    ]);
    const one = ["A", "Points", 20.5, null, null, null, null];
    offer(one, 5, 100, "Caesars");
    expect(saved(one)).toEqual(["A", "Points", 20.5, null, null, 100, "Caesars"]);
  });
  it("on a side: the same number at the same price", () => {
    const file: ShopFile = {
      at: "2027-01-01T15:00:00Z",
      league: "NFL",
      games: [
        {
          home: "Los Angeles Chargers",
          away: "Kansas City Chiefs",
          commence: "2027-01-03T01:00:00Z",
          books: [
            { key: "draftkings", spread: [7.5, -110, -110], total: null },
            { key: "fanduel", spread: [7.5, -110, -110], total: null },
            { key: "betmgm", spread: [7.5, -115, -105], total: null },
            { key: "caesars", spread: [7, -105, -115], total: null },
          ],
        },
      ],
    };
    const best = bestLineFor(
      file,
      {
        home: "Los Angeles Chargers",
        away: "Kansas City Chiefs",
        market: "spread",
        side: "home",
      },
      "2027-01-03T01:00Z",
    );
    expect(best).toMatchObject({ line: 7.5, price: -110, tied: ["DraftKings", "FanDuel"] });
  });
});

describe("a game bet's own book", () => {
  const odds = { provider: "DraftKings", total: 148.5, overOdds: -105, underOdds: -115 };
  const under = { market: "total" as const, side: "under", line: 148.5 };
  it("has its price while the number is the same, only the book after", () => {
    const when = "2027-01-01T21:00Z";
    expect(quoteOf(odds, when, under)).toEqual({ books: ["DraftKings"], price: -115 });
    expect(quoteOf({ ...odds, total: 141.5 }, when, under)).toEqual({
      books: ["DraftKings"],
      price: null,
    });
    // old seasons' lines don't say whose they were
    expect(quoteOf({ total: 148.5 }, "2024-01-01T21:00Z", under)).toBeUndefined();
  });
  const pick = (x: Partial<LinePick> = {}): LinePick => ({
    key: "k",
    game: {
      id: "1",
      when: "2027-01-01T21:00Z",
      away: "ORE",
      home: "PSU",
      status: "final",
      odds: { ...odds, total: 141.5 },
    },
    market: "total",
    side: "under",
    line: 148.5,
    price: null,
    stars: 3,
    every: false,
    result: "win",
    units: 0.91,
    priced: true,
    ...x,
  });
  it("never passes the assumed -110 off as a real price", () => {
    expect(bookedAt(pick({ price: -110, assumed: true }))!.price).toBeNull();
    expect(bookedAt(pick({ price: -110 }))!.price).toBe(-110);
  });
  it("fills in a bet saved before lists kept the book, and leaves a saved one alone", () => {
    const [now] = topFromLines("wcbb", [pick()]);
    const { at: _at, ...old } = { ...now, result: null, units: 0 };
    expect(withResults([old], [now])[0]).toMatchObject({
      result: "win",
      at: { books: ["DraftKings"], price: null },
    });
    const kept = { books: ["FanDuel", "BetMGM"], price: -108 };
    expect(withResults([{ ...old, at: kept }], [now])[0].at).toEqual(kept);
  });
});

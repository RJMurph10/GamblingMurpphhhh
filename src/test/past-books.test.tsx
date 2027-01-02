import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
// @ts-expect-error plain JS module without types
import { pastRow } from "../../scripts/line-history/past-books.mjs";
import { LinePrice } from "@/components/shared/WhereToBet";
import { teamsMatch } from "@/lib/shared/best-lines";
import { monthOf, pastBooks, type PastGame } from "@/lib/shared/past-books";

const when = "2026-12-31T23:00Z";
const book = (key: string, spread: unknown, total: unknown, ml: unknown) => ({
  key,
  spread,
  total,
  ml,
});
const row: PastGame = pastRow({
  home: "Cleveland Cavaliers",
  away: "Los Angeles Clippers",
  commence: "2026-12-31T23:10:00Z",
  books: [
    book("draftkings", [-11.5, -110, -110], [224.5, -110, -110], [-650, 470]),
    book("fanduel", [-11.5, -114, -106], [224.5, -112, -108], [-700, 500]),
    book("betmgm", [-11, -110, -110], [224.5, -112, -108], null),
    book("bovada", [-11.5, 200, 200], null, null),
  ],
  open: { books: [book("draftkings", [-10.5, -110, -110], [226.5, -105, -115], null)] },
});
const names = { home: "Cleveland Cavaliers", away: "LA Clippers" };
const at = (market: "spread" | "total" | "moneyline", side: never, line: number | null) =>
  pastBooks([row], { ...names, market, side }, when, line);

describe("the best sportsbook on a pick once its game is over", () => {
  it("is the best price at the pick's own number, with every book tied at it", () => {
    expect(at("spread", "away" as never, 11.5)).toEqual({ books: ["FanDuel"], price: -106 });
    expect(at("spread", "home" as never, -11)).toEqual({ books: ["BetMGM"], price: -110 });
    expect(at("total", "under" as never, 224.5)).toEqual({
      books: ["FanDuel", "BetMGM"],
      price: -108,
    });
    expect(at("moneyline", "away" as never, null)).toEqual({ books: ["FanDuel"], price: 500 });
  });
  it("falls back to the opener's prices, and says nothing for a number no book had", () => {
    expect(at("total", "over" as never, 226.5)).toEqual({ books: ["DraftKings"], price: -105 });
    expect(at("total", "over" as never, 230.5)).toBeNull();
    expect(
      pastBooks([row], { ...names, market: "total", side: "over" }, "2026-12-30T23:00Z", 224.5),
    ).toBeNull();
  });
  it("matches ESPN's LA Clippers, and keeps a month's games", () => {
    expect(teamsMatch(row[0], row[1], names)).toBe(1);
    expect(monthOf({ at: "", games: [row] }, "2026-12")).toHaveLength(1);
    expect(monthOf({ at: "", games: [row] }, "2026-11")).toHaveLength(0);
  });
  it("replaces the posted book on the card, else the posted one stays", () => {
    const show = (line: number) => {
      const client = new QueryClient();
      client.setQueryData(["past-books", "nba", "2026-12"], [row]);
      const shop = { ...names, market: "total" as const, side: "under" as const };
      const { container } = render(
        <QueryClientProvider client={client}>
          <LinePrice
            league="nba"
            when={when}
            shop={shop}
            line={line}
            price={-110}
            books="DraftKings"
          />
        </QueryClientProvider>,
      );
      return [container.textContent, [...container.querySelectorAll("img")].map((i) => i.alt)];
    };
    expect(show(224.5)).toEqual(["−108", ["FanDuel", "BetMGM"]]);
    expect(show(229.5)).toEqual(["−110", ["DraftKings"]]);
  });
});

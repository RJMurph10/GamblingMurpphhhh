import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
// @ts-expect-error plain JS module without types
import { shop } from "../../scripts/line-history/best-books.mjs";
import { PropPrice, WhereProp } from "@/components/shared/WhereToBet";
import { GamePropLines } from "@/components/shared/PropHistory";
import type { UpcomingPropGame } from "@/lib/shared/prop-history.server";

const H = 3_600_000;
const pull = (at: number, carries: string[], rows: [number, unknown[]][]) => ({
  at: at * H,
  carries: new Set(carries),
  rows: new Map(rows),
});
const sgo = (at: number) =>
  pull(
    at,
    ["DraftKings", "FanDuel", "Caesars"],
    [
      [281.5, [-112, "DraftKings", -112, "DraftKings"]],
      [274.5, [-113, "FanDuel", -113, "FanDuel"]],
      [260.5, [-180, "Caesars", 140, "Caesars"]],
    ],
  );
const odds = (at: number) =>
  pull(
    at,
    ["DraftKings", "FanDuel", "Hard Rock"],
    [
      [281.5, [-105, "DraftKings", -112, "Hard Rock", null, ["DraftKings", "Hard Rock"]]],
      [283.5, [-110, "Hard Rock", -115, "Hard Rock"]],
    ],
  );

describe("one prop across every sportsbook (Joe Burrow's passing yards)", () => {
  it("puts Hard Rock beside DraftKings when they tie, from two price sources", () => {
    const s = shop([odds(0), sgo(12)]);
    // DraftKings' older −105 is gone; Hard Rock, which the newer pull doesn't carry, still counts
    expect(s.at(281.5)).toEqual([
      ...[-112, "DraftKings", -112, "DraftKings"],
      null,
      ["DraftKings", "Hard Rock"],
    ]);
  });
  it("finds a better number on each side at about the same price", () => {
    expect(shop([odds(0), sgo(12)]).better(281.5)).toEqual([
      [274.5, -113, ["FanDuel"]],
      [283.5, -115, ["Hard Rock"]],
    ]);
  });
  it("drops a source's prices once they're too old, and says nothing after the line moves", () => {
    const s = shop([odds(0), sgo(20)]);
    expect(s.at(281.5)).toEqual([-112, "DraftKings", -112, "DraftKings"]);
    expect(s.better(281.5)).toEqual([[274.5, -113, ["FanDuel"]], null]);
    expect(s.better(279.5)).toBeNull();
  });
});

const when = new Date(Date.now() + H).toISOString();
const team = { abbr: "", name: "" };
const game = (line: number): UpcomingPropGame => ({
  id: "1",
  date: when,
  name: "BAL @ CIN",
  away: team,
  home: team,
  props: [["Joe Burrow", "CIN", "Pass yds", line, -112, -112, 281.5]],
  bp: {
    "Joe Burrow|Pass yds": [
      -112,
      "DraftKings",
      -112,
      "DraftKings",
      null,
      ["DraftKings", "Hard Rock"],
    ],
  },
  bn: {
    "Joe Burrow|Pass yds": [
      [274.5, -113, ["FanDuel"]],
      [283.5, -115, ["BetMGM", "Caesars"]],
    ],
  },
});
const show = (line: number, side: "over" | "under") => {
  const client = new QueryClient();
  client.setQueryData(["upcoming-props", "nfl"], [game(line)]);
  const at = {
    league: "nfl",
    when,
    bet: { player: "Joe Burrow", market: "Pass yds", side, line: 281.5 },
  };
  const { container } = render(
    <QueryClientProvider client={client}>
      <PropPrice {...at} price={-112} books="DraftKings" />|<WhereProp moved {...at} />
    </QueryClientProvider>,
  );
  return [container.textContent, [...container.querySelectorAll("img")].map((i) => i.alt)];
};

describe("on a pick's card", () => {
  it("shows every tied book, then the better number", () => {
    expect(show(281.5, "under")).toEqual([
      "−112|Under 283.5 −115better number",
      ["DraftKings", "Hard Rock Bet", "BetMGM", "Caesars"],
    ]);
    expect(show(281.5, "over")).toEqual([
      "−112|Over 274.5 −113better number",
      ["DraftKings", "FanDuel"],
    ]);
  });
  it("names the book that still has the number when DraftKings has moved off it", () => {
    expect(show(277.5, "under")[0]).toBe("−112|Under 283.5 −115");
  });
  it("is on the props tab too", () => {
    const { container } = render(<GamePropLines league="nfl" game={game(281.5)} title="Props" />);
    expect(container.textContent).toContain("o274.5");
    expect(container.textContent).toContain("u283.5");
  });
});

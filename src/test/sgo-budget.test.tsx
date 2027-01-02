import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
// @ts-expect-error plain JS module without types
import * as budget from "../../scripts/line-history/sgo-budget.mjs";
// @ts-expect-error plain JS module without types
import { gamesWithPicks } from "../../scripts/props/nba-edges.mjs";
import { WhereProp } from "@/components/shared/WhereToBet";
import { limitOf, pastLimit } from "@/lib/shared/where-to-bet";

const { daysLeft, picksRoom, reserveFor, roomFor } = budget;
const at = (s: string) => Date.parse(s);

describe("the month's SportsGameOdds events", () => {
  it("starts over on the 6th", () => {
    expect(daysLeft(at("2027-01-01T22:00Z"))).toBe(5);
    expect(daysLeft(at("2027-01-06T12:00Z"))).toBe(31);
  });
  it("keeps the NBA going where December's fixed 350 stopped it, and football first", () => {
    const dec18 = at("2026-12-18T14:00Z");
    // 449 left with 19 days to go: football needs 380 of them
    expect(reserveFor("nba", dec18)).toBe(400);
    expect(roomFor("nba", 449, dec18)).toBe(49);
    expect(roomFor("nhl", 449, dec18)).toBe(0);
    expect(roomFor("college", 449, dec18)).toBe(0);
    // the same 300 left is plenty five days from the reset
    expect(roomFor("nba", 300, at("2027-01-01T14:00Z"))).toBe(180);
  });
  it("has room for everyone on a new month, and college paces itself", () => {
    const jan6 = at("2027-01-06T14:00Z");
    for (const j of ["nba", "nhl", "halftime"]) expect(roomFor(j, 2500, jan6)).toBeGreaterThan(500);
    const c = roomFor("college", 2500, jan6);
    expect(c).toBeGreaterThan(60);
    expect(c).toBeLessThan(130);
  });
  it("when the NBA's share is gone, a few games with top picks, unless football needs them", () => {
    const now = at("2026-12-28T14:00Z");
    expect(roomFor("nba", 190, now)).toBe(0);
    expect(picksRoom(190, now)).toBe(4);
    expect(picksRoom(56, at("2027-01-01T22:00Z"))).toBe(0);
    expect(picksRoom(null, now)).toBe(0);
  });
  it("finds the games with a top NBA player pick still to play", () => {
    const bet = (x: object) => ({ league: "nba", player: "A", gameId: "1", result: null, ...x });
    const top = {
      days: {
        d: {
          bets: [
            bet({}),
            bet({ gameId: "2", player: undefined }),
            bet({ gameId: "3" }),
            bet({ gameId: "4", league: "nhl" }),
          ],
        },
      },
    };
    const board = ["1", "2", "3", "4"].map((id) => ({
      id,
      date: id === "3" ? "2027-01-01T17:00Z" : "2027-01-02T01:30Z",
    }));
    const ids = gamesWithPicks(top, board, at("2027-01-01T22:00Z"), 16).map(
      (g: { id: string }) => g.id,
    );
    expect(ids).toEqual(["1"]);
  });
});

describe("a price past the pick's limit", () => {
  it("is read from the note (Cam Thomas, January 1, 2027)", () => {
    const limit = limitOf("projected 1.8 · pass below 2.5 or past −161");
    expect(limit).toBe(-161);
    expect([-166, -161, -154, 105].map((p) => pastLimit(p, limit))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(pastLimit(100, limitOf("pass below 2.5 or past +110"))).toBe(true);
    expect(pastLimit(-400, limitOf("averages 8.2"))).toBe(false);
    expect(limitOf(undefined)).toBeNull();
  });
  it("shows on the card beside a price at the pick's own number", () => {
    const when = new Date(Date.now() + 3_600_000).toISOString();
    const row = (under: number) => [
      { id: "1", date: when, props: [["Cam Thomas", "UTAH", "Rebounds", 2.5, 125, under, 2.5]] },
    ];
    const text = (under: number) => {
      const client = new QueryClient();
      client.setQueryData(["upcoming-props", "nba"], row(under));
      const bet = { player: "Cam Thomas", market: "Rebounds", side: "under" as const, line: 2.5 };
      return render(
        <QueryClientProvider client={client}>
          <WhereProp moved league="nba" when={when} bet={bet} limit={-161} />
        </QueryClientProvider>,
      ).container.textContent;
    };
    expect(text(-166)).toBe("past our −161 limit, pass");
    expect(text(-154)).toBe("");
  });
});

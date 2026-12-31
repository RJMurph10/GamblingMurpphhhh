import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NbaQuarterPicks } from "@/components/nba/QuarterPicks";
import {
  nbaSeasonOf,
  quarterBet,
  quarterTotal,
  type NbaQuarterFile,
  type NbaQuarterPick,
} from "@/lib/nba/quarter-model";
import { quarterMarksOf } from "../../scripts/line-history/prop-markets.mjs";
// @ts-expect-error plain JS module without types
import { HOOPS_PERIOD_STATS, periodPropsOf } from "../../scripts/line-history/sgo-markets.mjs";

const state = vi.hoisted(() => ({ data: null as unknown }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: state.data }) }));
afterEach(() => {
  state.data = null;
});

const pick: NbaQuarterPick = {
  game: "1",
  commence: new Date(Date.now() + 3_600_000).toISOString(),
  away: "ORL",
  home: "IND",
  id: "9",
  name: "Aaron Nesmith",
  team: "IND",
  stat: "Points",
  side: "over",
  line: 3.5,
  price: 139,
  last: 120,
  book: "draftkings",
  both: false,
  chance: 0.458,
  edge: 0.096,
};
const past = new Date(Date.now() - 86_400_000).toISOString();
const file: NbaQuarterFile = {
  season: "2026-27",
  updated: past,
  record: {
    both: { first: [3, 2, 0.7], last: [3, 2, 0.4] },
    one: { first: [4, 5, 1.2], last: [4, 5, -0.6] },
  },
  picks: [
    pick,
    { ...pick, id: "8", name: "Played Already", commence: past },
    { ...pick, id: "7", name: "Big Winner", commence: past, got: 6, result: "win", units: 1.39 },
  ],
};

describe("NBA quarter model", () => {
  it("names the season and the bet", () => {
    expect(nbaSeasonOf(new Date("2026-12-31T00:00Z"))).toBe("2026-27");
    expect(nbaSeasonOf(new Date("2027-04-01T00:00Z"))).toBe("2026-27");
    expect(quarterBet(pick)).toBe("4 or more");
    expect(quarterBet({ ...pick, both: true, side: "under" })).toBe("Under 3.5");
    expect(quarterTotal(file, "first")[2]).toBeCloseTo(1.9);
  });

  it("shows picks, the early and late records, and never a pending chance once a game started", () => {
    state.data = file;
    render(<NbaQuarterPicks />);
    expect(screen.getByText("46% chance")).toBeTruthy();
    expect(screen.getByText("Waiting on the stats")).toBeTruthy();
    expect(screen.getByText("Finished with 6")).toBeTruthy();
    expect(screen.getByText("7-7 · +1.9u")).toBeTruthy();
    expect(screen.getByText("7-7 · −0.2u")).toBeTruthy();
  });

  it("shows nothing before the first run", () => {
    const { container } = render(<NbaQuarterPicks />);
    expect(container.innerHTML).toBe("");
  });
});

describe("the prices it reads", () => {
  it("takes DraftKings' 1st-quarter rungs at the current price", () => {
    const rows = [
      { a: 9, t: "Points Milestones - 1st Quarter", cur: [4, null, null], px: [120, 139] },
      { a: 9, t: "Points Milestones", cur: [15, null, null], px: [-110, -110] },
    ];
    expect(quarterMarksOf(rows)).toEqual([["9", "Points", 4, 120]]);
  });

  it("takes every book's 1st-quarter player lines from a pull", () => {
    const odd = (sideID: string, odds: string) => ({
      playerID: "P",
      periodID: "1q",
      statID: "points",
      betTypeID: "ou",
      sideID,
      byBookmaker: { fanduel: { odds, overUnder: "5.5" } },
    });
    const e = {
      players: { P: { name: "Brandon Miller" } },
      odds: { a: odd("over", "+110"), b: odd("under", "-140") },
    };
    expect(periodPropsOf(e, HOOPS_PERIOD_STATS)).toEqual([
      ["Brandon Miller", "1q", "Points", { fanduel: [5.5, 110, -140] }],
    ]);
    expect(periodPropsOf(e)).toEqual([]);
  });
});

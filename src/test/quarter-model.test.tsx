import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GameQuarters, QuarterPicks } from "@/components/nfl/QuarterModel";
import { nflSeasonOf, passUnders, quarterGame, type QuarterFile } from "@/lib/nfl/quarter-model";

const state = vi.hoisted(() => ({ data: null as unknown }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: state.data }) }));

const later = new Date(Date.now() + 86_400_000).toISOString();
const base = {
  commence: later,
  away: "Detroit Lions",
  home: "Chicago Bears",
  chance: 0.57,
  edge: 0.05,
};
const file: QuarterFile = {
  season: 2026,
  updated: later,
  labels: {} as never,
  record: [3, 1, 0, 1.7],
  games: [
    {
      id: "2026_17_DET_CHI",
      away: "Detroit Lions",
      home: "Chicago Bears",
      commence: later,
      priced: later,
      players: [
        {
          id: "a",
          name: "Caleb Williams",
          team: "CHI",
          pos: "QB",
          stats: { py: [244.5, 51.8, 71.6, 58.6, 68, 126] },
        },
        {
          id: "b",
          name: "Jahmyr Gibbs",
          team: "DET",
          pos: "RB",
          stats: { ry: [91.5, 18.4, 17.7, 18.4, 15.5, 38.7], cy: [30.5, 0, 4.6, 0, 0, 12.5] },
        },
      ],
    },
  ],
  picks: [
    {
      ...base,
      game: "2026_17_DET_CHI",
      id: "b",
      name: "Jahmyr Gibbs",
      team: "DET",
      stat: "ry",
      part: "h1",
      side: "under",
      line: 47.5,
      price: -115,
      book: "draftkings",
    },
    {
      ...base,
      game: "2026_16_X",
      id: "c",
      name: "Old Pick",
      team: "CHI",
      stat: "cy",
      part: "3",
      side: "over",
      line: 4.5,
      price: 110,
      book: "fanduel",
      got: 12,
      result: "win",
      units: 1.1,
    },
  ],
};

afterEach(() => (state.data = null));

describe("NFL quarter model", () => {
  it("finds the game by its teams and day, and January belongs to the season before", () => {
    expect(quarterGame(file, "Detroit Lions", "Chicago Bears", later)?.id).toBe("2026_17_DET_CHI");
    expect(
      quarterGame(file, "Detroit Lions", "Chicago Bears", "2026-09-20T17:00Z"),
    ).toBeUndefined();
    expect(nflSeasonOf(new Date("2027-01-03T18:00Z"))).toBe(2026);
  });

  it("shows a game's pick and every quarter, by stat", () => {
    state.data = file;
    render(<GameQuarters away="Detroit Lions" home="Chicago Bears" when={later} />);
    expect(screen.getByText("Tracked: 3-1 · +1.7u")).toBeTruthy();
    expect(screen.getByText(/1st half\s+rushing yards/)).toBeTruthy();
    expect(screen.getByText("Caleb Williams")).toBeTruthy();
    expect(screen.getByText("59")).toBeTruthy(); // his 3rd quarter
    fireEvent.click(screen.getByRole("tab", { name: "Receiving" }));
    expect(screen.queryByText("Caleb Williams")).toBeNull();
    expect(screen.getByText("30.5")).toBeTruthy();
  });

  it("shows nothing for a game it doesn't have", () => {
    state.data = file;
    const { container } = render(<GameQuarters away="A" home="B" when={later} />);
    expect(container.innerHTML).toBe("");
  });

  it("lists open picks, then results", () => {
    state.data = file;
    render(<QuarterPicks />);
    expect(screen.getByText("Jahmyr Gibbs")).toBeTruthy();
    expect(screen.getByText("Finished with 12")).toBeTruthy();
  });

  it("keeps a record of passing yards unders alone", () => {
    const pick = { ...file.picks[0]!, stat: "py" as const, side: "under" as const };
    const r = passUnders({
      ...file,
      picks: [
        { ...pick, result: "win", units: 0.9 },
        { ...pick, result: "loss", units: -1 },
        { ...pick, side: "over", result: "win", units: 1 },
        { ...pick, stat: "ry", result: "win", units: 1 },
        pick,
      ],
    });
    expect([r.wins, r.losses, r.open.length]).toEqual([1, 1, 1]);
    expect(r.units).toBeCloseTo(-0.1);
  });
});

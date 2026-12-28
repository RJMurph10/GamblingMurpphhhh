import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
import { openBets } from "./open-bets";
import { GameBestBets } from "@/components/shared/GameBestBets";
import { backfillBets, type BackfillPick } from "@/lib/shared/backfill";
import { cfbPastPropBets, leadBets, type GameBet } from "@/lib/shared/game-bets";

const blocks: BackfillPick = [
  "lead-b2b-blocks",
  "Evan Mobley",
  "CLE",
  "Blocks",
  "under",
  1.5,
  -120,
  1,
  "win",
  "",
];
const spread: BackfillPick = [
  "nfl-underdog",
  "",
  "IND",
  "spread",
  "home",
  7.5,
  -110,
  null,
  "loss",
  "",
];

describe("picks filled in on finished games", () => {
  it("shows them as backtests with the final number and result", () => {
    const bets = backfillBets([blocks], "nba", []);
    expect(bets[0]).toMatchObject({ stars: 3, label: "Best bet", backtest: true, result: "win" });
    render(<GameBestBets bets={bets} status="final" />);
    openBets();
    expect(screen.getByText("Evan Mobley under 1.5 blocks (−120)")).toBeTruthy();
    expect(screen.getByText("Finished with 1")).toBeTruthy();
    expect(screen.getByText("Backtest")).toBeTruthy();
    expect(screen.getByText("win")).toBeTruthy();
  });
  it("writes game bets like the live ones and lets a posted pick win", () => {
    expect(backfillBets([spread], "nfl", [])[0]).toMatchObject({
      text: "IND +7.5 (−110)",
      stars: 2,
    });
    const posted = { key: "spread", stars: 2, text: "IND +8.5" } as GameBet;
    expect(backfillBets([spread], "nfl", [posted])).toEqual([]);
    const lead = leadBets(
      [
        {
          lead: "b2b-blocks",
          league: "nba",
          id: "1",
          date: "",
          game: "",
          player: "Evan Mobley",
          team: "CLE",
          market: "Blocks",
          side: "under",
          line: 1.5,
          price: 100,
          note: "",
          at: "",
        },
      ],
      "nba",
      "1",
    );
    expect(backfillBets([blocks], "nba", lead)).toEqual([]);
  });
  it("fills college football props that were never posted", () => {
    const pick = (player: string) =>
      [
        "2026-10-23T23:00Z",
        "9",
        "DUKE @ UVA",
        player,
        "UVA",
        "Rec yds",
        42.5,
        -114,
        32.1,
        22,
        "win",
      ] as never;
    const got = cfbPastPropBets(
      [pick("A Player"), pick("B Player")],
      [{ id: "9", player: "B Player", market: "Rec yds" } as never],
      "9",
    );
    expect(got.map((b) => b.text)).toEqual(["A Player under 42.5 receiving yards (−114)"]);
    expect(got[0]).toMatchObject({ backtest: true, stars: 2, result: "win", actual: 22 });
  });
});

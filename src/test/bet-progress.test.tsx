import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
import { openBets } from "./open-bets";
import { GameBestBets } from "@/components/shared/GameBestBets";
import { footballStat, missingFrom, nbaStat, nhlStat, progressOf } from "@/lib/shared/bet-progress";
import type { GameBet } from "@/lib/shared/game-bets";

const under = { player: "Jayden Daniels", market: "Carries", side: "under", line: 4.5 } as const;
const over = { player: "QB", market: "Pass yds", side: "over", line: 219.5 } as const;
const row = (name: string, stats: Record<string, string>) =>
  ({ name, position: "", teamId: "", statLine: "", stats }) as never;

describe("a prop pick's number so far", () => {
  it("reads football, basketball and hockey box scores", () => {
    const f = footballStat([
      row("Jayden Daniels", { rushingAttempts: "1", rushingYards: "-6", passingYards: "71" }),
      row("Marvin Harrison Jr.", { receptions: "3", receivingYards: "40" }),
      row("Kicker", { "fieldGoalsMade/fieldGoalAttempts": "2/3" }),
    ]);
    expect(f(under)).toBe(1);
    expect(f({ ...under, market: "Rush yds" })).toBe(-6);
    expect(f({ ...under, player: "Marvin Harrison", market: "Rush+Rec yds" })).toBe(40);
    expect(f({ ...under, player: "Kicker", market: "FGs made" })).toBe(2);
    expect(f({ ...under, player: "Nobody" })).toBeNull();
    const n = nbaStat([
      {
        labels: ["MIN", "REB", "AST", "3PT"],
        players: [{ name: "Nikola Jokić", stats: ["20", "7", "4", "1-3"] }],
      },
    ]);
    expect(n({ ...under, player: "Nikola Jokic", market: "Reb+Ast" })).toBe(11);
    expect(n({ ...under, player: "Nikola Jokic", market: "3-pointers" })).toBe(1);
    const h = nhlStat([
      {
        groups: [
          { labels: ["BS", "S", "SOG"], athletes: [{ name: "D Man", stats: ["2", "3", "0"] }] },
        ],
      },
    ]);
    expect(h({ ...under, player: "D Man", market: "Blocked shots" })).toBe(2);
    expect(h({ ...under, player: "D Man", market: "Shots on goal" })).toBe(3);
  });

  it("says what's left before the line", () => {
    const text = (p: Parameters<typeof progressOf>[0], now: number | null) =>
      progressOf(p, now, false)?.text;
    expect(text(under, 1)).toBe("1 so far · up to 3 more still wins");
    expect(text(under, 4)).toBe("4 so far · no room left");
    expect(text(under, 5)).toBe("5 so far · over the line");
    expect(text({ ...under, line: 5 }, 5)).toBe("5 so far · on the line");
    expect(text(over, 90)).toBe("90 so far · needs 130 more");
    expect(text(over, 220)).toBe("220 so far · over the line");
    expect(text(under, null)).toBe("No stats yet");
  });

  it("only calls a result once the game is over", () => {
    expect(progressOf(under, 5, false)?.result).toBeNull();
    expect(progressOf(under, 3, true)).toMatchObject({ text: "Finished with 3", result: "win" });
    expect(progressOf(over, 200, true)?.result).toBe("loss");
    expect(progressOf(under, null, true)).toBeNull();
  });

  it("shows on the card only once the game has started", () => {
    const bet: GameBet = {
      key: "a",
      stars: 0,
      label: "Prop lead",
      text: "Jayden Daniels under 4.5 carries (+114)",
      why: "Road QB",
      to: "/model",
      result: null,
      track: under,
    };
    const stat = () => 1;
    const { rerender } = render(<GameBestBets bets={[bet]} status="scheduled" stat={stat} />);
    openBets();
    expect(screen.queryByText(/so far/)).toBeNull();
    rerender(<GameBestBets bets={[bet]} status="live" stat={stat} />);
    expect(screen.getByText("1 so far · up to 3 more still wins")).toBeTruthy();
    rerender(<GameBestBets bets={[bet]} status="final" stat={stat} />);
    expect(screen.getByText("Finished with 1")).toBeTruthy();
    expect(screen.getByText("win")).toBeTruthy();
  });

  it("says so when a finished prop's player has no number", () => {
    const bet = (player: string, extra: Partial<GameBet> = {}): GameBet => ({
      key: player,
      stars: 2,
      label: "Best bet",
      text: `${player} under 2.5 receptions`,
      why: "",
      to: "/cfb/model",
      result: null,
      track: { player, market: "Receptions", side: "under", line: 2.5 },
      ...extra,
    });
    const card = (bets: GameBet[], rows: { name: string; dnp?: string }[], status = "final") => (
      <GameBestBets bets={bets} status={status} stat={() => null} missing={missingFrom(rows)} />
    );
    const other = { name: "Someone Else" };
    // football leaves him out of the box score: he may have played, so it isn't called void
    const { rerender } = render(card([bet("Will Cianfrini")], [other]));
    openBets();
    expect(screen.getByText("no stats")).toBeTruthy();
    expect(screen.getByText(/not counted as a win or a loss/)).toBeTruthy();
    // basketball says who sat
    rerender(card([bet("Bench Guy")], [{ name: "Bench Guy", dnp: "Coach's decision" }]));
    expect(screen.getByText("void")).toBeTruthy();
    expect(screen.getByText("Didn't play")).toBeTruthy();
    // a graded pick, a live game and a box score that hasn't loaded are left alone
    rerender(card([bet("Will Cianfrini", { result: "win", actual: 0 })], [other]));
    expect(screen.getByText("win")).toBeTruthy();
    expect(screen.getByText("Finished with 0")).toBeTruthy();
    rerender(card([bet("Will Cianfrini")], [other], "live"));
    expect(screen.queryByText("no stats")).toBeNull();
    rerender(card([bet("Will Cianfrini")], []));
    expect(screen.queryByText("no stats")).toBeNull();
  });
});

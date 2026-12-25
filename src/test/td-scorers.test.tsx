import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
// @ts-expect-error plain .mjs script without types
import { tdOf } from "../../scripts/line-history/sgo-nfl-props.mjs";
import { touchdownsByPlayer } from "@/components/shared/GamePropsTab";
import { TdScorers } from "@/components/shared/TdScorers";
import type { UpcomingPropGame } from "@/lib/shared/prop-history.server";

const odd = (
  statID: string,
  betTypeID: string,
  sideID: string,
  odds: string,
  overUnder?: string,
) => ({
  statID,
  betTypeID,
  sideID,
  periodID: "game",
  playerID: "AE",
  byBookmaker: { draftkings: { odds, ...(overUnder ? { overUnder } : {}) } },
});

/** A price cell's grading style (it's on the price's wrapper, around the sportsbook logo and the price). */
const tone = (price: string) => screen.getByText(price).closest(".font-mono")?.className ?? "";

describe("touchdown scorers", () => {
  it("reads DraftKings' anytime, first, 2+ and last TD prices from SportsGameOdds", () => {
    const e = {
      teams: { home: { teamID: "NYG" }, away: { teamID: "WAS" } },
      players: { AE: { name: "Austin Ekeler", teamID: "WAS" } },
      odds: {
        a: odd("touchdowns", "yn", "yes", "+320"),
        b: odd("firstTouchdown", "yn", "yes", "+1300"),
        c: odd("touchdowns", "ou", "over", "+3000", "1.5"),
        d: odd("lastTouchdown", "yn", "yes", "+1400"),
        e: { ...odd("touchdowns", "yn", "yes", "+650"), periodID: "1h" },
      },
    };
    expect(tdOf(e)).toEqual([["Austin Ekeler", "away", 320, 1300, 3000, 1400]]);
  });

  it("counts rushing, receiving and return TDs (not passing) across a player's box-score lines", () => {
    const m = touchdownsByPlayer([
      { name: "James Cook III", stats: { rushingTouchdowns: "1", receivingTouchdowns: "0" } },
      { name: "James Cook III", stats: { receivingTouchdowns: "1" } },
      { name: "Josh Allen", stats: { passingTouchdowns: "2", rushingTouchdowns: "0" } },
    ]);
    expect(m.get("james cook")).toBe(2);
    expect(m.get("josh allen")).toBe(0);
  });

  it("marks cashed anytime and 2+ bets on a finished game", () => {
    const game = {
      id: "1",
      date: "2026-11-10T01:15:00Z",
      name: "BUF @ MIN",
      away: { abbr: "BUF", name: "Bills" },
      home: { abbr: "MIN", name: "Vikings" },
      props: [],
      td: [
        ["James Cook III", "BUF", -150, 450, 400, 600],
        ["Justin Jefferson", "MIN", 120, 750, 900, 800],
      ],
    } as UpcomingPropGame;
    render(<TdScorers game={game} touchdowns={new Map([["james cook", 2]])} />);
    expect(tone("-150")).toMatch(/text-win/);
    expect(tone("+400")).toMatch(/text-win/); // 2+ cashed
    expect(tone("+120")).toMatch(/line-through/); // Jefferson: no TD
  });

  it("shows where a price opened, and grades live without marking losses early", () => {
    const game = {
      id: "2",
      date: "2026-11-13T01:15:00Z",
      name: "WSH @ NYG",
      away: { abbr: "WSH", name: "Commanders" },
      home: { abbr: "NYG", name: "Giants" },
      props: [],
      td: [
        ["Cam Skattebo", "NYG", 125, 600, 900, 650, 140, 600, 950, 700],
        ["Malik Nabers", "NYG", 175, 1000, 1400, 800, 175, 1000, 1400, 800],
      ],
    } as UpcomingPropGame;
    render(
      <TdScorers
        game={game}
        touchdowns={new Map([["cam skattebo", 1]])}
        firstScorer="cam skattebo"
        live
      />,
    );
    expect(screen.getByText("opened +140")).toBeTruthy(); // anytime moved 140 → 125
    expect(screen.queryByText("opened +175")).toBeNull(); // unchanged: no "opened"
    expect(tone("+125")).toMatch(/text-win/); // anytime cashed
    expect(tone("+600")).toMatch(/text-win/); // first TD
    expect(tone("+1000")).toMatch(/line-through/); // Nabers' first TD lost
    expect(tone("+175")).not.toMatch(/line-through/); // anytime still open
    expect(tone("+900")).not.toMatch(/line-through/); // Skattebo 2+: still open
  });

  it("shows each team's logo before the player's name and alone on the team tabs", () => {
    const game = {
      id: "3",
      date: "2026-12-25T01:15:00Z",
      name: "HOU @ PHI",
      away: { abbr: "HOU", name: "Texans" },
      home: { abbr: "PHI", name: "Eagles" },
      props: [],
      td: [
        ["Nico Collins", "HOU", 185, 600, 900, 650],
        ["Tank Bigsby", "PHI", 200, 700, 1400, 800],
      ],
    } as UpcomingPropGame;
    render(<TdScorers game={game} />);
    const cell = screen.getByText("Nico Collins").closest("td")!;
    expect(cell.querySelector("span")!.firstElementChild!.tagName).toBe("IMG");
    const tab = screen.getByRole("button", { name: "HOU players" });
    expect(tab.textContent).toBe("");
    expect(tab.querySelector("img")).toBeTruthy();
    fireEvent.click(tab);
    expect(screen.queryByText("Tank Bigsby")).toBeNull();
  });
});

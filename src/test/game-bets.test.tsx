import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
import { GameBestBets } from "@/components/shared/GameBestBets";
import {
  leadBets,
  loggedBets,
  modelPropBets,
  reboundBets,
  sortBets,
  type GameBet,
} from "@/lib/shared/game-bets";
import { withSavedLine } from "@/lib/cbb/cbb.server";

const log = (over: object) =>
  ({
    id: "401873145-spread-underdog",
    day: "2026-12-26",
    game: "CIN @ IND",
    tip: "2026-12-26T21:30Z",
    market: "spread",
    pick: "IND +7.5",
    line: 7.5,
    latest: 9.5,
    model: null,
    edge: null,
    best: true,
    tag: "underdog",
    score: null,
    result: null,
    clv: null,
    ...over,
  }) as never;

describe("picks on a game page", () => {
  it("shows a logged ★ at the line first posted, and leaves out dropped picks and other games", () => {
    const got = loggedBets(
      [
        log({}),
        log({ id: "401873145-total-wind", market: "total", pick: "Under 41.5", dropped: true }),
        log({ id: "4018731455-spread-underdog" }),
        log({ id: "401873145-spread-road-dog", best: false }),
      ],
      "nfl",
      "401873145",
    );
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ text: "IND +7.5", team: "IND", stars: 1, label: "Best bet" });
    expect(got[0].why).toBe("Home underdog getting 7+ · line now +9.5");
  });

  it("never stars a prop lead or an NHL pick", () => {
    const lead = leadBets(
      [
        {
          lead: "qb-carries",
          league: "nfl",
          id: "401873147",
          date: "",
          game: "WSH @ MIN",
          player: "Jayden Daniels",
          team: "WSH",
          market: "Carries",
          side: "under",
          line: 4.5,
          price: 114,
          note: "",
          at: "",
        },
      ],
      "nfl",
      "401873147",
    );
    expect(lead[0]).toMatchObject({
      stars: 0,
      label: "Prop lead",
      text: "Jayden Daniels under 4.5 carries (+114)",
    });
    expect(
      loggedBets([log({ market: "moneyline", price: 120, pick: "BOS" })], "nhl", "401873145")[0],
    ).toMatchObject({ stars: 0, label: "Tracked", text: "BOS (+120)" });
  });

  it("drops rebound unders the newer model is against, and shows one it also picked once", () => {
    const slate = (player: string) =>
      ({
        id: "9",
        player,
        team: "BKN",
        proj: 2.1,
        first: { line: 2.5, under: -133 },
        line: 2.5,
        under: -138,
        live: true,
      }) as never;
    const props = modelPropBets(
      [
        {
          id: "9",
          player: "B Two",
          team: "BKN",
          market: "Rebounds",
          side: "under",
          line: 5.5,
          price: -105,
          proj: 4.4,
          edge: 0.041,
          stars: 2,
        } as never,
      ],
      "nba",
      "9",
    );
    expect(props[0].why).toContain("4.1 pts");
    const got = reboundBets(
      "9",
      [slate("A One"), slate("B Two"), slate("C Three")],
      [],
      new Set(["9|cthree"]),
      new Set(props.map((p) => p.key)),
    );
    expect(got.map((b) => b.text)).toEqual(["A One under 2.5 rebounds (−133)"]);
  });

  it("puts ★★ first, shows four, and says leads aren't proven", () => {
    const b = (key: string, stars: 0 | 1 | 2): GameBet => ({
      key,
      stars,
      label: stars ? "Best bet" : "Prop lead",
      text: key,
      why: "",
      to: "/model",
      result: key === "two" ? "win" : null,
    });
    const bets = [b("lead", 0), b("one", 1), b("two", 2), b("x", 1), b("y", 1)];
    expect(sortBets(bets).map((x) => x.key)).toEqual(["two", "one", "x", "y", "lead"]);
    render(<GameBestBets bets={bets} />);
    expect(screen.queryByText("lead")).toBeNull();
    expect(screen.getByText("Show all 5")).toBeTruthy();
    expect(screen.getByText("win")).toBeTruthy();
    expect(screen.getByText(/aren't proven live yet/)).toBeTruthy();
  });
});

describe("college lines from the line saver", () => {
  it("adds the opener and the line to a game ESPN shows without them", () => {
    const g = { id: "401906799", status: "scheduled" } as never;
    const got = withSavedLine(g, {
      opens: { "401906799": [-16.5, 154.5] },
      lines: { "401906799": [-17, 155, null, null, -107, -113, -106, -114] },
    });
    expect(got.open).toEqual({ spread: -16.5, total: 154.5 });
    expect(got.odds).toMatchObject({ spread: -17, total: 155, overOdds: -106 });
  });
});

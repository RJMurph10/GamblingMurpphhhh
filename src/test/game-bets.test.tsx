import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
import { openBets } from "./open-bets";
import { GameBestBets } from "@/components/shared/GameBestBets";
import {
  cfbPropStars,
  leadBets,
  loggedBets,
  modelPropBets,
  reboundBets,
  sortBets,
  type GameBet,
} from "@/lib/shared/game-bets";
import { nflPropBets } from "@/lib/nfl/prop-bets";
import { mergeProps } from "@/lib/shared/game-bets";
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
    expect(got[0]).toMatchObject({ text: "IND +7.5", team: "IND", stars: 2, label: "Best bet" });
    expect(got[0].why).toBe("Home underdog getting 7+ · line now +9.5");
  });

  it("never stars an unproven prop lead or an NHL moneyline", () => {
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

  it("shows one NHL moneyline a game, and the rest rule only earns a ★ on live picks", () => {
    const ml = (over: object) =>
      log({ market: "moneyline", price: -140, pick: "BOS ML", tag: "star", ...over });
    const rest = (over: object = {}) =>
      ml({ id: "401873145-rest", tag: "rested", best: false, ...over });
    const bets = (...p: never[]) => loggedBets(p, "nhl", "401873145");
    expect(bets(rest())).toMatchObject([
      {
        stars: 0,
        label: "Tracked",
        text: "BOS ML (−140)",
        why: "Rested home team vs a team on a back-to-back",
      },
    ]);
    // the same team twice is one bet; on opposite teams the model's pick shows
    const same = bets(ml({}), rest());
    expect(same).toHaveLength(1);
    expect(same[0].why).toMatch(/also: rested home team/);
    expect(bets(ml({ pick: "NYR ML" }), rest()).map((b) => b.text)).toEqual(["NYR ML (−140)"]);
    // 50 live picks and ahead: a ★. Ahead on fewer, or behind: still tracked
    const past = (n: number, won: number) =>
      Array.from({ length: n }, (_, i) =>
        rest({ id: `${i}-rest`, result: i < won ? "win" : "loss", units: i < won ? 0.71 : -1 }),
      );
    expect(bets(rest(), ...past(50, 32))[0]).toMatchObject({ stars: 1, label: "Best bet" });
    expect(bets(rest(), ...past(49, 32))[0].stars).toBe(0);
    expect(bets(rest(), ...past(50, 26))[0].stars).toBe(0);
  });

  it("drops rebound unders the newer model is against, and shows one it also picked once", () => {
    const slate = (player: string, date = "2026-12-28T23:30Z") =>
      ({
        id: "9",
        date,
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
    // a weaker rebound under, and those stopped being best bets after December 28
    expect(
      reboundBets("9", [slate("A One", "2026-12-29T23:30Z")], [], new Set(), new Set()),
    ).toEqual([]);
  });

  it("keeps the picks behind Game Model Bets; opens to all of them, ★★ first, and says leads aren't proven", () => {
    const b = (key: string, stars: 0 | 1 | 2 | 3): GameBet => ({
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
    expect(screen.queryByText("two")).toBeNull();
    openBets();
    for (const x of bets) expect(screen.getByText(x.text)).toBeTruthy();
    expect(screen.getByText("win")).toBeTruthy();
    expect(screen.getByText(/aren't proven live yet/)).toBeTruthy();
  });
});

describe("college quarterback unders", () => {
  const at = (avg: number, when = "2026-12-29T22:30Z") => ({ avg, line: 220.5, when });
  it("gives a backup making a start two stars, a regular starter three", () => {
    expect(cfbPropStars("Pass yds", at(26.3))).toBe(2);
    expect(cfbPropStars("Pass yds", at(110.25))).toBe(3);
    expect(cfbPropStars("Pass yds", at(170))).toBe(3);
  });
  it("caps bowl unders at two stars from December 30, and not the regular season", () => {
    expect(cfbPropStars("Pass yds", at(170, "2026-12-30T02:00Z"))).toBe(3);
    expect(cfbPropStars("Pass yds", at(170, "2026-12-30T20:00Z"))).toBe(2);
    expect(cfbPropStars("Pass yds", at(170, "2027-01-08T00:30Z"))).toBe(2);
    expect(cfbPropStars("Pass yds", at(170, "2027-10-09T19:00Z"))).toBe(3);
  });
  it("leaves earlier picks and receivers as they were", () => {
    expect(cfbPropStars("Pass yds", at(26.3, "2026-12-26T22:30Z"))).toBe(3);
    expect(cfbPropStars("Rec yds", at(26.3))).toBe(2);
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

describe("NFL player props on a game page", () => {
  const at = "2026-12-25T18:00Z";
  const files = {
    qb: {
      rule: { edge: 0.08, minStarts: 3 },
      picks: [],
      upcoming: [
        [at, "GB VS CHI", "Caleb Williams", "CHI", 220, -110, 242, 0.1, 30],
        [at, "GB VS CHI", "Jordan Love", "GB", 250, -110, 255, 0.02, 40],
        [at, "GB VS CHI", "New Guy", "GB", 150, -110, 200, 0.33, 1],
        ["2026-11-01T18:00Z", "GB @ CHI", "Old Game", "CHI", 200, -110, 230, 0.15, 30],
      ],
    },
    weather: {
      rule: { bigPlay: 0.18, line: 40, rainMm: 1, windMph: 15 },
      picks: [
        [at, "GB @ CHI", "Rome Odunze", "CHI", "wr", 61.5, -110, 40, "win", [0, 16], 0.2, true],
      ],
      upcoming: [
        [at, "GB @ CHI", "Rome Odunze", "CHI", "wr", 61.5, -110, 61.5, [0, 16], 0.2],
        [at, "GB @ CHI", "Caleb Williams", "CHI", "qb", 220, -110, 220, [0, 16], null],
      ],
    },
  } as never;

  it("lists every ★, once each, for this game only (neutral sites too)", () => {
    const got = nflPropBets(files, "GB @ CHI", at);
    expect(got.filter((b) => b.stars).map((b) => [b.text, b.result])).toEqual([
      ["Caleb Williams over 220 passing yards (−110)", null],
      ["Rome Odunze under 61.5 receiving yards (−110)", "win"],
    ]);
  });

  it("keeps the stronger side when two rules clash, and joins rules that agree", () => {
    const got = mergeProps(nflPropBets(files, "GB @ CHI", at));
    expect(got.map((b) => b.text)).not.toContain("Caleb Williams under 220 passing yards (−110)");
    const lead = (key: string, why: string, side: "over" | "under"): GameBet => ({
      key,
      stars: 0,
      label: "Tracked",
      text: "x",
      why,
      to: "/model",
      result: null,
      prop: { player: "A", market: "Rush yds", side },
    });
    expect(mergeProps([lead("a", "one", "under"), lead("b", "two", "under")])[0].why).toBe(
      "one · also: two",
    );
    expect(mergeProps([lead("a", "one", "under"), lead("b", "two", "over")])).toEqual([]);
  });
  it("shows a player once when the NBA model and a prop lead make the same bet", () => {
    const davis = {
      id: "401910196",
      date: "2026-12-27T23:00Z",
      game: "WSH @ CLE",
      player: "Anthony Davis",
      team: "WSH",
      market: "Blocks",
      side: "under",
      line: 1.5,
      price: -119,
      at: "2026-12-27T13:38:18Z",
    };
    const model = modelPropBets(
      [{ ...davis, proj: 1.3, chance: 0.59, edge: 0.047, stars: 2 }] as never,
      "nba",
      davis.id,
    );
    const lead = leadBets(
      [{ ...davis, lead: "b2b-blocks", league: "nba", note: "" }] as never,
      "nba",
      davis.id,
    );
    expect([model.length, lead.length]).toEqual([1, 1]);
    const got = mergeProps([...model, ...lead]);
    expect(got.map((b) => b.text)).toEqual(["Anthony Davis under 1.5 blocks (−119)"]);
    expect(got[0].why).toMatch(/Projected 1\.3 .* also: Blocks under on the second night/);
  });
});

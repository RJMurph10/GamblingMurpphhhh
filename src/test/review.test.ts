import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error plain JS module without types
import * as job from "../../scripts/review/review.mjs";
import retired from "../../scripts/review/retired-cbb-totals.json";
import { liveDrop, setLiveRecords, starsOf, trackedStars } from "@/lib/shared/star-tiers";

const pick = (over: object) => ({
  league: "nba",
  rule: "nba-reb",
  id: "1",
  date: "2026-12-01T00:00Z",
  game: "A @ B",
  player: "P",
  team: "A",
  market: "Rebounds",
  side: "under",
  line: 5.5,
  price: -110,
  act: 7,
  result: "loss",
  pre: {},
  ...over,
});

describe("why a pick won or lost", () => {
  it("uses the same yardstick for wins and losses", () => {
    const why = (act: number, played?: number, usual?: number) =>
      job.reasonOf(pick({ act }), played ? { played, usual } : {});
    expect(why(6)).toBe("close");
    expect(why(5)).toBe("close");
    expect(why(9, 36, 28)).toBe("playedMore");
    expect(why(9, 28, 28)).toBe("more");
    expect(why(1, 14, 28)).toBe("playedLess");
    expect(why(1, 28, 28)).toBe("less");
  });
  it("reads game bets off the score", () => {
    const g = (score: number[], over = {}) =>
      job.reasonOf(
        { league: "nfl", market: "spread", side: "B", game: "A @ B", line: 7.5, score, ...over },
        {},
      );
    expect(g([20, 14])).toBe("close"); // B +7.5 lost by 6
    expect(g([41, 23])).toBe("clear");
    expect(g([20, 20], { market: "total", side: "under", line: 41.5 })).toBe("close");
  });
  it("knows who played more than usual, who sat out and who's on a back-to-back", () => {
    const days = [1, 3, 5, 7, 9, 10].map((d) => `2026-11-${String(d).padStart(2, "0")}T00:00Z`);
    const box = {
      games: Object.fromEntries(
        days.map((date, i) => [
          String(i),
          {
            date,
            teams: {
              A: [["1", "P", i === 5 ? 36 : 24, 0], ...(i < 4 ? [["2", "Star", 34, 0]] : [])],
            },
          },
        ]),
      ),
    };
    const ctx = job.nbaContext(box, [
      {
        id: "5",
        period: 5,
        home: { score: 90 },
        away: { score: 112 },
        odds: { spread: -9, total: 235 },
      },
    ]);
    const { pre, post } = ctx(pick({ id: "5", date: days[5] }));
    expect(post).toMatchObject({ played: 36, usual: 24, overtime: true, blowout: true });
    expect(pre).toMatchObject({
      "on the road": true,
      "underdog by 8 or more": true,
      "second night of a back-to-back": true,
      "a regular teammate already out": true,
    });
  });
});

describe("trials", () => {
  const many = (n: number, road: boolean, wins: number, from: string) =>
    Array.from({ length: n }, (_, i) =>
      pick({
        date: new Date(Date.parse(from) + i * 60_000).toISOString(),
        result: i < wins ? "win" : "loss",
        pre: { "on the road": road },
      }),
    );
  const start = [
    ...many(60, true, 20, "2026-11-01T00:00Z"),
    ...many(60, false, 42, "2026-11-02T00:00Z"),
  ];
  const at = new Date("2026-12-01T00:00Z");
  const run = (prev: unknown, picks: unknown[], now = at) =>
    job.runTrials(prev, new Map([["nba-reb", picks]]), now);

  it("starts one when a pregame factor splits wins from losses, and leaves small gaps alone", () => {
    const t = run([], start);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ factor: "on the road", kind: "worse", status: "running" });
    expect(t[0].after.with).toEqual([0, 0, 0]);
    expect(
      run(
        [],
        [...many(60, true, 32, "2026-11-01T00:00Z"), ...many(60, false, 35, "2026-11-02T00:00Z")],
      ),
    ).toEqual([]);
  });
  it("counts only later picks, and decides after 50 of them", () => {
    const t = run([], start);
    const later = new Date("2027-01-10T00:00Z");
    const some = run(t, [...start, ...many(30, true, 10, "2026-12-05T00:00Z")], later);
    expect(some[0]).toMatchObject({
      status: "running",
      after: { with: [10, 20, expect.any(Number)] },
    });
    const rest = many(50, false, 30, "2026-12-04T00:00Z");
    const held = run(t, [...start, ...rest, ...many(50, true, 20, "2026-12-05T00:00Z")], later);
    expect(held[0].status).toBe("passed");
    const not = run(t, [...start, ...rest, ...many(50, true, 30, "2026-12-05T00:00Z")], later);
    expect(not[0].status).toBe("failed");
    // the same question isn't asked twice in a season
    expect(run(not, start, later)).toHaveLength(1);
  });
});

describe("stars lost on live results", () => {
  afterEach(() => setLiveRecords(null));
  it("needs 50 live bets well below the backtest", () => {
    expect(liveDrop("nba-reb-strong", [15, 34, -20])).toBe(0);
    expect(liveDrop("nba-reb-strong", [26, 26, -2.4])).toBe(0); // bad luck explains this
    expect(liveDrop("nba-reb-strong", [18, 34, -17.6])).toBe(1);
    expect(liveDrop("nba-reb-strong", [38, 66, -31])).toBe(2);
    expect(liveDrop("no-such-rule", [18, 34, -17.6])).toBe(0);
  });
  it("shows everywhere the rule's stars do, never below one for a best bet", () => {
    expect(starsOf("nba-prop-strong")).toBe(2);
    setLiveRecords({
      "nba-prop-strong": [18, 34, -17.6],
      "nba-reb": [38, 66, -31],
      "lead-b2b-blocks": [38, 66, -31],
    });
    expect(starsOf("nba-prop-strong")).toBe(1);
    expect(starsOf("nba-reb")).toBe(1);
    expect(trackedStars("lead-b2b-blocks")).toBe(0);
  });
});

describe("men's college totals cut from the rule", () => {
  it("don't count for the rule that's left", () => {
    const total = (id: string, result: string) => ({
      id,
      market: "total",
      best: true,
      tip: "2026-12-01",
      result,
    });
    const by = job.liveElsewhere(
      { cbb: [total("new-total", "win"), ...retired.map((id) => total(id, "loss"))] },
      [],
    );
    expect(by.get("cbb-total-strong")).toHaveLength(1);
    expect(by.get("cbb-total-retired")).toHaveLength(107);
  });
});

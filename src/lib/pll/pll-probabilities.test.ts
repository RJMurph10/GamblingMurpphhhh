import { describe, expect, it } from "vitest";
import { buildPllProbabilities, noVigHome, parseLiveDetail, pllMarkets } from "./pll-probabilities";
import type { PllGame } from "./pll";

const line = { spread: -1.5, total: 23.5, mlHome: -150, mlAway: 125 };

describe("pllMarkets", () => {
  it("starts at the no-vig moneyline", () => {
    const p = pllMarkets({ elapsed: 0, homeScore: 0, awayScore: 0 }, line);
    expect(p.win).toBeCloseTo(noVigHome(line)!, 2);
    expect(p.cover!).toBeGreaterThan(0.35);
    expect(p.cover!).toBeLessThan(0.65);
    expect(p.over!).toBeGreaterThan(0.4);
    expect(p.over!).toBeLessThan(0.6);
  });
  it("locks the over once the total is passed and grows with a lead late", () => {
    expect(pllMarkets({ elapsed: 1500, homeScore: 13, awayScore: 11 }, line).over).toBe(1);
    const early = pllMarkets({ elapsed: 600, homeScore: 4, awayScore: 1 }, line).win;
    const late = pllMarkets({ elapsed: 2700, homeScore: 12, awayScore: 9 }, line).win;
    expect(late).toBeGreaterThan(early);
    expect(late).toBeGreaterThan(0.9);
  });
  it("settles a tied game in sudden-victory overtime as one goal either way", () => {
    const p = pllMarkets({ elapsed: 2900, homeScore: 10, awayScore: 10 }, line);
    expect(p.win).toBeGreaterThan(0.5);
    expect(p.over).toBe(0); // 21 total after a single OT goal
    expect(p.cover).toBe(0); // home by 1 doesn't cover -1.5
  });
});

describe("parseLiveDetail", () => {
  it("reads ESPN's short status", () => {
    expect(parseLiveDetail("Q3 8:12")).toEqual({ period: 3, left: 492 });
    expect(parseLiveDetail("OT 4:01")).toEqual({ period: 5, left: 241 });
    expect(parseLiveDetail("Halftime")).toEqual({ period: 2, left: 0 });
  });
});

describe("buildPllProbabilities", () => {
  const game = {
    id: "1",
    date: "2026-06-06T20:00:00Z",
    status: "live",
    detail: "Q3 6:00",
    phase: "regular",
    season: 2026,
    home: { teamId: "a", score: 9, quarters: [3, 4, 2] },
    away: { teamId: "b", score: 6, quarters: [2, 3, 1] },
  } as unknown as PllGame;
  it("draws a live game at each quarter break and now", () => {
    const pts = buildPllProbabilities(game, { ...line, books: 5, at: "" }, null);
    expect(pts.map((p) => p.playText)).toEqual(["Pregame", "End of Q1", "End of Q2", "Now"]);
    expect(pts[3].homeScore).toBe(9);
  });
  it("ends a finished game on its result", () => {
    const final = {
      ...game,
      status: "final",
      detail: "Final",
      home: { ...game.home, quarters: [3, 4, 2, 2] },
      away: { ...game.away, score: 8, quarters: [2, 3, 1, 2] },
    } as unknown as PllGame;
    final.home.score = 11;
    const pts = buildPllProbabilities(final, { ...line, books: 5, at: "" }, null);
    const last = pts.at(-1)!;
    expect(last.homeWinProbability).toBe(1);
    expect(last.homeCoverProbability).toBe(1);
    expect(last.overProbability).toBe(0);
  });
  it("needs a line", () => {
    expect(buildPllProbabilities(game, undefined, null)).toEqual([]);
  });
});

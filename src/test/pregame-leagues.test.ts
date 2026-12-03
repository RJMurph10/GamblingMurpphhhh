import { describe, expect, it } from "vitest";
import cbb from "@/data/cbb/pregame-outcomes.json";
import wcbb from "@/data/wcbb/pregame-outcomes.json";
import cfb from "@/data/cfb/pregame-outcomes.json";
import {
  linesFromOdds,
  outcomes,
  pregameView,
  split,
  type OutcomeTables,
} from "@/lib/shared/pregame";
import { footballLines } from "@/lib/shared/pregame-notes";
import type { Game } from "@/data/shared/games";

const T = (x: unknown) => x as OutcomeTables;

describe("pregame outcome tables, every league", () => {
  it.each([
    ["cbb", T(cbb), 7.5, 142.5],
    ["wcbb", T(wcbb), 7.5, 135.5],
    ["cfb", T(cfb), 7, 52.5],
  ])("%s: sums to 1, no ties, 50/50 at the posted line", (_, tables, spread, total) => {
    const m = outcomes(tables, "margin", spread);
    expect(m.reduce((a, r) => a + r.p, 0)).toBeCloseTo(1, 3);
    expect(m.find((r) => r.value === 0)?.p ?? 0).toBe(0);
    const v = pregameView(
      tables,
      { homeFavoredBy: spread, total, homeMoneyline: -250, awayMoneyline: 205 },
      undefined,
    )!;
    const s = split(v.margins, spread);
    expect(s.above).toBeCloseTo(s.below, 6);
    const t = split(v.totals, total);
    expect(t.above).toBeCloseTo(t.below, 6);
    expect(v.homeWin!).toBeGreaterThan(0.65);
  });

  it("college football keeps the 7-point key number", () => {
    const m = outcomes(T(cfb), "margin", 7);
    const by = (x: number) => m.find((r) => r.value === x)?.p ?? 0;
    expect(by(7)).toBeGreaterThan(by(6));
    expect(by(7)).toBeGreaterThan(by(8));
  });
});

describe("posted lines from each league's odds", () => {
  it("reads a home spread (negative = home favored)", () => {
    expect(linesFromOdds({ spread: -6.5, total: 141.5, mlHome: -260, mlAway: 215 })).toEqual({
      homeFavoredBy: 6.5,
      total: 141.5,
      homeMoneyline: -260,
      awayMoneyline: 215,
    });
    expect(linesFromOdds({ spread: null, total: null, mlHome: null, mlAway: null })).toBeNull();
    expect(linesFromOdds(undefined)).toBeNull();
  });

  it("reads a football game's spread text", () => {
    const game = {
      spread: "KC -3.5",
      total: 47.5,
      homeTeamId: "chiefs",
      awayTeamId: "raiders",
      odds: { homeMoneyline: -180, awayMoneyline: 150 },
    } as unknown as Game;
    expect(footballLines(game)).toMatchObject({
      homeFavoredBy: 3.5,
      total: 47.5,
      homeMoneyline: -180,
    });
  });
});

describe("league win formulas and the NHL view", () => {
  it("uses the spread curve for college football and women's hoops, the market for men's", async () => {
    const { LEAGUE_WIN } = await import("@/lib/shared/pregame-win");
    const lines = { homeFavoredBy: 7, total: 50, homeMoneyline: -280, awayMoneyline: 230 };
    expect(LEAGUE_WIN.cfb!(lines)!.from).toBe("spread");
    expect(LEAGUE_WIN.wcbb!(lines)!.from).toBe("spread");
    expect(LEAGUE_WIN.cbb!(lines)!.from).toBe("moneyline");
    expect(LEAGUE_WIN.cfb!(lines)!.p).toBeGreaterThan(0.65);
    expect(LEAGUE_WIN.cfb!({ ...lines, homeFavoredBy: -7 })!.p).toBeLessThan(0.35);
  });

  it("NHL: margins keyed by win chance, exact win chance, puck line not forced to 50/50", async () => {
    const nhl = (await import("@/data/nhl/pregame-outcomes.json"))
      .default as unknown as OutcomeTables;
    const { pregameViewByWin } = await import("@/lib/shared/pregame");
    const v = pregameViewByWin(nhl, {
      homeFavoredBy: 1.5,
      total: 6.5,
      homeMoneyline: -165,
      awayMoneyline: 140,
    })!;
    const win = split(v.margins, 0);
    expect(win.above / (win.above + win.below)).toBeCloseTo(v.homeWin!, 4);
    expect(v.margins.find((r) => r.value === 0)?.p ?? 0).toBe(0);
    const pl = split(v.margins, 1.5);
    expect(pl.above).toBeGreaterThan(0.25);
    expect(pl.above).toBeLessThan(0.45);
    const t = split(v.totals, 6.5);
    expect(t.above).toBeCloseTo(t.below, 6);
  });
});

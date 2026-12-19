import { describe, expect, it } from "vitest";
import { addGameUnits, newUnits, unitPayout } from "@/lib/shared/team-record";
import { pastGame } from "@/data/nfl/past-seasons";
import { teamLineRecord } from "@/lib/shared/team-record";

describe("team units: 1u every game at the closing price", () => {
  it("pays moneyline upsets at the price and costs 1u a loss", () => {
    const u = newUnits();
    // won as a +250 dog, lost as a −300 favorite, won as a −150 favorite
    addGameUnits(u, { margin: 3, points: 40, ml: 250, line: 6.5, total: 44 });
    addGameUnits(u, { margin: -7, points: 50, ml: -300, line: -7.5, total: 44 });
    addGameUnits(u, { margin: 10, points: 30, ml: -150, line: -3, linePrice: -120, total: 44 });
    expect(u.ml).toMatchObject({ w: 2, l: 1, p: 0 });
    expect(u.ml.u).toBeCloseTo(2.5 - 1 + 100 / 150, 5);
    // spreads: +6.5 covers, −7.5 loses, −3 at −120 covers
    expect(u.spread).toMatchObject({ w: 2, l: 1 });
    expect(u.spread.u).toBeCloseTo(100 / 110 - 1 + 100 / 120, 5);
    // totals 44: under, over, under
    expect(u.over).toMatchObject({ w: 1, l: 2 });
    expect(u.under).toMatchObject({ w: 2, l: 1 });
  });

  it("skips a moneyline with no price, grades a push as no action", () => {
    const u = newUnits();
    addGameUnits(u, { margin: 3, points: 44, ml: null, line: -3, total: 44 });
    expect(u.ml).toMatchObject({ w: 0, l: 0, p: 0, u: 0 });
    expect(u.spread).toMatchObject({ p: 1, u: 0 });
    expect(u.over).toMatchObject({ p: 1, u: 0 });
    expect(unitPayout(undefined)).toBeCloseTo(100 / 110);
  });

  it("past NFL seasons carry closing prices into the team record", () => {
    // 2025 week 1: the Chargers, +3 home underdogs at +145, beat the Chiefs 27-21 (48 points, total 47.5)
    const g = pastGame([
      "401772714",
      1,
      "2025-09-06T00:00Z",
      "chiefs",
      "chargers",
      21,
      27,
      0,
      3,
      47.5,
      "REG",
      "SoFi Stadium",
      [145, -175, 100, -120, -110, -110],
    ]);
    const r = teamLineRecord([g], "chargers");
    expect(r.units?.ml.u).toBeCloseTo(1.45, 5);
    expect(r.units?.spread.u).toBeCloseTo(1, 5); // +3 at +100
    expect(r.units?.over).toMatchObject({ w: 1, l: 0 });
  });
});

describe("betting against the team", () => {
  it("grades the opponent at the opponent's price", () => {
    const u = newUnits();
    // team won as a −200 favorite: the opponent (+170) lost; team −5.5 at −110 won by 3: opponent +5.5 covered at −110
    addGameUnits(u, {
      margin: 3,
      points: 40,
      ml: -200,
      oppMl: 170,
      line: -5.5,
      linePrice: -110,
      oppLinePrice: -110,
      total: 44,
    });
    expect(u.ml.u).toBeCloseTo(0.5, 5);
    expect(u.mlAgainst).toMatchObject({ w: 0, l: 1, u: -1 });
    expect(u.spread).toMatchObject({ w: 0, l: 1 });
    expect(u.spreadAgainst.u).toBeCloseTo(100 / 110, 5);
  });
});

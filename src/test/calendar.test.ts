import { describe, expect, it } from "vitest";
import past from "@/data/shared/calendar-past.json";
import {
  addDays,
  addToLeagues,
  daysOfBets,
  daysOfRows,
  leaguesOn,
  mergeDays,
  monthWeeks,
  shiftMonth,
  totalFor,
  voidsOf,
  type LeagueDays,
} from "@/lib/shared/calendar";

describe("the units calendar", () => {
  it("puts a bet on the Eastern day its game was played", () => {
    const days = daysOfBets([
      // 8:20 PM ET on December 27 is already the 28th in UTC
      { when: "2026-12-28T01:20Z", result: "win", units: 0.91 },
      { when: "2026-12-27T18:00Z", result: "loss", units: -1 },
      { when: "2026-12-27T18:00Z", result: "push", units: 0 },
      { when: "2026-12-27T18:00Z", result: null, units: 0 },
    ]);
    expect(Object.keys(days)).toEqual(["2026-12-27"]);
    expect(days["2026-12-27"].slice(0, 3)).toEqual([1, 1, 1]);
    expect(days["2026-12-27"][3]).toBeCloseTo(-0.09);
  });
  it("counts void bets by day and league, each once", () => {
    const b = { league: "cfb", when: "2027-01-01T17:00Z", result: "void" };
    const bets = [
      { ...b, key: "a" },
      { ...b, key: "a" },
      { ...b, key: "b" },
      { ...b, key: "c", league: "nba", when: "2027-01-02T01:00Z" },
      { ...b, key: "d", result: "win" },
    ];
    expect(voidsOf(bets)).toEqual({ "2027-01-01": { cfb: 2, nba: 1 } });
    expect(daysOfBets(bets.map((x) => ({ ...x, units: 0 })))["2027-01-01"]).toEqual([1, 0, 0, 0]);
  });
  it("grades each day's games by themselves and skips days without bets", () => {
    const rows = [
      { d: "2026-12-01T20:00Z", u: 1 },
      { d: "2026-12-01T23:00Z", u: 1 },
      { d: "2026-12-02T20:00Z", u: 0 },
    ];
    const days = daysOfRows(
      rows,
      (r) => r.d,
      (list) => {
        const wins = list.filter((r) => r.u).length;
        return { wins, losses: 0, pushes: 0, units: wins };
      },
    );
    expect(days).toEqual({ "2026-12-01": [2, 0, 0, 2] });
  });
  it("adds up months and years, and a live season replaces the saved one from its first day", () => {
    const saved: LeagueDays = {
      nfl: { "2025-12-28": [1, 0, 0, 1], "2026-09-10": [9, 0, 0, 9] },
      mlb: { "2026-05-01": [0, 2, 0, -2] },
    };
    const all = mergeDays(saved, { nfl: { "2026-09-09": [1, 1, 0, -0.1] } });
    expect(all.nfl).toEqual({ "2025-12-28": [1, 0, 0, 1], "2026-09-09": [1, 1, 0, -0.1] });
    const days = addDays(...Object.values(all));
    expect(totalFor(days, "2026")[3]).toBeCloseTo(-2.1);
    expect(totalFor(days, "2026-09").slice(0, 2)).toEqual([1, 1]);
    expect(leaguesOn(all, "2026").map(([l]) => l)).toEqual(["nfl", "mlb"]);
  });
  it("counts preseason games under their own league", () => {
    const all: LeagueDays = { nfl: { "2026-08-15": [1, 0, 0, 1] } };
    const got = addToLeagues(all, {
      nfl: { "2026-08-15": [1, 1, 0, -0.1], "2026-08-16": [1, 0, 0, 0.9] },
      mlb: { "2025-03-04": [1, 0, 0, 1] },
    });
    expect(got.nfl["2026-08-15"]).toEqual([2, 1, 0, 0.9]);
    expect(Object.keys(got.nfl)).toHaveLength(2);
    expect(leaguesOn(got, "2025-03").map(([l]) => l)).toEqual(["mlb"]);
    expect(all.nfl["2026-08-16"]).toBeUndefined();
  });
  it("lays out a month and steps across years", () => {
    const weeks = monthWeeks("2026-12");
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([
      null,
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(monthWeeks("2024-02").flat().filter(Boolean)).toHaveLength(29);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("has a sane saved file", () => {
    for (const days of Object.values(past.leagues as unknown as LeagueDays))
      for (const [d, [w, l, p, u]] of Object.entries(days)) {
        expect(d).toMatch(/^20\d\d-\d\d-\d\d$/);
        expect(w + l + p).toBeGreaterThan(0);
        expect(u).toBeGreaterThanOrEqual(-l - 0.01);
      }
  });
});

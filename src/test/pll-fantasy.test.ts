import { describe, expect, it } from "vitest";
import {
  fantasyLine,
  fantasyPoints,
  fantasyRows,
  fantasySeason,
  fantasySeasons,
  fantasyWeeks,
} from "@/lib/pll/fantasy";
import type { PllStatLine } from "@/lib/pll/player-stats";

const line = (s: Partial<PllStatLine>): PllStatLine => ({
  P: 0,
  G1: 0,
  G2: 0,
  A: 0,
  Sh: 0,
  GB: 0,
  TO: null,
  TCH: null,
  PAS: null,
  CT: null,
  Pen: null,
  ...s,
});
const game = (name: string, date: string) =>
  fantasySeason(2026)
    .find((p) => p.name === name)
    ?.games.find((g) => g.date === date);

describe("PLL fantasy points", () => {
  it("matches the totals the PLL app shows", () => {
    expect(game("Dylan Molloy", "2026-06-19")?.points).toBe(99);
    expect(game("CJ Kirst", "2026-05-30")?.points).toBe(63);
  });
  it("scores goalies, faceoffs and the bonuses", () => {
    // 45 + 5 for 15 saves, 10 goals against and a 2-pointer (3): 12 scores on 11 goals
    expect(fantasyPoints(line({ Sv: 15, SA: 12, GA: 11 }))).toBe(37);
    // 15 saves 45 + 5, 11 scores against
    expect(fantasyPoints(line({ Sv: 15, SA: 11 }))).toBe(39);
    expect(fantasyPoints(line({ Sv: 14, SA: 11 }))).toBe(31);
    // 15 of 25: 12 - 5
    expect(fantasyPoints(line({ FOW: 15, FOT: 25 }))).toBe(7);
    // a 2-pointer is one goal toward the bonus
    expect(fantasyPoints(line({ G1: 1, G2: 1 }))).toBe(30);
    expect(fantasyPoints(line({ G1: 2, G2: 1 }))).toBe(45);
    expect(fantasyPoints(line({ A: 3, CT: 3, TO: 2 }))).toBe(64);
    expect(fantasyLine(line({ G1: 2, A: 1, TO: 3 }))).toBe("2 G · 1 A · 3 TO");
  });
  it("counts caused turnovers with no known game in the season, not in a week", () => {
    const rows = fantasyRows(2025, "regular").filter((r) => r.unplacedCT);
    expect(rows.reduce((t, r) => t + r.unplacedCT, 0)).toBe(45);
    for (const r of rows) {
      const games = r.games.reduce((t, g) => t + g.points, 0);
      expect(r.total).toBeCloseTo(games + 10 * r.unplacedCT, 4);
    }
    for (const w of fantasyWeeks(2025))
      expect(fantasyRows(2025, w).every((r) => r.unplacedCT === 0)).toBe(true);
  });
  it("matches the app on goalies who gave up 2-point goals", () => {
    const week = (name: string, w: string) =>
      fantasySeason(2026)
        .find((p) => p.name === name)
        ?.games.find((g) => g.week === w)?.points;
    expect(week("Liam Entenmann", "Week 13")).toBe(11);
    expect(week("Liam Entenmann", "Week 9")).toBe(15);
    expect(week("Emmet Carroll", "Week 6")).toBe(19);
    expect(week("Blaze Riorden", "Week 6")).toBe(72);
  });
  it("ranks by season, playoffs and week", () => {
    expect(fantasySeasons()).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020]);
    for (const y of [2021, 2022, 2023, 2024, 2025, 2026]) {
      const odd = fantasyWeeks(y).filter(
        (w) => !/^(Week \d+|Quarterfinals|Semifinals|Championship)$/.test(w),
      );
      expect(odd, String(y)).toEqual([]);
      const sum = (s: string) => fantasyRows(y, s).reduce((t, r) => t + r.total, 0);
      expect(sum("regular") + sum("playoffs")).toBeCloseTo(sum("all"), 4);
      expect(sum("playoffs")).toBeGreaterThan(0);
    }
    const rows = fantasyRows(2026, "regular");
    expect(rows[0].total).toBeGreaterThanOrEqual(rows[1].total);
    const found = fantasyRows(2026, "regular", { search: rows[4].name });
    expect(found[0].rank).toBe(5);
  });
});

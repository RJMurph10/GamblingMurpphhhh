import { describe, expect, it } from "vitest";
import {
  bestLineup,
  FANTASY_CAP,
  FANTASY_SLOTS,
  fantasyPool,
  fantasyPrice,
  latestWeek,
  projectGame,
  teamSeasons,
} from "@/lib/pll/fantasy-team";
import { fantasyWeeks } from "@/lib/pll/fantasy";

describe("PLL fantasy team", () => {
  it("prices players close to the PLL app (weeks 6-16, 2026)", () => {
    const app: [number, number][] = [
      [48, 50],
      [44, 49],
      [38, 45],
      [35, 42],
      [31, 36],
      [23, 30],
      [15, 22],
      [11, 17],
      [8, 14],
    ];
    for (const [projection, coins] of app)
      expect(Math.abs(fantasyPrice(projection) - coins), String(projection)).toBeLessThanOrEqual(3);
  });
  it("lists each game of a two-game week as its own pick", () => {
    const byrne = fantasyPool(2026, "Week 13").filter((p) => p.name === "Sean Byrne");
    expect(byrne.map((p) => p.game).sort()).toEqual([1, 2]);
    expect(new Set(byrne.map((p) => p.id)).size).toBe(2);
    expect(fantasyPool(2026, "Championship").every((p) => p.game === null)).toBe(true);
  });
  it("scores that team as the app did", () => {
    const pool = fantasyPool(2026, "Championship");
    const pts = (n: string) => pool.find((p) => p.name === n)?.points;
    expect(pts("Brennan O'Neill")).toBe(5);
    expect(pts("Pat Kavanagh")).toBe(0);
    expect(pts("Justin Anderson")).toBe(-3);
    expect(pts("Kyle Lewis")).toBe(21);
    expect(pts("JT Giles-Harris")).toBe(12);
    expect(pts("Alec Stathakis")).toBe(16.3);
    // the app has 27: it knows a turnover the box score leaves out for goalies
    expect(pts("Logan McNaney")).toBe(30);
  });
  it("projects from past games, recent ones first", () => {
    expect(projectGame([], 20)).toBe(20);
    expect(projectGame([0, 40], 20)).toBeGreaterThan(projectGame([40, 0], 20));
  });
  it("auto-fills a legal team in every week", () => {
    for (const y of teamSeasons()) {
      expect(fantasyWeeks(y)).toContain(latestWeek(y));
      for (const w of fantasyWeeks(y)) {
        const team = bestLineup(fantasyPool(y, w));
        expect(new Set(team.map((p) => p?.slug)).size, `${y} ${w}`).toBe(7);
        team.forEach((p, i) =>
          expect(FANTASY_SLOTS[i].pos as readonly string[], `${y} ${w}`).toContain(p?.pos),
        );
        expect(team.reduce((t, p) => t + p!.price, 0)).toBeLessThanOrEqual(FANTASY_CAP);
      }
    }
  });
});

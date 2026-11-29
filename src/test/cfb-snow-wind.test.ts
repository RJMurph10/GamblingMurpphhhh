import { describe, expect, it } from "vitest";
import { cfbBestBets, isSnowWind } from "@/lib/cfb/cfb-model";
import type { Game } from "@/data/shared/games";

const wx = (snowIn: number, wind: number, gust: number) =>
  ({ snowIn, rainIn: 0, wind, gust, temp: 28, src: "forecast" }) as const;

describe("snow + wind ★", () => {
  it("needs snow with wind or gusts", () => {
    expect(isSnowWind(wx(0.2, 12, 15))).toBe(true);
    expect(isSnowWind(wx(0.2, 5, 24))).toBe(true);
    expect(isSnowWind(wx(0.2, 5, 15))).toBe(false); // calm snow
    expect(isSnowWind(wx(0.05, 15, 30))).toBe(false); // wind, barely any snow
    expect(isSnowWind(undefined)).toBe(false);
  });
  it("picks the under at the opener, ahead of the totals model", () => {
    const g = {
      id: "cfb-1",
      week: 13,
      homeTeamId: "cfb-130",
      awayTeamId: "cfb-194",
      status: "scheduled",
      kickoffIso: "2026-11-28T17:00:00Z",
      total: 41.5,
      spread: "MICH -3.5",
      odds: { totalOpen: 44.5 },
      kickoffWx: wx(0.4, 14, 26),
    } as unknown as Game;
    const picks = cfbBestBets([g]).filter((p) => p.market === "total");
    expect(picks).toHaveLength(1);
    expect(picks[0]).toMatchObject({
      rule: "snow-wind",
      side: "under",
      line: 44.5,
      result: "pending",
    });
  });
});

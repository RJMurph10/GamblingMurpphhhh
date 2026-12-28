import { describe, expect, it } from "vitest";
import type { LivePick } from "@/lib/shared/live-results";
import { atPosted } from "@/lib/shared/posted-lines";
import { isStrongWind } from "@/lib/nfl/wind-stars";

const side = (abbr: string, score: number | null) => ({ team: { abbr }, score });
const row = (over: object = {}) => ({
  game: {
    id: "1",
    status: "final",
    away: side("BOS", 110),
    home: side("NY", 112),
    odds: { spread: -4, total: 226 },
  },
  spread: { pick: "away", line: -5.5, result: "win" as const, clv: 1.5 },
  total: { pick: "over", line: 219, result: "win" as const, clv: 7 },
  best: { pick: "over", line: 219, result: "win" as const, clv: 7, rule: "edge" },
  ...over,
});
const pick = (id: string, text: string, line: number) => ({ id, pick: text, line }) as LivePick;

describe("picks at the number that was there", () => {
  it("regrades a total whose opener was gone", () => {
    const [r] = atPosted([row()], [pick("1-total", "Over 224", 224)]);
    expect(r.total).toMatchObject({ line: 224, result: "loss", clv: 2 });
    expect(r.best).toMatchObject({ line: 224, result: "loss" });
  });
  it("regrades a spread from the picked side", () => {
    const [r] = atPosted([row()], [pick("1-spread", "BOS +1.5", -1.5)]);
    expect(r.spread).toMatchObject({ line: -1.5, result: "loss", clv: -2.5 });
  });
  it("leaves other sides, unlogged games and conference unders alone", () => {
    const rows = [row({ best: { pick: "under", line: 226, result: "win", rule: "conf" } })];
    expect(atPosted(rows, [pick("2-total", "Over 224", 224)])[0]).toBe(rows[0]);
    expect(atPosted(rows, [pick("1-total", "Under 224", 224)])[0].total?.line).toBe(219);
    expect(atPosted(rows, [pick("1-total", "Over 224", 224)])[0].best?.line).toBe(226);
  });
});

describe("games that were never logged", () => {
  it("count at the usual distance from the opener, finished ones only", () => {
    const other = [pick("2-total", "Over 224", 224)];
    // 222 scored: over the opener's 219, a push at 222
    const mk = (score: number, status = "final") => {
      const r = row();
      return {
        ...r,
        game: { ...r.game, status, away: side("BOS", 110), home: side("NY", score - 110) },
      };
    };
    expect(atPosted([mk(222)], other, "nba")[0].total).toMatchObject({ line: 222, result: "push" });
    expect(atPosted([mk(222)], other, "cbb")[0].best).toMatchObject({ line: 219.5, result: "win" });
    expect(atPosted([mk(222)], other)[0].total?.line).toBe(219);
    expect(atPosted([mk(222, "scheduled")], other, "nba")[0].total?.line).toBe(219);
  });
});

describe("strong wind", () => {
  it("runs through the playoffs, but not weeks 1 to 8", () => {
    expect(isStrongWind(16, "2027-01-17T18:00:00Z")).toBe(true);
    expect(isStrongWind(16, "2026-10-04T17:00:00Z")).toBe(false);
    expect(isStrongWind(12, "2027-01-17T18:00:00Z")).toBe(false);
  });
});

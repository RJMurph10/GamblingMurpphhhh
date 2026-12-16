import { describe, expect, it } from "vitest";
import { nhlStar } from "../../scripts/picks/nhl-picks";
// @ts-expect-error plain JS module shared with the nightly jobs
import { grade } from "../../scripts/picks/grade-picks.mjs";
import type { NhlGame } from "@/lib/nhl/nhl";

const team = (abbr: string) => ({ id: abbr, abbr, name: abbr, short: abbr, logo: "", color: "" });
const game = (odds: NhlGame["odds"]) =>
  ({
    id: "401",
    date: "2026-12-17T00:00:00Z",
    status: "scheduled",
    part: "reg",
    away: { team: team("NYR"), score: null },
    home: { team: team("PHI"), score: null },
    odds,
  }) as unknown as NhlGame;

describe("NHL ★ picks (model vs the no-vig opening moneyline)", () => {
  const odds = {
    spread: -1.5,
    total: 5.5,
    mlHome: -140,
    mlAway: 120,
    open: { mlHome: -150, mlAway: 128 },
  };

  it("stars the side the model likes by more than 6 points, at the price available now", () => {
    // no-vig opener: PHI ≈ 57.8%; model has PHI at 40% → NYR by ~17.8 points
    const s = nhlStar(game(odds), 0.4, "2026-12-16T22:00:00Z")!;
    expect(s.pick).toBe("NYR ML");
    expect(s.price).toBe(120);
    expect(s.edge).toBeCloseTo(0.178, 3);
    expect([s.openHome, s.openAway]).toEqual([-150, 128]);
  });

  it("no ★ within 6 points, or without a moneyline", () => {
    expect(nhlStar(game(odds), 0.62, "x")).toBeNull();
    expect(
      nhlStar(game({ spread: null, total: null, mlHome: null, mlAway: null }), 0.2, "x"),
    ).toBeNull();
  });

  it("grades at the logged price, with closing-line value in no-vig points", () => {
    const p = { ...nhlStar(game(odds), 0.4, "x")!, closeMl: [105, -125] };
    expect(grade(p, [4, 2])).toEqual({ result: "win", clv: expect.any(Number), units: 1.2 });
    expect(grade(p, [4, 2]).clv).toBeGreaterThan(0);
    expect(grade(p, [1, 3]).units).toBe(-1);
  });
});

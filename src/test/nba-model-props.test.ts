import { describe, expect, it } from "vitest";
import { modelPropsRecord, type ModelPropPick } from "@/lib/nba/nba-model-props";

const pick = (price: number, result?: ModelPropPick["result"]): ModelPropPick => ({
  id: "1",
  date: "2026-12-27T00:00Z",
  game: "A @ B",
  player: "Someone",
  team: "A",
  market: "Rebounds",
  side: "under",
  line: 5.5,
  price,
  proj: 4.6,
  chance: 0.57,
  edge: 0.03,
  stars: 1,
  worst: -130,
  at: "2026-12-26T12:00:00Z",
  ...(result ? { result } : {}),
});

describe("NBA model props record", () => {
  it("risks one unit a bet and pays the saved price", () => {
    const r = modelPropsRecord([
      pick(-125, "win"),
      pick(120, "win"),
      pick(-110, "loss"),
      pick(-110, "push"),
      pick(-110, "void"),
      pick(-110),
    ]);
    expect([r.wins, r.losses, r.pushes]).toEqual([2, 1, 1]);
    expect(r.units).toBeCloseTo(0.8 + 1.2 - 1);
  });
});

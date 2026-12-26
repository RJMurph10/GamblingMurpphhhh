import { describe, expect, it } from "vitest";
import { withStarProps } from "@/components/home/HomeModelProbes";
import { modelPropsRecord, propKey, type ModelPropPick } from "@/lib/shared/model-props";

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

describe("model props record", () => {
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

describe("★ props on the home page", () => {
  const base = { wins: 10, losses: 8, pushes: 0, units: 1 };
  const day = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const points: [number, number][] = [
    [day("2026-12-26"), 0.5],
    [day("2026-12-28"), 1],
  ];
  it("adds graded ★ picks on the day they finished, and leaves tracked picks out", () => {
    const { rec, points: line } = withStarProps(base, points, [
      pick(100, "win"),
      { ...pick(100, "win"), stars: 0 },
      pick(100),
    ]);
    expect(rec).toEqual({ wins: 11, losses: 8, pushes: 0, units: 2 });
    expect(line.map((p) => p[1])).toEqual([0.5, 2]);
  });
  it("changes nothing before any pick is graded", () => {
    expect(withStarProps(base, points, [pick(100)])).toEqual({ rec: base, points });
  });
});

describe("the rebound skip list", () => {
  it("writes a player's key the way the job does", () => {
    expect(propKey("401", "Nikola Jokić")).toBe("401|nikolajokic");
    expect(propKey("401", "Derrick Jones Jr.")).toBe("401|derrickjones");
    expect(propKey("401", "Karl-Anthony Towns")).toBe("401|karlanthonytowns");
  });
});

import { describe, expect, it } from "vitest";
import { savedSpot } from "../../scripts/picks/mlb-picks";
// @ts-expect-error plain JS module shared with the nightly jobs
import { grade } from "../../scripts/picks/grade-picks.mjs";
import type { MlbGame } from "@/lib/mlb/mlb";
import type { TrackedTotal } from "@/lib/mlb/open-totals";
import { modelUnders, openingDay } from "@/lib/mlb/spots";

const NOW = Date.parse("2027-06-10T02:00Z");
const game = (id: string, date: string, total: number | null) =>
  ({
    id,
    date,
    status: "scheduled",
    part: "reg",
    away: { team: { id: "1", abbr: "NYY" }, score: null },
    home: { team: { id: "2", abbr: "CIN" }, score: null },
    odds: total === null ? undefined : { total, underOdds: -105, open: { total: 9 } },
  }) as unknown as MlbGame;
const priced = (id: string, side = "under", rest = {}) =>
  ({ id, side, line: 9, price: -105, ev: 0.041, runs: 8.1, chance: 0.54, ...rest }) as TrackedTotal;
const DAY = "2027-06-10T17:10Z";
const NIGHT = "2027-06-10T22:40Z";

describe("the MLB totals model's ★ unders", () => {
  const run = (g: MlbGame, p: TrackedTotal, chance = new Map<string, number>()) =>
    modelUnders([g], [p], chance, NOW);

  it("takes every day under, and a night one only when both models agree", () => {
    expect(run(game("1", DAY, 9), priced("1"))).toMatchObject([
      { tag: "model-under", line: 9, price: -105, note: "model 8.1 runs, day game" },
    ]);
    expect(run(game("1", NIGHT, 9), priced("1"))).toEqual([]);
    expect(run(game("1", NIGHT, 9), priced("1"), new Map([["1", 0.55]]))).toEqual([]);
    expect(run(game("1", NIGHT, 9), priced("1"), new Map([["1", 0.57]]))).toHaveLength(1);
  });

  it("waits ten days from opening day, not from a series abroad", () => {
    const season = [
      ...[1, 2].map((i) => game(`a${i}`, "2027-03-20T10:00Z", null)),
      ...[1, 2, 3, 4, 5].map((i) => game(`b${i}`, "2027-06-01T17:00Z", null)),
    ];
    expect(openingDay(season)).toBe("2027-06-01");
    const on = (date: string) =>
      modelUnders(
        [game("1", date, 9)],
        [priced("1")],
        new Map(),
        Date.parse("2027-06-01T00:00Z"),
        season,
      );
    expect(on("2027-06-10T17:10Z")).toEqual([]);
    expect(on("2027-06-11T17:10Z")).toHaveLength(1);
  });

  it("leaves out overs, graded games and totals that already dropped", () => {
    expect(run(game("1", DAY, 9), priced("1", "over"))).toEqual([]);
    expect(run(game("1", DAY, 9), priced("1", "under", { result: "win" }))).toEqual([]);
    expect(run(game("1", DAY, 8.5), priced("1"))).toEqual([]);
    expect(run(game("1", DAY, null), priced("1"))).toEqual([]);
  });

  it("logs it at the number and price it was found at, and grades it there", () => {
    const [s] = run(game("1", DAY, 9.5), priced("1"));
    const p = savedSpot(s, "now");
    expect(p).toMatchObject({
      id: "1-model-under",
      pick: "Under 9",
      line: 9,
      latest: 9.5,
      price: -105,
      model: 8.1,
      edge: 0.041,
      best: true,
    });
    expect(grade({ ...p, close: 8.5 }, [3, 4])).toEqual({ result: "win", clv: 0.5, units: 0.95 });
    expect(grade(p, [6, 4])).toMatchObject({ result: "loss", units: -1 });
  });
});

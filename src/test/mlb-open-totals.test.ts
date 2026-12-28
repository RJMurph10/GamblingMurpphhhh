import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  callTotal,
  closingTotal,
  gradeTotal,
  probit,
  totalRatings,
  trackedRecord,
  weatherTerms,
  type TrackedTotals,
} from "@/lib/mlb/open-totals";
import { pack, unpack, update, type Ledger, type Packed } from "../../scripts/picks/mlb-totals";
import type { MlbGame } from "@/lib/mlb/mlb";

const seed = (
  JSON.parse(readFileSync("scripts/picks/mlb-totals-seed.json", "utf8")) as { rows: Packed[] }
).rows.map(unpack);
const calm = { tempF: 72, windMph: 0, windFrom: null };

describe("MLB tracked totals", () => {
  it("reads the weather against each park", () => {
    // Wrigley: center field is northeast of home plate
    const out = weatherTerms("CHC", { tempF: 82, windMph: 10, windFrom: "SW" })!;
    expect(out.map((x) => Math.round(x * 100) / 100)).toEqual([1, 1, 0, 0, 1, 0]);
    expect(weatherTerms("CHC", { tempF: 72, windMph: 10, windFrom: "NE" })![5]).toBe(1);
    expect(weatherTerms("BOS", { tempF: 72, windMph: 10, windFrom: "NW" })![3]).toBe(1);
    expect(weatherTerms("TB", null)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(weatherTerms("BOS", null)).toBeNull();
  });

  it("gets the normal curve and price-adjusted totals right", () => {
    expect(probit(0.975)).toBeCloseTo(1.95996, 4);
    expect(probit(0.01)).toBeCloseTo(-2.32635, 4);
    expect(closingTotal(8.5, -110, -110)).toBeCloseTo(8.5, 6);
    expect(closingTotal(8.5, -125, 105)).toBeGreaterThan(8.5);
  });

  it("rates games like the market did, from earlier games only", () => {
    const day = "2026-08-15T09:00:00Z";
    const rate = totalRatings(seed, day)!;
    const noFuture = totalRatings(
      seed.filter((r) => r.date < day),
      day,
    )!;
    const g = { ...seed[seed.length - 1], weather: weatherTerms("BOS", calm)! };
    expect(rate(g)).toEqual(noFuture(g));
    expect(rate({ ...g, home: "COL" }).base).toBeGreaterThan(rate({ ...g, home: "SEA" }).base + 2);
    expect(rate({ ...g, weather: [2, 0, 0, 0, 0, 0] }).weather).toBeGreaterThan(0.3);
    expect(totalRatings(seed.slice(0, 200), day)).toBeNull();
  });

  it("leans over when the rating is above the line and under when below", () => {
    expect(callTotal({ base: 10.5, weather: 0 }, 8.5, -110, -110)).toMatchObject({ side: "over" });
    const low = callTotal({ base: 7, weather: -0.3 }, 8.5, -110, -110);
    expect(low.side).toBe("under");
    expect(low.ev).toBeGreaterThan(0.02);
  });

  const game = (over: Partial<MlbGame>): MlbGame =>
    ({
      id: "9",
      date: "2026-09-29T23:00:00Z",
      status: "scheduled",
      part: "reg",
      away: { team: { abbr: "NYY" }, score: null, probable: { id: "1", name: "A" } },
      home: { team: { abbr: "BOS" }, score: null, probable: { id: "2", name: "B" } },
      odds: {
        spread: -1.5,
        total: 13,
        overOdds: -110,
        underOdds: -110,
        mlHome: -110,
        mlAway: -110,
      },
      ...over,
    }) as MlbGame;

  it("prices a game once, keeps that line, then grades it and learns from the close", () => {
    const ledger: Ledger = { rows: [...seed], open: {} };
    const season: TrackedTotals = { updated: "", checked: 0, picks: [] };
    const now = Date.parse("2026-09-29T14:00:00Z");
    // no starter yet: wait
    const early = game({ home: { team: { abbr: "BOS" }, score: null } as MlbGame["home"] });
    expect(update(ledger, season, [early], { 9: calm }, now)).toEqual([]);
    expect(season.checked).toBe(0);
    const [p] = update(ledger, season, [game({})], { 9: calm }, now);
    expect(p).toMatchObject({ side: "under", line: 13, price: -110 });
    // the line moves: the pick keeps 13
    const moved = game({ odds: { ...game({}).odds!, total: 9 } });
    expect(update(ledger, season, [moved], { 9: calm }, now + 1)).toEqual([]);
    expect(season.picks).toHaveLength(1);
    expect(season.picks[0]).toMatchObject({ line: 13, close: 9 });
    const n = ledger.rows.length;
    const final = game({ status: "final", odds: moved.odds });
    final.away.score = 5;
    final.home.score = 4;
    update(ledger, season, [final], {}, now + 86_400_000);
    expect(season.picks[0]).toMatchObject({ result: "win", score: [5, 4], close: 9 });
    expect(ledger.rows).toHaveLength(n + 1);
    expect(ledger.rows[n].total).toBeCloseTo(9, 3);
    expect(ledger.open).toEqual({});
    expect(season.checked).toBe(1);
  });

  it("voids postponed games and never prices a game that started", () => {
    const ledger: Ledger = { rows: [...seed], open: {} };
    const season: TrackedTotals = { updated: "", checked: 0, picks: [] };
    const now = Date.parse("2026-09-29T14:00:00Z");
    expect(update(ledger, season, [game({ status: "live" })], { 9: calm }, now)).toEqual([]);
    update(ledger, season, [game({})], { 9: calm }, now);
    update(ledger, season, [game({ status: "postponed" })], {}, now + 1);
    expect(season.picks[0].result).toBe("void");
    expect(ledger.open).toEqual({});
  });

  it("counts units at the logged price and round-trips the ledger", () => {
    expect(gradeTotal({ side: "over", line: 8 }, [4, 4])).toBe("push");
    const base = { id: "", game: "", tip: "", side: "over", line: 8, chance: 0, ev: 0 } as const;
    const pick = { ...base, runs: 0, at: "", price: 120 };
    expect(
      trackedRecord([
        { ...pick, result: "win" },
        { ...pick, result: "loss" },
        { ...pick, result: "void" },
      ]),
    ).toEqual({ wins: 1, losses: 1, pushes: 0, units: expect.closeTo(0.2) });
    expect(unpack(pack(seed[0]))).toEqual(seed[0]);
  });
});

import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import * as m from "../../scripts/cbb/model-unders.mjs";
import type { CbbModelUndersFile } from "@/lib/cbb/model-unders";
import { cbbModelBets } from "@/lib/shared/game-bets";
import { cbbPropPicks } from "@/lib/shared/prop-picks";

const teams = {
  "2": ["AUB", "Auburn Tigers", "Auburn"],
  "5": ["UAB", "UAB Blazers", "UAB"],
};
const tip = "2027-01-05T01:00:00.000Z";
const now = new Date("2027-01-04T15:00Z");
const dist = [0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
const projections = {
  players: [{ id: "77", n: "Ace Glass Jr.", t: "AUB", g: "x1", m: { Rebounds: [4.4, dist] } }],
};
const snap = (at: string, props: unknown[]) => ({
  at,
  games: [{ id: "x1", home: "Auburn Tigers", away: "UAB Blazers", commence: tip, props }],
});
const row = (line: number, under: number | null, book: string, stat = "rebounds") => [
  "Ace Glass",
  "home",
  stat,
  line,
  -110,
  under,
  book,
];
const run = (snaps: unknown[], over: object = {}) =>
  m.build({
    season: "2026-27",
    prev: null,
    pulls: m.lastPulls(snaps),
    projections,
    teams,
    finals: [],
    box: () => undefined,
    now,
    ...over,
  }) as CbbModelUndersFile;

describe("college basketball model unders", () => {
  it("takes the best return at any sportsbook with a real under", () => {
    const f = run([
      snap("2027-01-04T14:00:00Z", [
        row(5.5, null, "draftkings"),
        row(5.5, -120, "fanduel"),
        row(6.5, -130, "caesars"),
        row(6.5, -190, "betmgm"), // too expensive
      ]),
    ]);
    expect(f.posted).toHaveLength(1);
    expect(f.posted[0]).toMatchObject({
      game: "UAB @ AUB",
      team: "AUB",
      market: "Rebounds",
      first: { line: 6.5, under: -130, book: "caesars" },
      model: { proj: 4.4, under: 0.8 },
    });
  });
  it("skips a thin edge, a missing under and a stat it doesn't project", () => {
    const f = run([
      snap("2027-01-04T14:00:00Z", [
        row(4.5, -110, "fanduel"),
        row(6.5, null, "draftkings"),
        row(20.5, -110, "fanduel", "points"),
      ]),
    ]);
    expect(f.posted).toHaveLength(0);
  });
  it("keeps the first line, grades it from the box score and voids a player who sat", () => {
    const a = run([snap("2027-01-04T14:00:00Z", [row(6.5, -110, "fanduel")])]);
    const pulls = m.lastPulls([snap("2027-01-04T20:00:00Z", [row(7.5, -110, "fanduel")])]);
    const finals = [["401", "2027-01-05T01:00Z", "2", 80, "5", 70]];
    const after = (min: number, reb: number) =>
      run([], {
        prev: structuredClone(a),
        pulls,
        finals,
        box: () => ({
          "401": { "2": { "77": ["Ace Glass", min, 10, reb, 1, 0, 0, 0, 0] }, "5": {} },
        }),
        now: new Date("2027-01-05T06:00Z"),
      });
    expect(after(30, 6)).toMatchObject({
      live: [1, 0, 0, 0.91],
      posted: [{ id: "401", result: "win", actual: 6, first: { line: 6.5 } }],
    });
    expect(after(30, 7).live).toEqual([0, 1, 0, -1]);
    expect(after(0, 0).posted[0].result).toBe("void");
  });
  it("shows as tracked, with no star, on the model and game pages", () => {
    const f = run([snap("2027-01-04T14:00:00Z", [row(6.5, -110, "fanduel")])]);
    expect(cbbPropPicks(f)[0]).toMatchObject({
      stars: 0,
      tracked: true,
      book: "FanDuel",
      price: -110,
    });
    const g = { away: "UAB", home: "AUB", when: "2027-01-05T01:00Z" };
    expect(cbbModelBets(f.posted, g)).toHaveLength(1);
    expect(cbbModelBets(f.posted, { ...g, when: "2027-02-05T01:00Z" })).toHaveLength(0);
  });
});

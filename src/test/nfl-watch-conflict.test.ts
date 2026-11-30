import { describe, expect, it } from "vitest";
import { opposingHits, type AngleHit } from "@/lib/nfl/watch-angles";

const hit = (angle: string, label: string, gameId = "espn-401873086", result = "pending") =>
  ({ angle, label, game: { id: gameId }, season: 2026, result, units: 0 }) as unknown as AngleHit;

describe("watch angles on opposite sides of a game", () => {
  // Raiders @ Browns, Nov 29, 2026: the QB-change angle takes CLE, the west-coast-east angle LV
  const qb = hit("qb-change", "CLE -6.5");
  const travel = hit("west-coast-east", "LV +6.5");
  const under = hit("wind-under", "Under 37.5");
  const over = hit("total-gap", "Over 37.5");
  const all = [qb, travel, under, over, hit("road-dog", "LV +6.5", "other-game")];
  it("finds the angle on the other team", () => {
    expect(opposingHits(qb, all)).toEqual([travel]);
    expect(opposingHits(travel, all)).toEqual([qb]);
  });
  it("finds over against under, and doesn't mix spreads with totals", () => {
    expect(opposingHits(under, all)).toEqual([over]);
  });
  it("ignores other games, finished games and angles on the same side", () => {
    const same = hit("road-dog", "LV +6.5");
    expect(opposingHits(same, [same, travel])).toEqual([]);
    expect(
      opposingHits(qb, [qb, hit("west-coast-east", "LV +6.5", "espn-401873086", "win")]),
    ).toEqual([]);
  });
});

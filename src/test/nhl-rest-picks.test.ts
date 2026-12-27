import { describe, expect, it } from "vitest";
import type { NhlGame } from "@/lib/nhl/nhl";
import { nhlRest } from "../../scripts/picks/nhl-picks";

const game = (id: string, away: string, home: string, date: string, over: object = {}) =>
  ({
    id,
    date,
    part: "reg",
    status: "scheduled",
    away: { team: { abbr: away }, score: null },
    home: { team: { abbr: home }, score: null },
    odds: { mlHome: -150, mlAway: 130, open: { mlHome: -140, mlAway: 120 } },
    ...over,
  }) as unknown as NhlGame;

describe("NHL rest picks", () => {
  const before = [
    game("1", "NYR", "DAL", "2026-12-27T00:00Z"), // Dec 26 ET
    game("2", "TOR", "BOS", "2026-12-26T00:00Z"), // Dec 25 ET
  ];
  const next = game("3", "NYR", "BOS", "2026-12-28T00:00Z"); // Dec 27 ET

  it("backs a rested home team against a visitor that played yesterday, at the price then", () => {
    expect(nhlRest(next, [...before, next], 0.61, "now")).toMatchObject({
      id: "3-rest",
      pick: "BOS ML",
      price: -150,
      openHome: -140,
      model: 0.61,
      best: false,
      tag: "rested",
    });
  });

  it("passes when both played yesterday, the visitor rested, or there's no price", () => {
    const tired = game("4", "TOR", "BOS", "2026-12-27T00:00Z");
    expect(nhlRest(next, [...before, tired, next], null, "")).toBeNull();
    expect(nhlRest(next, [before[1], next], null, "")).toBeNull();
    expect(nhlRest({ ...next, odds: undefined }, [...before, next], null, "")).toBeNull();
    expect(nhlRest({ ...next, part: "post" }, [...before, next], null, "")).toBeNull();
  });
});

import { afterEach, describe, expect, it } from "vitest";
import type { Game } from "@/data/shared/games";
import { NFL_RESTING } from "@/data/nfl/nfl-resting";
import { predictionsForGame, restingOverSides, type GamePrediction } from "@/lib/shared/game-model";

// a 2030 test season, so the real lists aren't touched
const g = (
  id: string,
  week: number,
  home: string,
  away: string,
  hs: number | null,
  as: number | null,
  extra = {},
) =>
  ({
    id,
    week,
    status: hs === null ? "scheduled" : "final",
    homeTeamId: home,
    awayTeamId: away,
    kickoffIso: `2030-${week === 18 ? "01-05" : "11-01"}T18:00:00Z`,
    date: "2030-11-01",
    total: 38.5,
    spread: "BUF -3",
    quarters: { home: hs === null ? [] : [hs], away: as === null ? [] : [as] },
    ...extra,
  }) as unknown as Game;
afterEach(() => delete NFL_RESTING[2029]);
const p: GamePrediction = {
  homePoints: 20,
  awayPoints: 17,
  homeLine: -3,
  total: 37,
  homeWinProb: 0.6,
};

describe("NFL ★: week 18 resting team → over", () => {
  it("fires when the resting team is at home", () => {
    NFL_RESTING[2029] = [{ team: "BUF", qb: "Backup", for: "Starter" }];
    const sides = restingOverSides([g("w18", 18, "bills", "jets", null, null)]);
    expect(sides.get("w18")).toBe("home");
    const total = predictionsForGame(
      g("w18", 18, "bills", "jets", null, null),
      p,
      p,
      null,
      undefined,
      true,
      null,
      "home",
    ).find((x) => x.market === "total")!;
    expect(total).toMatchObject({ side: "over", best: true, reason: "rest" });
  });
  it("on the road only against a defense allowing 23+ a game", () => {
    NFL_RESTING[2029] = [{ team: "BUF", qb: "Backup", for: "Starter" }];
    const leaky = [g("a", 3, "jets", "dolphins", 10, 30), g("b", 4, "patriots", "jets", 27, 20)];
    const stingy = [g("a", 3, "jets", "dolphins", 10, 13), g("b", 4, "patriots", "jets", 17, 20)];
    expect(restingOverSides([...leaky, g("w18", 18, "jets", "bills", null, null)]).get("w18")).toBe(
      "away",
    );
    expect(
      restingOverSides([...stingy, g("w18", 18, "jets", "bills", null, null)]).has("w18"),
    ).toBe(false);
  });
  it("not when both teams rest, not before week 18, and the wind under wins in 10+ mph", () => {
    NFL_RESTING[2029] = [
      { team: "BUF", qb: "a", for: "b" },
      { team: "NYJ", qb: "c", for: "d" },
    ];
    expect(restingOverSides([g("w18", 18, "bills", "jets", null, null)]).size).toBe(0);
    NFL_RESTING[2029] = [{ team: "BUF", qb: "a", for: "b" }];
    expect(restingOverSides([g("w17", 17, "bills", "jets", null, null)]).size).toBe(0);
    const windy = predictionsForGame(
      g("w18", 18, "bills", "jets", null, null),
      p,
      p,
      { outdoor: true, wind: 15, temp: 30 },
      undefined,
      true,
      null,
      "home",
    ).find((x) => x.market === "total")!;
    expect(windy.reason).toBe("wind");
  });
});

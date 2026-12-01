import { describe, expect, it } from "vitest";
import type { Game } from "@/data/shared/games";
import { angleHitsForGame } from "@/lib/nfl/watch-angles";

const game = (home: string, away: string) =>
  ({
    id: "g",
    week: 15,
    status: "final",
    homeTeamId: home,
    awayTeamId: away,
    total: 41.5,
    spread: "PIT -3",
    _: 0,
    quarters: { home: [28], away: [15] },
  }) as unknown as Game;
const cold = { outdoor: true, temp: 17, wind: 5, source: "recorded" as const };
const hits = (g: Game) => angleHitsForGame(g, 2025, cold).filter((h) => h.angle === "cold-visitor");

describe("cold-visitor angle: warm-climate visitors only", () => {
  it("flags Miami at Pittsburgh in the cold", () => {
    expect(hits(game("steelers", "dolphins"))).toHaveLength(1);
  });
  it("leaves out dome teams in cold regions (Detroit at Chicago)", () => {
    expect(hits(game("bears", "lions"))).toHaveLength(0);
  });
});

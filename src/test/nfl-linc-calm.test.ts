import { describe, expect, it } from "vitest";
import type { Game } from "@/data/shared/games";
import {
  predictionsForGame,
  type GamePrediction,
  type KickoffWeather,
} from "@/lib/shared/game-model";

const game = (over: Partial<Game> = {}) =>
  ({
    id: "espn-1",
    week: 14,
    status: "scheduled",
    homeTeamId: "eagles",
    awayTeamId: "cowboys",
    kickoffIso: "2026-12-06T18:00:00Z",
    date: "2026-12-06",
    total: 43.5,
    spread: "PHI -3.5",
    ...over,
  }) as unknown as Game;
const p: GamePrediction = {
  homePoints: 22,
  awayPoints: 20,
  homeLine: -3.5,
  total: 42.5,
  homeWinProb: 0.6,
};
const calm = { outdoor: true, wind: 7, temp: 40 } as unknown as KickoffWeather;
const total = (g: Game, w: KickoffWeather | null) =>
  predictionsForGame(g, p, p, w).find((x) => x.market === "total")!;

describe("NFL ★: calm day at the Linc, total under 45 → over", () => {
  it("bets the over even when the model leans under", () => {
    expect(total(game(), calm)).toMatchObject({ side: "over", best: true, reason: "linc" });
  });
  it("not at 45+, not in 10+ mph (that's the wind under), not for other home teams", () => {
    expect(total(game({ total: 45 } as Partial<Game>), calm).best).toBe(false);
    expect(total(game(), { ...calm, wind: 12 } as KickoffWeather)).toMatchObject({
      side: "under",
      reason: "wind",
    });
    expect(total(game({ homeTeamId: "giants" } as Partial<Game>), calm).best).toBe(false);
    expect(total(game(), null).best).toBe(false);
  });
  it("2026 counts only games from Nov 30 on; earlier seasons replay it", () => {
    expect(total(game({ kickoffIso: "2026-11-23T18:00:00Z" } as Partial<Game>), calm).best).toBe(
      false,
    );
    expect(total(game({ kickoffIso: "2025-11-23T18:00:00Z" } as Partial<Game>), calm).best).toBe(
      true,
    );
  });
});

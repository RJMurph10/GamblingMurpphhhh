import { describe, expect, it } from "vitest";
import { overlayGames } from "@/lib/shared/snapshots.server";

describe("overlayGames live play state", () => {
  it("drops the copy's old down and kickoff when the scoreboard has a score", () => {
    const copy = [
      {
        id: "espn-1",
        status: "live",
        spread: "JAX -3",
        downDistance: "1st & 10",
        kicking: { kind: "kickoff", teamId: "pit" },
        playState: "kick",
      },
    ];
    const fresh = [
      {
        id: "espn-1",
        status: "live",
        scoringAlert: { type: "TD", teamId: "jax" },
        playState: "score",
      },
    ];
    const [g] = overlayGames(copy, fresh) as Record<string, unknown>[];
    expect(g.downDistance).toBeUndefined();
    expect(g.kicking).toBeUndefined();
    expect(g.playState).toBe("score");
    expect(g.scoringAlert).toEqual({ type: "TD", teamId: "jax" });
    // other fields the scoreboard lacks still come from the copy
    expect(g.spread).toBe("JAX -3");
  });
});

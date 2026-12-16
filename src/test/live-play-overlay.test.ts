import { describe, expect, it } from "vitest";
import { fillFromCopy, overlayGames } from "@/lib/shared/snapshots.server";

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

  it("keeps the copy's puck line and total when the scoreboard only has the moneyline", () => {
    const copy = [
      {
        id: "401",
        status: "final",
        odds: { spread: -1.5, total: 6.5, mlHome: -150, mlAway: 130 },
        away: { team: { id: "1" }, score: 2 },
      },
    ];
    const fresh = [
      {
        id: "401",
        status: "final",
        odds: { spread: null, total: null, mlHome: -155, mlAway: 135 },
        away: { team: { id: "1" }, score: 3 },
      },
    ];
    const [g] = overlayGames(copy, fresh) as Record<string, any>[];
    expect(g.odds).toEqual({ spread: -1.5, total: 6.5, mlHome: -155, mlAway: 135 });
    expect(g.away.score).toBe(3);
  });

  it("a full fresh schedule keeps the copy's closing lines and adds new games", () => {
    const copy = [{ id: "1", status: "final", odds: { spread: 1.5, total: 6.5, mlHome: 120 } }];
    const fresh = [
      { id: "1", status: "final", odds: { spread: null, total: null, mlHome: 118 } },
      { id: "2", status: "scheduled", odds: { spread: -1.5, total: 5.5 } },
    ];
    const out = fillFromCopy(fresh, copy) as Record<string, any>[];
    expect(out.map((g) => g.id)).toEqual(["1", "2"]);
    expect(out[0].odds).toEqual({ spread: 1.5, total: 6.5, mlHome: 118 });
    expect(out[1].odds).toEqual({ spread: -1.5, total: 5.5 });
  });
});

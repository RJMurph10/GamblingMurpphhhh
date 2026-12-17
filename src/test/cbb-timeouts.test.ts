import { describe, expect, it } from "vitest";
import { cbbTimeoutsLeft } from "@/lib/cbb/cbb-live";
import type { CbbGame, CbbPlay } from "@/lib/cbb/cbb";

const game = (period: number) =>
  ({
    period,
    clock: "5:00",
    away: { team: { id: "A" } },
    home: { team: { id: "H" } },
  }) as unknown as CbbGame;
const play = (teamId: string | undefined, period: number, text: string, clock = "10:00") =>
  ({ teamId, period, clock, text }) as CbbPlay;

describe("college timeouts left", () => {
  it("starts at 4 and doesn't charge media timeouts", () => {
    const plays = [
      play(undefined, 1, "Official TV Timeout"),
      play("A", 1, "Kansas Timeout"),
      play("H", 1, "Official TV Timeout"),
    ];
    expect(cbbTimeoutsLeft(plays, game(1))).toEqual({ away: 3, home: 4 });
  });

  it("carries at most 3 into the 2nd half", () => {
    const plays = [play("A", 1, "Kansas Timeout"), play("A", 2, "Kansas Timeout")];
    // home used none: 4 → 3 after halftime; away 4 − 1 = 3, then one more
    expect(cbbTimeoutsLeft(plays, game(2))).toEqual({ away: 2, home: 3 });
  });

  it("adds one each overtime and gives back a timeout kept on a won challenge", () => {
    const plays = [
      play("A", 2, "Kansas Timeout", "0:30"),
      play("A", 2, "Kansas retains their timeout", "0:30"),
      play("H", 3, "Duke Timeout"),
    ];
    expect(cbbTimeoutsLeft(plays, game(3))).toEqual({ away: 4, home: 3 });
  });
});

import { describe, expect, it } from "vitest";
import { COLLEGE_RULES, estimateShotClock, isBreak, liveBadge, onCourt } from "@/lib/nba/nba-live";

const game = (statusDetail: string, clock: string) =>
  ({
    status: "live",
    statusDetail,
    period: 2,
    clock,
    away: { team: { id: "A", abbr: "DUKE" } },
    home: { team: { id: "H", abbr: "UNC" } },
  }) as never;
const play = (clock: string, kind: string, extra: object = {}) =>
  ({
    id: clock,
    period: 2,
    clock,
    text: kind,
    kind,
    awayScore: 0,
    homeScore: 0,
    scoring: false,
    scoreValue: 0,
    ...extra,
  }) as never;

describe("college games on the shared live court", () => {
  it("a '2nd Half' clock isn't halftime; 'Halftime' is", () => {
    expect(isBreak(game("13:42 - 2nd Half", "13:42"))).toBe(false);
    expect(isBreak(game("Halftime", "0:00"))).toBe(true);
    expect(liveBadge([], game("Halftime", "0:00"), COLLEGE_RULES)).toBe("HALFTIME");
  });
  it("uses the 30-second shot clock and 20-minute halves", () => {
    const made = play("13:56", "Jump Shot", { scoring: true, shooting: true, teamId: "A", text: "made Jumper" });
    expect(estimateShotClock([made], game("13:42 - 2nd Half", "13:42"), COLLEGE_RULES)).toBe(16);
    // start of the half, nothing yet: 30 minus the 6 seconds run off
    expect(estimateShotClock([], game("19:54 - 2nd Half", "19:54"), COLLEGE_RULES)).toBe(24);
  });
  it("tracks substitutions for the five on the floor", () => {
    const team = {
      teamId: "A",
      players: [0, 1, 2, 3, 4, 5].map((i) => ({ id: `a${i}`, starter: i < 5 })),
    };
    const floor = onCourt([play("15:00", "Substitution", { who: ["a5", "a4"] })], [team]);
    expect(floor.get("A")?.sort()).toEqual(["a0", "a1", "a2", "a3", "a5"]);
  });
});

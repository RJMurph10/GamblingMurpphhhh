import { describe, expect, it } from "vitest";
import type { Game, PlayByPlayItem } from "@/data/shared/games";
import { fieldSituation } from "@/lib/shared/live-field";

const abbrs = { away: "JAX", home: "DAL" };
const play = (text: string, over: Partial<PlayByPlayItem> = {}): PlayByPlayItem => ({
  id: text,
  text,
  teamId: "jax",
  ...over,
});
const fg = play("C.Little 55 yard field goal", { header: "4th & 3 at DAL 37", scoring: true });
const game = (plays: PlayByPlayItem[], over: Partial<Game> = {}) =>
  ({
    status: "live",
    clock: "2nd 1:37",
    awayTeamId: "jax",
    homeTeamId: "dal",
    playByPlay: plays,
    ...over,
  }) as Game;
const kick = {
  possession: "away",
  possessionText: "DAL 37",
  downDistance: "4th & 3",
  distance: 3,
  isRedZone: false,
};

describe("the line on the live football field", () => {
  it("stays up after a field goal, good or missed, and through a timeout", () => {
    expect(fieldSituation(game([fg]), abbrs)).toEqual(kick);
    const miss = { ...fg, text: "C.Little 55 yard field goal is no good", scoring: false };
    expect(fieldSituation(game([miss]), abbrs)).toEqual(kick);
    expect(fieldSituation(game([play("Timeout #1 by DAL at 01:37."), fg]), abbrs)).toEqual(kick);
  });
  it("reads school abbreviations with an ampersand", () => {
    const g = game([{ ...fg, header: "4th & 3 at TA&M 37" }]);
    expect(fieldSituation(g, { away: "JAX", home: "TA&M" })?.possessionText).toBe("TA&M 37");
  });
  it("moves to the other team's first down after the kickoff", () => {
    const ko = play("C.Little kicks 65 yards. Touchback. kickoff");
    expect(fieldSituation(game([ko, fg]), abbrs)).toEqual(kick);
    const live = {
      possession: "home",
      possessionText: "DAL 30",
      downDistance: "1st & 10",
    } as const;
    expect(fieldSituation(game([ko, fg], live), abbrs)).toMatchObject(live);
  });
  it("goes away after a touchdown, its extra point, the kickoff and at halftime", () => {
    const live = {
      possession: "away",
      possessionText: "DAL 3",
      downDistance: "1st & Goal",
    } as const;
    const td = play("B.Tuten 3 yard rush, TOUCHDOWN.", {
      scoring: true,
      header: "1st & Goal at DAL 3",
    });
    const xp = play("C.Little extra point is good", { scoring: true });
    const ko = play("C.Little kicks 65 yards. Touchback.");
    for (const plays of [[td], [xp, td], [ko, xp, td], [play("Timeout #1 by DAL."), td]])
      expect(fieldSituation(game(plays, live), abbrs)).toBeNull();
    const block = { ...fg, text: "Field goal BLOCKED, returned for a TOUCHDOWN" };
    expect(fieldSituation(game([block], live), abbrs)).toBeNull();
    expect(fieldSituation(game([fg], { clock: "Halftime" }), abbrs)).toBeNull();
  });
  it("draws goal-to-go kicks to the goal line and follows the live spot otherwise", () => {
    const short = { ...fg, header: "4th & Goal at DAL 6" };
    expect(fieldSituation(game([short]), abbrs)).toMatchObject({ distance: 6, isRedZone: true });
    const live = { possession: "home", possessionText: "DAL 40", downDistance: "2nd & 4" } as const;
    expect(fieldSituation(game([play("D.Prescott pass for 6 yards.")], live), abbrs)).toMatchObject(
      live,
    );
  });
});

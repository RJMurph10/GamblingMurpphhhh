import { describe, expect, it } from "vitest";
import { gameFinder, nflPropPicks, settlePicks, unsettledGames } from "@/lib/shared/prop-picks";
import type { QbStarsFile } from "@/lib/nfl/qb-stars";

const WHEN = "2026-12-27T21:05Z";
const file = {
  season: 2026,
  updated: "",
  rule: { edge: 0.08, minStarts: 3, stat: "Pass yds", side: "over" },
  record: [0, 0, 0, 0],
  picks: [],
  upcoming: [[WHEN, "TEN @ LV", "Fernando Mendoza", "LV", 219.5, -113, 248.4, 0.132, 5]],
} as QbStarsFile;
const find = gameFinder([
  { id: "espn-401", when: WHEN, away: "TEN", home: "LV", status: "final", score: [17, 24] },
]);
const box = (state: string, v: number | "dnp") =>
  new Map([["401", { state, stats: [["Fernando Mendoza", "Pass yds", v]] as never }]]);

describe("picks on games that just ended", () => {
  const picks = nflPropPicks({ qb: file });
  it("are looked up once the game is old enough, and not while it's early", () => {
    expect(picks).toHaveLength(1);
    expect(picks[0].result).toBeNull();
    expect(unsettledGames(picks, find, Date.parse(WHEN) + 3_600_000)).toEqual([]);
    expect(unsettledGames(picks, find, Date.parse(WHEN) + 11 * 3_600_000)).toEqual(["401"]);
  });
  it("get their result at the posted line from the final box score", () => {
    const [p] = settlePicks(picks, find, box("post", 241));
    expect([p.result, p.actual, p.line]).toEqual(["win", 241, 219.5]);
    expect(p.units).toBeCloseTo(100 / 113);
    expect(settlePicks(picks, find, box("post", 219))[0]).toMatchObject({
      result: "loss",
      units: -1,
    });
  });
  it("wait while the game is on, and are void when he didn't play", () => {
    expect(settlePicks(picks, find, box("in", 241))[0].result).toBeNull();
    expect(settlePicks(picks, find, box("post", "dnp"))[0].result).toBe("void");
  });
  it("leave a result the job already posted alone", () => {
    const done = [{ ...picks[0], result: "loss" as const, units: -1 }];
    expect(settlePicks(done, find, box("post", 241))[0].result).toBe("loss");
  });
  it("never stay pending once the game is over: a player missing from the final box score is void", () => {
    const other = new Map([
      ["401", { state: "post", stats: [["Tyler Huntley", "Pass yds", 120]] as never }],
    ]);
    const t = Date.parse(WHEN);
    const at = (h: number, football: boolean) =>
      settlePicks(picks, find, other, t + h * 3_600_000, football)[0].result;
    expect(at(4, false)).toBe("void");
    expect(at(4, true)).toBeNull(); // football: the job may still find his snaps
    expect(at(13, true)).toBe("void");
    // a game nobody could look up
    expect(settlePicks(picks, find, new Map(), t + 6 * 86_400_000)[0].result).toBe("void");
    expect(settlePicks(picks, find, new Map(), t + 86_400_000)[0].result).toBeNull();
  });
});

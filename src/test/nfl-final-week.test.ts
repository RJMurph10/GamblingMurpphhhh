import { describe, expect, it } from "vitest";
// @ts-expect-error plain script
import { build, expectedSpread, restingCall, stakesOf } from "../../scripts/nfl/final-week.mjs";
// @ts-expect-error plain script
import { finalWeek, TEAMS } from "../../scripts/nfl/seeding.mjs";
import type { Game } from "@/data/shared/games";
import { seedText } from "@/lib/nfl/final-week";
import { restingSides } from "@/lib/nfl/final-week.server";
import { restingOverSides } from "@/lib/shared/game-model";

/** Every team beats everyone listed after it in its conference (AFC: BUF best, LV worst; NFC: DAL best, SF worst). */
function season() {
  const games: object[] = [];
  for (const c of [0, 16])
    for (let i = 0; i < 16; i++)
      for (let j = i + 1; j < 16; j++)
        games.push({
          espnId: `${c}-${i}-${j}`,
          week: 1 + ((i + j) % 17),
          home: TEAMS[c + i],
          away: TEAMS[c + j],
          margin: 7,
          spread: 3,
          neutral: false,
          homeQb: { name: `${TEAMS[c + i]} One` },
          awayQb: { name: `${TEAMS[c + j]} One` },
        });
  return games;
}
const last = (home: string, away: string, spread: number | null) => ({
  espnId: `w18-${home}`,
  week: 18,
  home,
  away,
  margin: null,
  spread,
  neutral: false,
  homeQb: { name: "" },
  awayQb: { name: "" },
});

describe("week 18 stakes", () => {
  it("a team two games clear has nothing to play for, and a tie at the top is real", () => {
    const games = season() as { home: string; away: string; margin: number }[];
    const t = finalWeek(games, [
      { home: "LV", away: "TEN" },
      { home: "MIA", away: "BUF" },
    ]);
    const of = (x: string) => t.find((r: { team: string }) => r.team === x);
    expect(of("TEN").out || of("TEN").free).toBe(true);
    // Buffalo 15-0, Miami 14-1: a Miami win ties them, but Buffalo won head to head the first time
    expect(of("BUF").clinched).toBe(true);
    expect(of("BUF").seeds[0]).toBe(1);
  });
  it("sorts stakes: none, small (2-4 or 5-7, no bye), real", () => {
    const t = (seeds: number[], free = false) => ({
      seeds,
      free,
      clinched: !seeds.includes(0),
      out: false,
    });
    expect(stakesOf(t([4], true))).toBe("none");
    expect(stakesOf(t([3, 4]))).toBe("small");
    expect(stakesOf(t([5, 6, 7]))).toBe("small");
    expect(stakesOf(t([1, 2]))).toBe("real");
    expect(stakesOf(t([4, 5]))).toBe("real");
    expect(stakesOf(t([7, 0]))).toBe("real");
  });
  it("needs the line or another quarterback, and a starter who was playing", () => {
    const c = { stakes: "none", healthy: true, move: -6, otherQb: false };
    expect(restingCall(c)).toBe("line");
    expect(restingCall({ ...c, move: -1 })).toBeNull();
    expect(restingCall({ ...c, move: null, otherQb: true })).toBe("quarterback");
    expect(restingCall({ ...c, stakes: "real", otherQb: true })).toBeNull();
    expect(restingCall({ ...c, healthy: false })).toBeNull();
  });
  it("marks a resting team from the line and keeps the call once the game starts", () => {
    const games = [...season(), last("BUF", "LV", -3), last("DAL", "SF", 9)];
    const should = expectedSpread(games, 18)("BUF", "LV");
    expect(should).toBeGreaterThan(1.5);
    const now = build(games, { season: 2026, now: "t" });
    expect(now.settled).toBe(true);
    expect(now.teams.BUF).toMatchObject({ stakes: "none", line: 3, resting: true, why: "line" });
    expect(now.teams.DAL).toMatchObject({ stakes: "none", resting: false });
    const later = build([...season(), last("BUF", "LV", 10), last("DAL", "SF", 9)], {
      season: 2026,
      now: "t2",
      last: now,
      started: (g: { home: string }) => g.home === "BUF",
    });
    expect(later.teams.BUF.resting).toBe(true);
    expect([...restingSides(now)]).toEqual([["w18-BUF", "home"]]);
  });
  it("the ★ over reads the mark on the game", () => {
    const g = (resting?: Game["resting"]) =>
      ({
        id: "x",
        week: 18,
        status: "scheduled",
        homeTeamId: "bills",
        awayTeamId: "jets",
        kickoffIso: "2031-01-05T18:00:00Z",
        date: "2031-01-05",
        quarters: { home: [], away: [] },
        resting,
      }) as unknown as Game;
    expect(restingOverSides([g("home")]).get("x")).toBe("home");
    expect(restingOverSides([g("both")]).size).toBe(0);
    expect(restingOverSides([g()]).size).toBe(0);
  });
  it("writes seeds plainly", () => {
    expect(seedText([4])).toBe("4");
    expect(seedText([2, 3, 4])).toBe("2 to 4");
    expect(seedText([5, 6, 7, 0])).toBe("5 to 7 or out");
    expect(seedText([1, 2, 5, 6])).toBe("1, 2, 5, 6");
  });
});

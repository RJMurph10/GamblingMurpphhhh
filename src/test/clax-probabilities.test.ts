import { describe, expect, it } from "vitest";
import { buildClaxProbabilities } from "@/lib/clax/clax-probabilities";
import type { ClaxGame } from "@/lib/clax/clax";

const side = (abbr: string, score: number, periods: number[]) => ({
  team: { id: abbr, abbr, name: abbr, short: abbr, color: "000000", logo: "", confId: "" },
  score,
  periods,
});

const game = (status: ClaxGame["status"], odds?: ClaxGame["odds"]): ClaxGame =>
  ({
    id: "1",
    date: "2026-05-23T16:00:00Z",
    status,
    statusDetail: "Final",
    period: 4,
    clock: "0:00",
    part: "regular",
    neutral: false,
    conference: false,
    away: side("SYR", 9, [2, 3, 2, 2]),
    home: side("ND", 12, [3, 3, 4, 2]),
    odds,
  }) as unknown as ClaxGame;

describe("college lacrosse probabilities", () => {
  const odds = { spread: -3.5, total: 22.5, mlHome: -200, mlAway: 165 };

  it("draws pregame, each quarter break and the result", () => {
    const pts = buildClaxProbabilities(game("final", odds));
    expect(pts.map((p) => p.playText)).toEqual([
      "Pregame",
      "End of 1st",
      "End of 2nd",
      "End of 3rd",
      "End of 4th",
      "Final",
    ]);
    expect(pts[0].homeWinProbability).toBeGreaterThan(0.6);
    expect(pts[0].homeWinProbability).toBeLessThan(0.72);
    // up 4 after three quarters: a strong favorite
    expect(pts[3].homeWinProbability).toBeGreaterThan(0.9);
    const last = pts[pts.length - 1];
    expect(last.homeWinProbability).toBe(1);
    expect(last.homeCoverProbability).toBe(0); // won by 3, spread -3.5
    expect(last.overProbability).toBe(0); // 21 goals vs 22.5
  });

  it("is empty before faceoff or without a line", () => {
    expect(buildClaxProbabilities(game("scheduled", odds))).toEqual([]);
    expect(buildClaxProbabilities(game("final"))).toEqual([]);
  });
});

describe("college lacrosse play-by-play", () => {
  it("reads goals and draws a point per play", async () => {
    const { claxGoals } = await import("@/lib/clax/clax-pbp");
    const plays: import("@/lib/clax/clax-pbp").ClaxPlay[] = [
      [1, "15:00", 1, "Faceoff won by ND.", null, null],
      [
        1,
        "11:04",
        1,
        "GOAL by ND Brock Behrman (MAN-UP) (FIRST GOAL), Assist by Jalen Seymour, goal number 19 for season.",
        1,
        0,
      ],
      [2, "07:54", 0, "GOAL by SU Max Busenkell, goal number 5 for season.", 1, 1],
    ];
    expect(claxGoals(plays)).toEqual([
      {
        period: 1,
        clock: "11:04",
        home: true,
        scorer: "Brock Behrman",
        assist: "Jalen Seymour",
        tags: ["MAN-UP"],
        homeScore: 1,
        awayScore: 0,
      },
      {
        period: 2,
        clock: "07:54",
        home: false,
        scorer: "Max Busenkell",
        assist: undefined,
        tags: [],
        homeScore: 1,
        awayScore: 1,
      },
    ]);
    const odds = { spread: -3.5, total: 22.5, mlHome: -200, mlAway: 165 };
    const pts = buildClaxProbabilities(game("final", odds), plays);
    expect(pts.length).toBe(plays.length + 2);
    expect(pts[2].homeScore).toBe(1);
    expect(pts[pts.length - 1].playText).toBe("Final");
  });
});

describe("college lacrosse faceoffs and clears", () => {
  it("credits the faceoff man on the winning side's box score", async () => {
    const { claxPlayStats, foOf } = await import("@/lib/clax/clax-pbp");
    type P = import("@/lib/clax/clax-pbp").ClaxPlay;
    const plays: P[] = [
      [
        1,
        "15:00",
        1,
        "Faceoff Tyler Spano vs McMeekin, Andrew won by PU, [15:00] Ground ball.",
        null,
        null,
      ],
      [1, "10:00", 0, "Faceoff Tyler Spano vs McMeekin, Andrew won by ND.", null, null],
      [1, "09:00", 1, "Faceoff Tyler Spano vs McMeekin, Andrew won by PU.", null, null],
      [1, "08:00", 0, "Clear attempt by ND good.", null, null],
      [1, "07:00", 0, "Clear attempt by ND failed.", null, null],
    ];
    const player = (name: string) =>
      [1, name, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] as import("@/lib/clax/clax-pbp").ClaxBoxPlayer;
    const team = (name: string) => ({
      players: [player(name)],
      goalies: [],
      team: {
        goals: 0,
        assists: 0,
        shots: 0,
        sog: 0,
        gb: 0,
        to: 0,
        ct: 0,
        pen: 0,
        penSec: 0,
        ppg: 0,
        ppo: 0,
        ga: 0,
        saves: 0,
      },
    });
    const s = claxPlayStats(plays, { away: team("Tyler Spano"), home: team("Andrew McMeekin") });
    expect(s.faceoffs).toEqual([1, 2]);
    expect(foOf(s, "Andrew McMeekin")).toEqual([2, 1]);
    expect(foOf(s, "Tyler Spano")).toEqual([1, 2]);
    expect(s.clears).toEqual([
      [1, 2],
      [0, 0],
    ]);
  });
});

describe("college lacrosse team season", () => {
  it("adds a team's games and its players", async () => {
    const { claxTeamSeason } = await import("@/lib/clax/clax-pbp");
    type F = import("@/lib/clax/clax-pbp").ClaxGameFile;
    const team = (goals: number, players: [string, number, number][]) => ({
      players: players.map(
        ([n, g, a]) =>
          [
            7,
            n,
            g,
            a,
            g + 1,
            g,
            1,
            0,
            0,
            0,
            0,
            0,
            0,
            1,
          ] as import("@/lib/clax/clax-pbp").ClaxBoxPlayer,
      ),
      goalies: [[1, "Keeper", 60, 5, 10] as import("@/lib/clax/clax-pbp").ClaxBoxGoalie],
      team: {
        goals,
        assists: 0,
        shots: goals * 3,
        sog: goals * 2,
        gb: 30,
        to: 10,
        ct: 5,
        pen: 2,
        penSec: 60,
        ppg: 1,
        ppo: 3,
        ga: 5,
        saves: 10,
      },
    });
    const g1 = game("final");
    const g2 = { ...game("final"), id: "2" } as ClaxGame;
    const files = new Map<string, F>([
      ["1", { plays: [], box: { home: team(12, [["Al", 3, 1]]), away: team(9, [["Bo", 2, 0]]) } }],
      ["2", { plays: [], box: { home: team(8, [["Al", 1, 2]]), away: team(10, [["Bo", 4, 0]]) } }],
    ]);
    const s = claxTeamSeason("ND", [g1, g2], files);
    expect(s.team.gp).toBe(2);
    expect(s.team.goals).toBe(20);
    expect(s.opp.goals).toBe(19);
    expect(s.players).toHaveLength(1);
    expect(s.players[0]).toMatchObject({ name: "Al", gp: 2, g: 4, a: 3 });
    expect(s.goalies[0]).toMatchObject({ gp: 2, saves: 20, ga: 10 });
  });
});

describe("college lacrosse model tiers", () => {
  it("stacks unders, stars home dogs, leans road dogs", async () => {
    const { claxModelFor } = await import("@/lib/clax/clax-model");
    const rates = (shp: number, sv: number) => ({
      n: 8,
      ns: 8,
      gf: 12,
      ga: 12,
      fo: 0.5,
      sv,
      shp,
      pace: 80,
      clr: 0.86,
      to: 13,
    });
    const file = {
      model: {
        features: ["total"],
        mean: [20],
        sd: [1],
        weights: [-1.2],
        intercept: 0,
        tempDefault: 50,
        trainedOn: 1,
        rules: { coldF: 45, shooting: 0.6, luck: 0.04, edge: 1, starEdge: 1.5 },
      },
      games: {},
      teams: { ND: rates(0.3, 0.5), SYR: rates(0.32, 0.6) },
      record: {},
    } as never;
    const g = {
      ...game("scheduled", { spread: 3.5, total: 22, mlHome: 150, mlAway: -180 }),
      weather: { tempF: 38, precipIn: 0, windMph: 5, gustMph: 8, code: 0 },
    } as ClaxGame;
    const v = claxModelFor(g, file)!;
    // total 22 is 2 SD over the mean → model under 2.4, plus cold, plus .62 shooting: a stack
    expect(v.picks.map((p) => [p[0], p[1], p[5]])).toEqual([
      ["stack", "under", "★★"],
      ["home-dog", "home", "★"],
    ]);
  });
});

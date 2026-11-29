import { describe, expect, it } from "vitest";
import {
  compactNllMatch,
  goalieSecs,
  nllFeedSeasonId,
  sameNllTeam,
  trustedClinch,
} from "@/lib/nll/nll-match";

const v = (n: number) => ({ valueDisplay: String(n), value: n });
// shaped like the feed's data_type=match record (Fri 11/27 SSK @ OSH, trimmed)
const raw = {
  details: {
    id: 720098339,
    weekNumber: 1,
    attendance: 5049,
    date: { utcMatchStart: "2026-11-28T00:30:00.000Z" },
    venue: { name: "Tribute Communities Centre" },
    status: { typeName: "Complete", remainingDisplay: "Full Time" },
    home: { id: 548, code: "OSH", score: { score: 12 } },
    away: { id: 540, code: "SSK", score: { score: 11 } },
  },
  box_score: {
    home: { q1: 3, q2: 4, q3: 1, q4: 4, ot1: "-", ot2: "-", total: 12, team_cell_data: "<div/>" },
    away: { q1: 4, q2: 2, q3: 3, q4: 2, ot1: "-", ot2: "-", total: 11 },
  },
  stats_squad: {
    home: {
      SHOT_ON_GOAL: 48,
      FACEOFF: 27,
      FACEOFF_WIN: 19,
      POWER_PLAY: 1,
      GOAL_POWER_PLAY: 1,
      PENALTY_MINUTES: 15,
      team_cell_data: "x",
    },
    away: {
      SHOT_ON_GOAL: 60,
      FACEOFF: 27,
      FACEOFF_WIN: 8,
      POWER_PLAY: 4,
      GOAL_POWER_PLAY: 1,
      PENALTY_MINUTES: 8,
    },
  },
  stats_players: {
    player_stats: {
      "1034688": {
        GOAL: v(4),
        ASSIST_GOAL: v(2),
        POINTS: v(6),
        SHOT_ON_GOAL: v(12),
        LOOSE_BALL: null,
      },
      "13478": {
        GOALKEEPER_WIN: v(1),
        GOAL_ALLOWED: v(11),
        SAVE: v(49),
        TIME_ON_FIELD_GK: { valueDisplay: "60:00", value: "60:00" },
      },
      "999": { GOAL: null },
    },
  },
  players: {
    "1034688": {
      fullname: "Sam Shooter",
      team_id: 548,
      positions: { season: { code: "F" }, selected: { code: "F" } },
    },
    "13478": {
      fullname: "Gus Goalie",
      team_id: 548,
      positions: { season: { code: "G" }, selected: { code: "G" } },
    },
  },
  goals: {
    "1": [
      {
        team_id: 540,
        remaining_time: "13:06",
        player: { fullname: "Dan Lintner", id: 14107 },
        current_score: { home: 0, away: 1 },
        power_play_goal: true,
        assists: [{ fullname: "Matthew Dinsdale" }],
      },
    ],
  },
  penalties: {
    "2": [
      {
        squad: { code: "OSH" },
        player: { fullname: "Pat Penalty" },
        displayValue: "2 Minutes",
        remainingTime: "05:59",
        penaltyName: "Holding",
      },
    ],
  },
};

describe("NLL feed match record", () => {
  const m = compactNllMatch(raw, "REG");
  it("keeps scores, quarters and team stats", () => {
    expect(m.home).toMatchObject({
      code: "OSH",
      score: 12,
      q: [3, 4, 1, 4],
      sog: 48,
      fo: 27,
      fow: 19,
      pp: 1,
      ppg: 1,
      pim: 15,
    });
    expect(m.away.q).toEqual([4, 2, 3, 2]);
    expect(m.att).toBe(5049);
    expect(m.clock).toBeNull();
  });
  it("lines up each player with his team, dropping players not on the lineup", () => {
    expect(m.players).toHaveLength(2);
    const shooter = m.players.find((p) => p.name === "Sam Shooter");
    const goalie = m.players.find((p) => p.name === "Gus Goalie");
    expect(shooter).toMatchObject({
      name: "Sam Shooter",
      team: "OSH",
      pos: "F",
      g: 4,
      a: 2,
      pts: 6,
      sog: 12,
    });
    expect(shooter).not.toHaveProperty("lb");
    expect(goalie).toMatchObject({ pos: "G", w: 1, ga: 11, sv: 49, min: "60:00" });
  });
  it("logs goals and penalties with quarter and clock", () => {
    expect(m.goals[0]).toEqual({
      q: 1,
      t: "13:06",
      team: "SSK",
      by: "Dan Lintner",
      byId: 14107,
      ast: ["Matthew Dinsdale"],
      pp: true,
      h: 0,
      a: 1,
    });
    expect(m.penalties[0]).toEqual({
      q: 2,
      t: "05:59",
      team: "OSH",
      by: "Pat Penalty",
      what: "Holding",
      min: 2,
    });
  });
  it("adds overtime quarters only when played", () => {
    const ot = compactNllMatch({
      ...raw,
      box_score: { home: { ...raw.box_score.home, ot1: 1 }, away: raw.box_score.away },
    });
    expect(ot.home.q).toEqual([3, 4, 1, 4, 1]);
  });
});

describe("NLL feed helpers", () => {
  it("matches feed teams to ESPN teams by code or name", () => {
    const osh = { abbr: "OSH", name: "Oshawa FireWolves", short: "FireWolves" };
    expect(sameNllTeam({ code: "OSH" }, osh)).toBe(true);
    expect(sameNllTeam({ code: "ALB", nickname: "Firewolves" }, osh)).toBe(true);
    expect(
      sameNllTeam({ code: "SSK", nickname: "Rush", displayName: "Saskatchewan Rush" }, osh),
    ).toBe(false);
  });
  it("maps seasons to feed ids", () => {
    expect(nllFeedSeasonId(2026)).toBe(226);
    expect(nllFeedSeasonId(2022)).toBe(222);
    expect(nllFeedSeasonId(2019)).toBeNull();
    expect(goalieSecs("59:30")).toBe(3570);
  });
});

describe("NLL clinch marks", () => {
  const rows = (s: string) =>
    s
      .split(" ")
      .map((x, i) => ({
        name: `Team ${i + 1}`,
        nickname: "",
        clinch: x === "-" ? "" : x,
        position: i + 1,
      }));
  it("keeps a finished season's marks (2025-26 final: z, seven x, six y)", () => {
    const m = trustedClinch(rows("z x x x x x x x y y y y y y"));
    expect(m.size).toBe(14);
    expect(m.get("Team 1")).toBe("z");
    expect(m.get("Team 14")).toBe("y");
  });
  it("drops stale marks that don't fit the table (2026-27 after one game)", () => {
    expect(trustedClinch(rows("y x y x x x y y x x z x")).size).toBe(0);
  });
  it("keeps partial marks mid-season", () => {
    const m = trustedClinch(rows("x x - - - - - - - - - y"));
    expect([...m.values()]).toEqual(["x", "x", "y"]);
  });
});

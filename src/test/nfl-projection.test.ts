import { describe, expect, it } from "vitest";
import { withNflModel, type NflProjectionsFile } from "@/lib/nfl/projection";
import type { GamePropProjections } from "@/lib/shared/player-projection-model";

const stat = (projected: number) => ({
  projection: {
    projected,
    lower: 0,
    upper: 99,
    form: projected,
    defense: 1.1,
    script: 1,
    opportunity: 1.2,
    games: 8,
    role: "starter" as const,
  },
  accuracy: { n: 0, inRangePct: null, mae: null, overPct: null },
  history: [],
});
const use = (role: "starter" | "backup", ruledOut = false) => ({
  targetShare: 0,
  carryShare: 0.5,
  ruledOut,
  role,
});
const own: GamePropProjections = {
  week: 17,
  modelVersion: "v",
  players: {
    "1": { rush_att: stat(10), rush_yds: stat(40), pass_yds: stat(200) },
    "2": { rush_att: stat(0) },
    "3": { rush_att: stat(7) },
  },
  usage: { "1": use("starter"), "2": use("backup"), "3": use("starter", true) },
  lastSeasonPlayers: 0,
  accuracy: { overall: { n: 0, inRangePct: null, mae: null, overPct: null }, byCategory: {} },
};
const player = (id: string) => ({
  id,
  n: "A",
  t: "JAX",
  pos: "RB",
  g: "77",
  m: { Carries: [15.2, 11, 19], "Pass yds": [250, 200, 300] } as Record<
    string,
    [number, number, number]
  >,
  log: {
    Carries: [
      [15, "TEN", 12, 8, 16, 14],
      [16, "IND", 13, 9, 17, 20],
    ],
  } as NflProjectionsFile["players"][number]["log"],
});
const file: NflProjectionsFile = {
  season: 2026,
  updated: "",
  hidden: ["Pass yds", "Pass TDs"],
  games: [],
  players: [player("1"), player("2"), player("3")],
};

describe("NFL projection model on the props page", () => {
  const out = withNflModel(own, file, "espn-77");
  it("replaces the stats it covers, with its own past weeks", () => {
    const c = out.players["1"].rush_att;
    expect(c.projection).toMatchObject({ projected: 15.2, lower: 11, upper: 19, learned: true });
    expect(c.accuracy).toMatchObject({ n: 2, inRangePct: 50, mae: 4.5 });
    expect(out.accuracy.byCategory.rushing?.n).toBe(2);
  });
  it("leaves passing yards, missing stats, backups and ruled-out players alone", () => {
    expect(out.players["1"].pass_yds.projection?.projected).toBe(200);
    expect(out.players["1"].rush_yds.projection?.projected).toBe(40);
    expect(out.players["2"].rush_att.projection?.projected).toBe(0);
    expect(out.players["3"].rush_att.projection?.projected).toBe(7);
  });
  it("changes nothing for another game or without the file", () => {
    expect(withNflModel(own, file, "espn-78")).toBe(own);
    expect(withNflModel(own, null, "espn-77")).toBe(own);
  });
});

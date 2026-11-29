import { describe, expect, it } from "vitest";
import {
  ageOn,
  decodeNllLog,
  gaa,
  nllGoalieLeaders,
  nllLeaders,
  nllTeamByCode,
  savePct,
  type NllPlayerRow,
} from "@/lib/nll/nll-players";
import type { NllTeam } from "@/lib/nll/nll";

const COLS = [
  "match",
  "date",
  "po",
  "team",
  "opp",
  "home",
  "for",
  "against",
  "ot",
  "g",
  "a",
  "pts",
  "sog",
  "lb",
  "to",
  "ct",
  "blk",
  "pim",
  "sv",
  "ga",
  "secs",
  "started",
];
const row = (o: Partial<NllPlayerRow>): NllPlayerRow => ({
  id: 1,
  n: "X",
  t: "BUF",
  pos: "F",
  gp: 18,
  g: 0,
  a: 0,
  pts: 0,
  sog: 0,
  lb: 0,
  to: 0,
  ct: 0,
  blk: 0,
  pim: 0,
  ...o,
});

describe("NLL player file", () => {
  it("decodes game-log rows by the file's columns", () => {
    const [g] = decodeNllLog(COLS, [
      [
        703332113,
        "2025-11-30T03:00:00.000Z",
        0,
        "VAN",
        "COL",
        1,
        7,
        10,
        0,
        1,
        6,
        7,
        8,
        5,
        4,
        0,
        0,
        0,
        0,
        0,
        0,
        1,
      ],
    ]);
    expect(g).toMatchObject({
      match: 703332113,
      team: "VAN",
      opp: "COL",
      home: true,
      for: 7,
      against: 10,
      ot: false,
      g: 1,
      a: 6,
      pts: 7,
      sog: 8,
      lb: 5,
      to: 4,
      started: true,
      playoffs: false,
    });
  });
  it("ranks skaters and leaves goalies out", () => {
    const ps = [
      row({ id: 1, pts: 124, n: "Bal" }),
      row({ id: 2, pts: 119 }),
      row({
        id: 3,
        pos: "G",
        pts: 2,
        gk: { gp: 18, gs: 18, w: 13, l: 5, sv: 800, ga: 180, secs: 60000 },
      }),
    ];
    expect(nllLeaders(ps, "pts").map((p) => p.id)).toEqual([1, 2]);
  });
  it("needs 5 games for per-game boards", () => {
    const ps = [row({ id: 1, gp: 2, pts: 20 }), row({ id: 2, gp: 18, pts: 90 })];
    expect(nllLeaders(ps, "pts", true).map((p) => p.id)).toEqual([2]);
  });
  it("ranks goalies by save % among those with real minutes", () => {
    const gk = (id: number, sv: number, ga: number, secs: number) =>
      row({ id, pos: "G", gk: { gp: 1, gs: 1, w: 0, l: 0, sv, ga, secs } });
    expect(
      nllGoalieLeaders([gk(1, 800, 200, 60000), gk(2, 900, 150, 60000), gk(3, 50, 2, 3000)]).map(
        (p) => p.id,
      ),
    ).toEqual([2, 1]);
    expect(savePct(918, 178)).toBe(".838");
    expect(gaa(176, 67048)).toBe("9.45");
  });
  it("finds the ESPN team for feed codes, including Saskatchewan's", () => {
    const teams = [
      { id: "1", abbr: "SAS" },
      { id: "2", abbr: "BUF" },
    ] as NllTeam[];
    expect(nllTeamByCode(teams, "SSK")?.id).toBe("1");
    expect(nllTeamByCode(teams, "BUF")?.id).toBe("2");
    expect(nllTeamByCode(teams, "NY")).toBeUndefined();
  });
  it("works out age", () => {
    expect(ageOn("1999-09-14", new Date("2026-11-28"))).toBe(27);
    expect(ageOn("1999-12-14", new Date("2026-11-28"))).toBe(26);
  });
});

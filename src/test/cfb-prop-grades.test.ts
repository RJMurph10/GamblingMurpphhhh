import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { gradeGame, playerId, seasonOf, targets } from "../../scripts/cfb/grade-cfb-props.mjs";

const player = (id: string, displayName: string, stats: string[]) => ({
  athlete: { id, displayName },
  stats,
});
const summary = (completed: boolean) => ({
  header: {
    competitions: [
      {
        status: { type: { completed } },
        competitors: [
          { homeAway: "home", score: "31", team: { id: "1", abbreviation: "OU" } },
          { homeAway: "away", score: "17", team: { id: "2", abbreviation: "SC" } },
        ],
      },
    ],
  },
  drives: {
    previous: [
      {
        plays: [
          {
            text: "(01:56) Shotgun #10 J.Mateer pass incomplete short right to #4 D.Burks thrown to OU44",
          },
        ],
      },
    ],
  },
  boxscore: {
    players: [
      {
        team: { id: "1", abbreviation: "OU" },
        statistics: [
          {
            name: "passing",
            labels: ["C/ATT", "YDS", "AVG", "TD", "INT"],
            athletes: [player("10", "John Mateer", ["21/33", "262", "7.9", "2", "1"])],
          },
          {
            name: "rushing",
            labels: ["CAR", "YDS", "AVG", "TD", "LONG"],
            athletes: [player("10", "John Mateer", ["9", "41", "4.6", "1", "17"])],
          },
          {
            name: "receiving",
            labels: ["REC", "YDS", "AVG", "TD", "LONG"],
            athletes: [player("11", "Isaiah Sategna III", ["6", "88", "14.7", "1", "34"])],
          },
          {
            name: "kicking",
            labels: ["FG", "PCT", "LONG", "XP", "PTS"],
            athletes: [player("12", "Tate Sandell", ["1/2", "50.0", "38", "4/4", "7"])],
          },
        ],
      },
    ],
  },
});
const board = {
  id: "1",
  date: "2026-10-31T20:15Z",
  name: "SC @ OU",
  home: { abbr: "OU", name: "Oklahoma Sooners" },
  away: { abbr: "SC", name: "South Carolina Gamecocks" },
  props: [
    ["John Mateer", "", "Pass yds", 249.5, -110, -118, 249.5],
    ["John Mateer", "OU", "Pass+Rush yds", 299.5, -110, -110, 299.5],
    ["John Mateer", "OU", "Completions", 21.5, -110, -110, 21.5],
    ["Isaiah Sategna", "OU", "Longest rec", 24.5, -110, -110, 24.5, [[29.5, 150]]],
    ["Tate Sandell", "OU", "Kicking pts", 7.5, -110, -110, 7.5],
    ["Tate Sandell", "OU", "FGs made", 1.5, 100, -130, 1.5],
    ["Deion Burks", "OU", "Rec yds", 30.5, -110, -110, 30.5],
    ["Out Injured", "SC", "Rec yds", 20.5, -110, -110, 20.5],
  ],
  bk: { "John Mateer|Pass yds": "CLOSE" },
};

describe("college football prop grading", () => {
  it("grades each market, a targeted receiver without a catch as 0, and leaves an unseen player open", () => {
    const g = gradeGame(board, summary(true));
    expect(g.home).toEqual({ abbr: "OU", name: "Oklahoma Sooners", score: 31 });
    expect(g.props.map((p: unknown[]) => p[6])).toEqual([262, 303, 21, 34, 7, 1, 0, null]);
    expect(g.props[0].slice(0, 6)).toEqual(["John Mateer", "OU", "Pass yds", 249.5, -110, -118]);
    expect(g.bk).toEqual(board.bk);
  });

  it("reads who an incompletion was thrown to, however the play text is written", () => {
    const t = (text: string) => [...targets({ drives: { previous: [{ plays: [{ text }] }] } })];
    expect(t("#2 J.Curtis pass incomplete deep left to #1 C.Dawn, Jr. thrown to VAN44")).toEqual([
      "cdawn",
    ]);
    expect(
      t("A.Mendoza pass incomplete short to #4 J.Allen thrown to VT 10 broken up by #16 N.C"),
    ).toEqual(["jallen"]);
    expect(t("John Mateer pass incomplete to Deion Burks")).toEqual(["deion burks"]);
    expect(t("J.Curtis pass complete to #8 J.Conner for 9 yards")).toEqual([]);
  });

  it("waits for the final", () => {
    expect(gradeGame(board, summary(false))).toBeNull();
    expect(gradeGame(board, null)).toBeNull();
  });

  it("keeps two players who could both be the name apart", () => {
    const box = { a: { n: "Chris Lofton", tm: "APP" }, b: { n: "Cam Lofton", tm: "APP" } };
    expect(playerId("Chris Lofton", "APP", box)).toBe("a");
    expect(playerId("C. Lofton", "", box)).toBeNull();
  });

  it("puts January bowls in the season that started the year before", () => {
    expect(seasonOf("2027-01-02T01:00Z")).toBe("2026");
    expect(seasonOf("2026-10-31T20:15Z")).toBe("2026");
  });
});

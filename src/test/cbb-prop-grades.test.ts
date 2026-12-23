import { describe, expect, it } from "vitest";
import {
  boxOf,
  espnGame,
  gradeBoard,
  playerLine,
  seasonLabel,
  // @ts-expect-error plain .mjs script without types
} from "../../scripts/cbb/grade-cbb-props.mjs";

const teams = {
  "1": ["UCONN", "UConn Huskies", "UConn"],
  "2": ["KU", "Kansas Jayhawks", "Kansas"],
  "3": ["KSU", "Kansas State Wildcats", "Kansas State"],
  "4": ["ARIZ", "Arizona Wildcats", "Arizona"],
};
const when = "2026-12-16T23:30:00Z";
const games = [
  ["10", when, "1", 80, "2", 70],
  ["11", when, "3", 60, "4", 75],
];
const names = ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK"];
const summary = {
  boxscore: {
    players: [
      {
        team: { id: "1" },
        statistics: [
          {
            names,
            athletes: [
              {
                athlete: { id: "a", displayName: "José Guard Jr." },
                stats: ["31", "18", "6-11", "4-7", "2-2", "5", "6", "2", "1", "0"],
              },
              { athlete: { id: "b", displayName: "Bench Wing" }, didNotPlay: true, stats: [] },
            ],
          },
        ],
      },
    ],
  },
};

describe("college basketball prop grading", () => {
  it("finds the ESPN game by both schools, also with home and away swapped", () => {
    const b = { home: "Kansas Jayhawks", away: "Connecticut Huskies", commence: when };
    expect(espnGame(b, games, teams)).toMatchObject({ game: games[0], flipped: true });
    // Kansas and Kansas State both play: the school's own game wins
    const c = { home: "Kansas State Wildcats", away: "Arizona Wildcats", commence: when };
    expect(espnGame(c, games, teams)).toMatchObject({ game: games[1], flipped: false });
    expect(espnGame({ ...b, commence: "2026-12-18T23:30:00Z" }, games, teams)).toBeNull();
    expect(espnGame({ home: "Duke", away: "Iowa", commence: when }, games, teams)).toBeNull();
  });

  it("reads the box score and grades each market, with DNPs void and unknown players left open", () => {
    const box = boxOf(summary);
    expect(box["1"].a).toEqual(["José Guard Jr.", 31, 18, 5, 6, 4, 1, 0, 2]);
    const board = {
      home: "UConn",
      away: "Kansas",
      props: [
        ["Jose Guard", "home", "Points", 17.5, -110, null, 17.5],
        ["Jose Guard", "home", "Pts+Reb+Ast", 29.5, -115, -115, 29.5],
        ["Jose Guard", "home", "3-pointers", 2.5, 120, null, 2.5],
        ["Bench Wing", "home", "Rebounds", 3.5, -110, null, 3.5],
        ["Nobody Known", "away", "Points", 9.5, -110, null, 9.5],
      ],
      bp: { "Jose Guard|Points": [-110, "DraftKings", -118, "FanDuel"] },
    };
    const r = gradeBoard(board, { game: games[0], flipped: false }, teams, box);
    expect(r.game.name).toBe("KU @ UCONN");
    expect(r.game.home).toEqual({ abbr: "UCONN", name: "UConn Huskies", score: 80 });
    expect(r.game.props).toEqual([
      ["Jose Guard", "UCONN", "Points", 17.5, -110, -118, 18],
      ["Jose Guard", "UCONN", "Pts+Reb+Ast", 29.5, -115, -115, 29],
      ["Jose Guard", "UCONN", "3-pointers", 2.5, 120, null, 4],
      ["Bench Wing", "UCONN", "Rebounds", 3.5, -110, null, null, 1],
      ["Nobody Known", "KU", "Points", 9.5, -110, null, null],
    ]);
    expect(r.missing).toBe(1);
  });

  it("matches a nickname by first initial and last name only when one player fits", () => {
    const row = ["Cameron Boozer", 30];
    expect(playerLine("Cam Boozer", { a: row })).toBe(row);
    expect(playerLine("Cam Boozer", { a: row, b: ["Cayden Boozer", 30] })).toBeNull();
  });

  it("names the season by its start year until July", () => {
    expect(seasonLabel(new Date("2027-03-01T00:00:00Z"))).toBe("2026-27");
  });
});

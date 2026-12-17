import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { boardOf } from "../../scripts/cbb/build-cbb-props.mjs";
import { matchBoard, type CbbPropBoard } from "@/lib/cbb/cbb-props.functions";
import { cbbPropResults } from "@/components/cbb/CbbPropsTab";
import { halvesAsQuarters } from "@/components/shared/GameLinesPanel";
import type { CbbBoxTeam } from "@/lib/cbb/cbb";

const game = (props: unknown[]) => ({
  id: "x",
  home: "Rutgers",
  away: "St. Peters",
  commence: "2026-12-16T23:30:00.000Z",
  props,
});

describe("college basketball prop boards", () => {
  it("takes DraftKings' line, the best price per side across books, and where it opened", () => {
    const b = boardOf([
      {
        at: "2026-12-16T15:00:00Z",
        game: game([["A Guard", "home", "points", 13.5, -110, null, "draftkings"]]),
      },
      {
        at: "2026-12-16T21:00:00Z",
        game: game([
          ["A Guard", "home", "points", 14.5, -115, null, "draftkings"],
          ["A Guard", "home", "points", 14.5, -105, -120, "fanduel"],
          ["B Wing", "away", "rebounds", 6.5, 120, -150, "betmgm"],
          ["B Wing", "away", "dunks", 1.5, 120, -150, "betmgm"],
        ]),
      },
    ]);
    expect(b.props).toEqual([
      ["B Wing", "away", "Rebounds", 6.5, 120, -150, 6.5],
      ["A Guard", "home", "Points", 14.5, -115, null, 13.5],
    ]);
    expect(b.bp["A Guard|Points"]).toEqual([-105, "FanDuel", -120, "FanDuel"]);
    expect(b.bk).toEqual({ "B Wing|Rebounds": "MGM" });
  });

  it("matches ESPN's game by both schools, or by one exact school when it's the only game", () => {
    const boards = [
      { id: "1", home: "Rutgers", away: "St. Peters", commence: "2026-12-16T23:30:00Z" },
      { id: "2", home: "Duke", away: "Kansas", commence: "2026-12-16T23:30:00Z" },
    ] as CbbPropBoard[];
    const when = "2026-12-16T23:30:00Z";
    expect(
      matchBoard(boards, ["Kansas Jayhawks", "Kansas"], ["Duke Blue Devils", "Duke"], when),
    ).toMatchObject({
      board: { id: "2" },
      flipped: true,
    });
    expect(
      matchBoard(
        boards,
        ["Rutgers Scarlet Knights", "Rutgers"],
        ["Saint Peter's Peacocks", "Saint Peter's"],
        when,
      ),
    ).toMatchObject({ board: { id: "1" }, flipped: false });
    expect(matchBoard(boards, ["Rutgers"], ["Duke"], "2026-12-18T23:30:00Z")).toBeNull();
  });

  it("grades from the box score, combos summed, threes from made-attempted", () => {
    const box = [
      {
        teamId: "1",
        abbr: "RUTG",
        labels: ["MIN", "3PT", "REB", "AST", "PTS"],
        totals: [],
        players: [
          { id: "1", name: "A Guard", starter: true, stats: ["30", "3-7", "4", "5", "18"] },
          { id: "2", name: "C Bench", starter: false, dnp: "Coach's decision", stats: [] },
        ],
      },
    ] as unknown as CbbBoxTeam[];
    const board = {
      props: [
        ["A Guard", "RUTG", "Pts+Reb+Ast", 25.5, -110, null, null],
        ["A Guard", "RUTG", "3-pointers", 2.5, -110, null, null],
        ["C Bench", "RUTG", "Points", 4.5, -110, null, null],
      ],
    } as never;
    const r = cbbPropResults(board, box);
    expect(r.get("A Guard|Pts+Reb+Ast")).toBe(27);
    expect(r.get("A Guard|3-pointers")).toBe(3);
    expect(r.get("C Bench|Points")).toBe("dnp");
  });

  it("puts men's halves in the quarter slots the lines panel settles by", () => {
    expect(halvesAsQuarters([35], "live")).toEqual([35, 0]);
    expect(halvesAsQuarters([35, 20], "live")).toEqual([35, 0, 20]);
    expect(halvesAsQuarters([35, 40], "final")).toEqual([35, 0, 40, 0]);
    expect(halvesAsQuarters([35, 40, 8], "final")).toEqual([35, 0, 40, 0, 8]);
  });
});

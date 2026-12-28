import { describe, expect, it } from "vitest";
import { isRebStrong } from "@/lib/nba/nba-reb-stars";
// @ts-expect-error plain JS module without types
import { bestUnder, modelBest, slateOf } from "../../scripts/line-history/nba-reb-slate.mjs";
// @ts-expect-error plain JS module without types
import * as builder from "../../scripts/line-history/nba-reb-stars.mjs";

const date = "2026-12-23T00:00Z";
const now = new Date("2026-12-22T15:00:00Z");
// projection 0.2 × 30 = 6.0
const stars = {
  names: { "7": ["José Center Jr.", "TOR"], "8": ["Low Wing", "WSH"] },
  inputs: { "7": [0.2, 0.2, 30, 20], "8": [0.2, 0.2, 30, 5] },
};
const board = (line: number, under: number | null) => [
  {
    id: "1",
    date,
    name: "TOR @ WSH",
    props: [
      ["Jose Center", "TOR", "Rebounds", line, 100, under, line],
      ["Jose Center", "TOR", "Points", 20.5, -110, -110, 20.5],
      ["Low Wing", "WSH", "Rebounds", 9.5, -110, -110, 9.5],
    ],
  },
];

describe("today's ★ rebound unders", () => {
  it("posts a pick with the line and price when it first qualified, and keeps them as the line moves", () => {
    const a = slateOf({ upcoming: board(7.5, -105), stars, prev: null, props: null, now });
    expect(a.picks).toHaveLength(1); // the wing has only 5 games
    expect(a.picks[0]).toMatchObject({
      playerId: "7",
      proj: 6,
      live: true,
      first: { line: 7.5, under: -105, at: now.toISOString() },
    });
    const later = new Date("2026-12-22T20:00:00Z");
    const b = slateOf({ upcoming: board(6.5, -120), stars, prev: a, props: null, now: later });
    expect(b.picks[0]).toMatchObject({ line: 6.5, under: -120, live: false });
    expect(b.picks[0].first).toEqual(a.picks[0].first);
  });

  it("drops started games and lines that never qualified", () => {
    const tip = new Date("2026-12-23T00:01:00Z");
    expect(slateOf({ upcoming: board(7.5, -105), stars, prev: null, now: tip }).picks).toEqual([]);
    expect(slateOf({ upcoming: board(6.5, -110), stars, prev: null, now }).picks).toEqual([]);
    expect(slateOf({ upcoming: board(7.5, null), stars, prev: null, now }).picks).toEqual([]);
  });

  it("finds the best under: the highest line, then the best price, never past −160", () => {
    const game = (commence: string) => ({
      commence,
      props: [
        ["Jose Center", "away", "rebounds", 7.5, -110, -120, "draftkings"],
        ["Jose Center", "away", "rebounds", 7.5, -115, -105, "fanduel"],
        ["Jose Center", "away", "rebounds", 8.5, 120, -170, "betmgm"],
        ["Jose Center", "away", "points", 20.5, -110, 100, "caesars"],
      ],
    });
    expect(bestUnder("José Center Jr.", date, { games: [game(date)] })).toEqual([
      7.5,
      -105,
      "FanDuel",
    ]);
    expect(bestUnder("José Center Jr.", date, { games: [game("2026-12-25T00:00Z")] })).toBeNull();
  });

  it("marks the strong unders by line and by how far below it the projection is", () => {
    expect(isRebStrong(4.5, 4)).toBe(true);
    expect(isRebStrong(5.5, 4.9)).toBe(true);
    expect(isRebStrong(9.5, 6.5)).toBe(true);
    expect(isRebStrong(9.5, 8)).toBe(false);
    expect(isRebStrong(3.5, 3)).toBe(false);
  });

  it("adds up a record at each price", () => {
    const p = (o: number, r: string) => [date, "1", "g", "p", "t", 7.5, o, 6, 5, r];
    expect(
      builder.rebRecord([p(-110, "win"), p(120, "win"), p(-150, "loss"), p(-110, "push")]),
    ).toEqual([2, 1, 1, 1.11]);
  });

  it("gives the model's picks their best book, from this morning's prices only", () => {
    const pick = { id: "1", date, player: "José Center Jr.", market: "Blocks", line: 1.5 };
    const props = {
      at: "2026-12-22T15:10:00Z",
      games: [
        {
          commence: date,
          props: [
            ["Jose Center", "away", "blocks", 1.5, -110, -135, "draftkings"],
            ["Jose Center", "away", "blocks", 1.5, -110, -115, "fanduel"],
            ["Jose Center", "away", "rebounds", 7.5, -110, 100, "betmgm"],
          ],
        },
      ],
    };
    const at = new Date("2026-12-22T18:00:00Z");
    expect(modelBest({ picks: [pick] }, props, at)).toEqual({
      "1|José Center Jr.|Blocks": [1.5, -115, "FanDuel"],
    });
    // a lower line isn't better, whatever it pays; and yesterday's pull is out
    expect(modelBest({ picks: [{ ...pick, line: 2.5 }] }, props, at)).toEqual({});
    expect(modelBest({ picks: [pick] }, { ...props, at: "2026-12-21T15:10:00Z" }, at)).toEqual({});
  });
});

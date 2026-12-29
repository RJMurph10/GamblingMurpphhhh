import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import * as u from "../../scripts/cfb/prop-unders.mjs";

const day = (n: number) => `2026-09-${String(n).padStart(2, "0")}T20:00Z`;
// QB: 200 yards a game; WR: 30, 30, 0 (thrown to, no catch), 40 and one game he missed
const logs = {
  games: Object.fromEntries(
    [30, 30, null, 40, undefined].map((y, i) => [
      String(i),
      {
        d: day(1 + 7 * i),
        tm: ["OU", `T${i}`],
        p: [
          ["John Mateer", "OU", 30, 20, 200, 1, 0, 0],
          ...(y ? [["Deion Burks Jr.", "OU", 0, 0, 0, 0, 3, y]] : []),
        ],
        t: y === null ? ["dburks"] : [],
      },
    ]),
  ),
};
const kick = "2026-10-10T20:00Z";
const game = (props: unknown[]) => ({ id: "9", date: kick, name: "OU @ TEX", props });

describe("college football prop unders", () => {
  it("averages earlier games, counts a targeted game without a catch as 0 and skips missed games", () => {
    const avg = u.averages(logs);
    expect(avg("Deion Burks", "OU", "Rec yds", kick)).toEqual([25, 4]);
    expect(avg("John Mateer", "OU", "Pass yds", kick)).toEqual([200, 5]);
    expect(avg("John Mateer", "OU", "Pass yds", day(15))).toEqual([200, 2]); // not the game itself
    expect(avg("John Mateer", "TEX", "Pass yds", kick)).toEqual([0, 0]);
  });

  it("bets the under only at a 20%+ gap, 4+ games and −160 or better", () => {
    expect(u.isUnder(200, 5, 250.5, -114)).toBe(true);
    expect(u.isUnder(200, 5, 249.5, -114)).toBe(false);
    expect(u.isUnder(200, 3, 250.5, -114)).toBe(false);
    expect(u.isUnder(200, 5, 250.5, -165)).toBe(false);
    expect(u.isUnder(200, 5, 250.5, null)).toBe(false);
  });

  it("replays graded games, keeps a posted pick's first price, and grades it at that price", () => {
    const early = new Date("2026-10-09T12:00:00Z");
    const a = u.build({
      season: "2026",
      logs,
      graded: [],
      upcoming: [
        game([
          ["John Mateer", "OU", "Pass yds", 260.5, -110, -105, 260.5],
          ["John Mateer", "OU", "Rush yds", 90.5, -110, -110, 90.5],
        ]),
      ],
      prev: null,
      now: early,
    });
    expect(a.posted).toHaveLength(1);
    expect(a.posted[0]).toMatchObject({ live: true, first: { line: 260.5, under: -105 } });
    const b = u.build({
      season: "2026",
      logs,
      graded: [],
      upcoming: [game([["John Mateer", "OU", "Pass yds", 244.5, -110, -110, 260.5]])],
      prev: a,
      now: new Date("2026-10-10T12:00:00Z"),
    });
    expect(b.posted[0]).toMatchObject({ live: false, line: 244.5, first: { line: 260.5 } });
    // he threw for 250: under the posted line, over the close (which wasn't a pick)
    const c = u.build({
      season: "2026",
      logs,
      graded: [game([["John Mateer", "OU", "Pass yds", 244.5, -110, -110, 250]])],
      upcoming: [],
      prev: b,
      now: new Date("2026-10-11T12:00:00Z"),
    });
    expect(c.posted[0]).toMatchObject({ actual: 250, result: "win" });
    expect(c.live).toEqual([1, 0, 0, 0.95]);
    expect(c.record).toEqual([0, 0, 0, 0]);
    // the game is graded and he has no number: he never got on the field
    const gone = (at: string) =>
      u.build({
        season: "2026",
        logs,
        graded: [
          game([
            ["John Mateer", "OU", "Pass yds", 244.5, -110, -110, null],
            ["Someone Else", "OU", "Pass yds", 20.5, -110, -110, 31],
          ]),
        ],
        upcoming: [],
        prev: { ...b, posted: [{ ...b.posted[0], result: null, actual: null }] },
        now: new Date(at),
      }).posted[0].result;
    expect(gone("2026-10-12T12:00:00Z")).toBe("void");
  });
});

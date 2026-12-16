import { describe, expect, it } from "vitest";
import { statsByLabel } from "../../scripts/line-history/prop-grading.mjs";

const fn = statsByLabel("nfl").get("Longest comp") as (s: object, ctx: object) => number | null;
const box = {
  qb: { tm: "SF", s: { "passing.C/ATT": "22/31", "passing.YDS": "265" } },
  wr: { tm: "SF", s: { "receiving.REC": "6", "receiving.LONG": "41" } },
  te: { tm: "SF", s: { "receiving.REC": "4", "receiving.LONG": "28" } },
  oqb: { tm: "LAC", s: { "passing.C/ATT": "18/30", "passing.YDS": "190" } },
  owr: { tm: "LAC", s: { "receiving.LONG": "55" } },
};

describe("longest completion prop result", () => {
  it("uses the team's longest reception when the QB was the only passer", () => {
    // play-by-play yards don't add up (a penalty): it used to be left blank
    const ev = { per: { qb: {} }, lc: { qb: 38 }, bad: { qb: ["py"] } };
    expect(fn(box.qb.s, { a: "qb", g: { box, ev } })).toBe(41);
    expect(fn(box.qb.s, { a: "qb", g: { box } })).toBe(41);
  });

  it("falls back to the play-by-play when another player also completed a pass", () => {
    const b2 = { ...box, rb: { tm: "SF", s: { "passing.C/ATT": "1/1", "passing.YDS": "12" } } };
    expect(
      fn(box.qb.s, {
        a: "qb",
        g: { box: b2, ev: { per: { qb: {} }, lc: { qb: 41 }, bad: { qb: ["py"] } } },
      }),
    ).toBe(41);
    expect(
      fn(box.qb.s, {
        a: "qb",
        g: { box: b2, ev: { per: { qb: {} }, lc: { qb: 41 }, bad: { qb: ["py", "pc"] } } },
      }),
    ).toBeNull();
  });

  it("is 0 with no completions", () => {
    expect(fn({ "passing.C/ATT": "0/3", "passing.YDS": "0" }, { a: "x", g: { box: {} } })).toBe(0);
  });
});

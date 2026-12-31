import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module without types
import { due, foundIn, partPropsOf } from "../../scripts/line-history/sgo-part-props.mjs";

const odd = (periodID: string, sideID: string, extra = {}) => ({
  playerID: "P",
  periodID,
  statID: "pitching_strikeouts",
  betTypeID: "ou",
  sideID,
  byBookmaker: { draftkings: { odds: "-110", overUnder: "0.5" }, old: { available: false } },
  ...extra,
});

describe("part-of-game prop check", () => {
  it("keeps pregame player props for part of a game and counts the ones priced both ways", () => {
    const e = {
      players: { P: { firstName: "Paul", lastName: "Skenes" } },
      odds: {
        a: odd("1i", "over"),
        b: odd("1i", "under"),
        c: odd("game", "over"),
        d: odd("1ix5", "over"),
        e: odd("1i", "over", { playerID: undefined }),
        f: odd("1i", "over", { started: true }),
      },
    };
    const rows = partPropsOf(e);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual([
      "Paul Skenes",
      "1i",
      "pitching_strikeouts",
      "ou",
      "over",
      0.5,
      { draftkings: -110 },
    ]);
    expect(foundIn([{ rows }])).toEqual({
      "1i pitching_strikeouts ou": { games: 1, players: 1, both: 1, books: ["draftkings"] },
      "1ix5 pitching_strikeouts ou": { games: 1, players: 1, both: 0, books: ["draftkings"] },
    });
  });

  it("checks at most three times a season, six days apart", () => {
    expect(due([], "2027-04-02")).toBe(true);
    expect(due(["2027-04-02"], "2027-04-05")).toBe(false);
    expect(due(["2027-04-02"], "2027-04-08")).toBe(true);
    expect(due(["2027-04-02", "2027-04-08", "2027-04-14"], "2027-04-30")).toBe(false);
  });
});

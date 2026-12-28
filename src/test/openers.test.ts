import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { fresh, lined } from "../../scripts/picks/opener-watch.mjs";
import { mlbUnderTargets } from "@/lib/mlb/mlb-model";
import type { MlbGame } from "@/lib/mlb/mlb";
import { pickOf } from "../../scripts/picks/wnba-picks";
import type { WnbaModelRow } from "@/lib/wnba/wnba-model";
import { targetRows, targetsOf } from "@/lib/shared/target-numbers";

const event = (id: string, state: string, odds: object[] | undefined) => ({
  id,
  competitions: [{ status: { type: { state } }, odds }],
});

describe("opener watch", () => {
  it("sees games that have a line and haven't started", () => {
    const sb = {
      events: [
        event("1", "pre", [{ overUnder: 220 }]),
        event("2", "pre", undefined),
        event("3", "in", [{ overUnder: 220 }]),
        event("4", "pre", [{ spread: -3 }]),
      ],
    };
    expect(lined(sb)).toEqual(["1", "4"]);
  });
  it("reports only lines that weren't there before", () => {
    expect(fresh({ nba: ["1"] }, { nba: ["1", "2"], cbb: ["9"] })).toEqual(["nba"]);
    expect(fresh({ nba: ["1", "2"] }, { nba: ["1"] })).toEqual([]);
    expect(fresh({}, { nba: ["1"] })).toEqual([]);
  });
});

describe("numbers before the lines", () => {
  it("rounds away from a pick, never into one", () => {
    expect(targetsOf(228.3, 8)).toEqual({ over: 220, under: 236.5 });
    expect(targetsOf(228, 8)).toEqual({ over: 220, under: 236 });
  });
  it("lists games without a total first and leaves out games with no rule", () => {
    const row = (id: string, date: string, total: number | null) => ({
      game: {
        id,
        date,
        status: "scheduled",
        away: { team: { abbr: "A" } },
        home: { team: { abbr: "B" } },
        odds: { total },
      },
      pred: { total: 140 },
    });
    const now = Date.parse("2026-12-28T12:00Z");
    const rows = [
      row("1", "2026-12-28T20:00Z", 141),
      row("2", "2026-12-29T01:00Z", null),
      row("3", "2026-12-29T02:00Z", null),
      row("4", "2026-12-31T02:00Z", null),
    ];
    const list = targetRows(rows, (r) => (r.game.id === "3" ? null : 6), now);
    expect(list.map((t) => t.id)).toEqual(["2", "1"]);
    expect(list[0]).toMatchObject({ over: 134, under: 146, now: null });
  });
});

describe("the summer sports", () => {
  it("gives MLB games without a line the lowest total that would be an under", () => {
    const team = (abbr: string) => ({ team: { id: abbr, abbr }, score: null });
    const game = (id: string, total: number | null) =>
      ({
        id,
        date: "2027-04-10T18:20:00Z",
        status: "scheduled",
        away: team("STL"),
        home: team("CHC"),
        odds: { total },
      }) as unknown as MlbGame;
    const now = Date.parse("2027-04-09T20:00:00Z");
    const list = mlbUnderTargets([game("1", null), game("2", 8)], {}, now);
    expect(list.map((t) => t.id)).toEqual(["1"]);
    expect(list[0].over).toBeNull();
    expect(list[0].under).toBeGreaterThan(list[0].model);
  });
  it("logs a WNBA star at the number there now, with the opener beside it", () => {
    const r = {
      game: {
        id: "7",
        date: "2027-06-01T23:00Z",
        away: { team: { abbr: "NY" } },
        home: { team: { abbr: "LV" } },
        open: { total: 160 },
        odds: { total: 162.5 },
      },
      pred: { total: 165.2 },
      best: { pick: "over", line: 160, edge: 5.2 },
    } as unknown as WnbaModelRow;
    expect(pickOf(r, "x")).toMatchObject({
      pick: "Over 162.5",
      line: 162.5,
      open: 160,
      best: true,
    });
    expect(pickOf({ ...r, best: null } as WnbaModelRow, "x")).toBeNull();
  });
});

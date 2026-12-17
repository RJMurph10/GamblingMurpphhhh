import { afterEach, describe, expect, it, vi } from "vitest";
import type { Game } from "@/data/shared/games";

vi.mock("@/lib/shared/season-pulse", () => ({
  homeLine: (g: { _line?: number }) => g._line ?? null,
}));

import { cfbBestBets, runCfbModel } from "@/lib/cfb/cfb-model";
import { CFB_HEISMAN, cfbSeasonOf } from "@/data/cfb/cfb-heisman";

const g = (
  id: string,
  home: string,
  away: string,
  line: number,
  total: number,
  hs: number | null,
  as: number | null,
  extra: object = {},
) =>
  ({
    id,
    week: 13,
    status: hs === null ? "scheduled" : "final",
    homeTeamId: home,
    awayTeamId: away,
    kickoffIso: "2027-11-27T17:00:00Z",
    total,
    _line: line,
    quarters: { home: hs === null ? [] : [hs], away: as === null ? [] : [as] },
    ...extra,
  }) as unknown as Game;

// Ohio State (194) has the contender; Michigan (130); Penn State (213); Georgia (61), Georgia Tech (59)
const setList = (list: { teamId: string; player: string }[]) => (CFB_HEISMAN[2027] = list);
afterEach(() => delete CFB_HEISMAN[2027]);

describe("college ★: Heisman contender's last game", () => {
  it("bets the contender's team total over and spread, ahead of the rivalry rule", () => {
    setList([{ teamId: "cfb-194", player: "Star" }]);
    // the 2026 game: Ohio State -10, total 37.5, wins 45-0
    const picks = cfbBestBets([g("game", "cfb-194", "cfb-130", -10, 37.5, 45, 0)]);
    const tt = picks.find((p) => p.rule === "heisman" && p.market === "team-total")!;
    const sp = picks.find((p) => p.rule === "heisman" && p.market === "spread")!;
    expect(tt).toMatchObject({ side: "home", line: 23.75, result: "win", heisman: "Star" });
    expect(sp).toMatchObject({ side: "home", line: -10, result: "win" });
    expect(picks.some((p) => p.rule === "rivalry")).toBe(false);
  });
  it("only in the team's last regular-season game, and not in a title game", () => {
    setList([{ teamId: "cfb-194", player: "Star" }]);
    const early = g("early", "cfb-194", "cfb-213", -7, 50, 30, 20, {
      kickoffIso: "2027-11-20T17:00:00Z",
    });
    const last = g("last", "cfb-194", "cfb-130", -10, 40, null, null);
    const title = g("title", "cfb-194", "cfb-213", -3, 50, null, null, {
      kickoffIso: "2027-12-04T20:00:00Z",
      neutralSite: true,
      note: "Big Ten Championship",
    });
    const picks = cfbBestBets([early, last, title]).filter((p) => p.rule === "heisman");
    expect(new Set(picks.map((p) => p.game.id))).toEqual(new Set(["last"]));
    expect(picks.every((p) => p.result === "pending")).toBe(true);
  });
  it("bets a road contender too, and grades a miss", () => {
    setList([{ teamId: "cfb-194", player: "Star" }]);
    // Ohio State at Michigan +3.5 road favorite... wins by 3: team total (45+3.5)/2 = 24.25, scores 24
    const picks = cfbBestBets([g("road", "cfb-130", "cfb-194", 3.5, 45, 21, 24)]).filter(
      (p) => p.rule === "heisman",
    );
    expect(picks.find((p) => p.market === "spread")).toMatchObject({
      side: "away",
      line: -3.5,
      result: "loss",
    });
    expect(picks.find((p) => p.market === "team-total")).toMatchObject({
      line: 24.25,
      result: "loss",
    });
  });
  it("skips the game when both teams have a contender", () => {
    setList([
      { teamId: "cfb-61", player: "A" },
      { teamId: "cfb-59", player: "B" },
    ]);
    expect(
      cfbBestBets([g("cwh", "cfb-59", "cfb-61", 16.5, 50, 9, 16)]).some(
        (p) => p.rule === "heisman",
      ),
    ).toBe(false);
  });
  it("counts 2026: Ohio State's last game is a Heisman pick, not a rivalry one", () => {
    const picks = cfbBestBets([
      g("2026", "cfb-194", "cfb-130", -10, 37.5, 45, 0, { kickoffIso: "2026-11-28T17:00:00Z" }),
    ]);
    expect(CFB_HEISMAN[2026].some((c) => c.teamId === "cfb-194")).toBe(true);
    expect(picks.filter((p) => p.rule === "heisman").map((p) => [p.market, p.result])).toEqual([
      ["team-total", "win"],
      ["spread", "win"],
    ]);
    expect(picks.some((p) => p.rule === "rivalry")).toBe(false);
  });
  it("puts both picks on the model board", () => {
    setList([{ teamId: "cfb-194", player: "Star" }]);
    const rows = runCfbModel([g("game", "cfb-194", "cfb-130", -10, 37.5, 45, 0)]);
    const markets = rows[0].picks.map((p) => p.market).sort();
    expect(markets).toEqual(["spread", "team-total"]);
    expect(rows[0].ruleNotes?.length).toBe(1);
  });
  it("knows the season of a game", () => {
    expect(cfbSeasonOf("2027-01-10T00:00:00Z")).toBe(2026);
    expect(cfbSeasonOf("2026-08-30T00:00:00Z")).toBe(2026);
  });
});

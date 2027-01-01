import { describe, expect, it } from "vitest";
import type { GameRef } from "@/lib/shared/model-tabs";
import { atStartNow } from "@/lib/shared/snapshots.server";
import { retime, type PropPick } from "@/lib/shared/prop-picks";
// @ts-expect-error plain JS module without types
import { addPicks } from "../../scripts/line-history/prop-leads.mjs";
// @ts-expect-error plain JS module without types
import { currentFiles } from "../../scripts/line-history/build-upcoming.mjs";
// @ts-expect-error plain JS module without types
import { carryOver } from "../../scripts/line-history/snapshot.mjs";
// @ts-expect-error plain JS module without types
import { onePerGame, rescheduled } from "../../scripts/picks/grade-picks.mjs";

// the Rose Bowl: Friday 7 PM Central, moved to Saturday 3 PM for a storm (January 1, 2027)
const WAS = "2027-01-02T01:00Z";
const IS = "2027-01-02T21:00Z";
const rose: GameRef = { id: "401874321", when: IS, away: "TEX", home: "WAKE", status: "scheduled" };
const pick = (over: Partial<PropPick>) =>
  ({
    key: "k",
    when: WAS,
    game: "TEX VS WAKE",
    player: "Ryan Wingo",
    market: "Rec yds",
    side: "under",
    line: 69.5,
    result: null,
    units: 0,
    ...over,
  }) as PropPick;

describe("rescheduled games", () => {
  it("moves open prop bets to the game's new time", () => {
    expect(retime([pick({ gameId: "401874321" })], [rose])[0].when).toBe(IS);
    expect(retime([pick({})], [rose], true)[0].when).toBe(IS);
    // without an id, only football goes by the teams: others play each other on back-to-back days
    expect(retime([pick({})], [rose])[0].when).toBe(WAS);
  });
  it("leaves graded bets, and lists with nothing to move, alone", () => {
    const done = [pick({ gameId: "401874321", result: "win" })];
    expect(retime(done, [rose])).toBe(done);
    const same = [pick({ gameId: "401874321", when: IS })];
    expect(retime(same, [rose])).toBe(same);
  });
  it("puts saved props and posted picks at the schedule's time", () => {
    const games = [
      { id: "cfb-401874321", kickoffIso: IS, date: "Sat, Jan 2" },
      { id: "espn-5", date: "Sun, Jan 3" },
    ];
    const rows = [
      { id: "401874321", date: WAS },
      { id: "401874321", date: WAS, result: "win" },
      { id: "5", date: WAS },
      { id: "7", date: WAS },
    ];
    expect(atStartNow(rows, games as never).map((r) => r.date)).toEqual([IS, WAS, WAS, WAS]);
  });
  it("moves a posted lead with its game, keeping its line", () => {
    const leadsOf = () => [["qb-carries", "under", -110, ""]];
    const game = (date: string, line: number) => [
      { id: "9", date, name: "TEX @ WAKE", props: [["QB", "TEX", "Carries", line, -110, -110]] },
    ];
    const first = addPicks({
      prev: [],
      league: "nfl",
      upcoming: game(WAS, 4.5),
      leadsOf,
      now: new Date("2027-01-01T12:00Z"),
    });
    const then = addPicks({
      prev: first,
      league: "nfl",
      upcoming: game(IS, 5.5),
      leadsOf,
      now: new Date("2027-01-02T12:00Z"),
    });
    expect(then).toHaveLength(1);
    expect(then[0]).toMatchObject({ date: IS, line: 4.5 });
  });
  it("keeps one copy of a game pick, in the new day, at the line first posted", () => {
    const p = { id: "401874321-total-star", game: "TEX @ WAKE" };
    const docs = new Map<string, { picks: Record<string, unknown>[] }>([
      [
        "2027-01-01.json",
        { picks: [{ ...p, tip: WAS, line: 49.5, firstSeen: "a", lastSeen: "b" }] },
      ],
      [
        "2027-01-02.json",
        { picks: [{ ...p, tip: IS, line: 48.5, firstSeen: "c", lastSeen: "d" }] },
      ],
    ]);
    onePerGame(docs);
    expect(docs.get("2027-01-01.json")!.picks).toEqual([]);
    expect(docs.get("2027-01-02.json")!.picks).toEqual([
      { ...p, tip: IS, line: 49.5, firstSeen: "a", lastSeen: "d", movedFrom: WAS },
    ]);
  });
  it("waits for a new date, and voids only what sportsbooks would", () => {
    const at = (h: number) => Date.parse(WAS) + h * 3_600_000;
    const ppd = "STATUS_POSTPONED";
    expect(rescheduled("cfb", WAS, "STATUS_SCHEDULED", IS, at(3))).toBe(IS);
    expect(rescheduled("cfb", WAS, ppd, WAS, at(3))).toBeNull();
    expect(rescheduled("cfb", WAS, ppd, WAS, at(80))).toBe("void");
    expect(rescheduled("nba", WAS, ppd, "2027-03-02T01:00Z", at(3))).toBe("void");
    expect(rescheduled("mlb", WAS, ppd, IS, at(3))).toBe("void");
    expect(rescheduled("cfb", WAS, "STATUS_CANCELED", WAS, at(3))).toBe("void");
    // still being played
    expect(rescheduled("cfb", WAS, "STATUS_IN_PROGRESS", WAS, at(3))).toBeNull();
  });
  it("goes by the file saved last when a moved game has one for each day", () => {
    const rec = (date: string, at: string, id = "1") => ({
      rec: { id, date, lines: { open: { at } }, props: {} },
    });
    const old = rec(WAS, "2026-12-26T03:20Z");
    const now = rec(IS, "2027-01-01T20:31Z");
    const other = rec(WAS, "2026-12-26T03:20Z", "2");
    const out = currentFiles([old, now, other]);
    expect(out).toHaveLength(2);
    expect(out[0].rec).toMatchObject({ date: IS, movedFrom: WAS });
    expect(out[1]).toBe(other);
  });
  it("brings a moved game's opening line to its new file", () => {
    const open = (at: string, line: number) => ({ open: { at, line } });
    const old = { id: "1", date: WAS, lines: open("2026-12-26T03:20Z", -3), props: {} };
    // first time in its new day, and when that file had already been started
    expect(carryOver({}, old)).toMatchObject({ date: WAS, lines: { open: { line: -3 } } });
    const started = { id: "1", date: IS, lines: open("2027-01-01T20:31Z", -3.5), props: {} };
    expect(carryOver(started, old)).toMatchObject({
      date: IS,
      movedFrom: WAS,
      lines: { open: { line: -3 } },
    });
  });
});

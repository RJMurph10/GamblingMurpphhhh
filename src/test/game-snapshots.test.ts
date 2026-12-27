import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SNAPSHOT_BASE,
  busyGames,
  clearSnapshotMemory,
  etDays,
  gameFirst,
  scheduleBusy,
  scheduleFirst,
} from "@/lib/shared/snapshots.server";
import { jsonSafe } from "../../scripts/snapshots/json-safe";

const NOW = Date.parse("2026-12-05T18:00:00Z");
const minutes = (m: number) => new Date(NOW + m * 60_000).toISOString();

/** Serve saved copies by path; anything else is a 404. */
function serve(files: Record<string, unknown>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      const path = url.replace(`${SNAPSHOT_BASE}/`, "");
      return path in files
        ? new Response(JSON.stringify(files[path]), { status: 200 })
        : new Response("not found", { status: 404 });
    }),
  );
  return calls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  clearSnapshotMemory();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("scheduleBusy: when a schedule needs ESPN's live scores", () => {
  it("is busy with a live game, one starting within 20 minutes, or one that should have started", () => {
    expect(scheduleBusy([{ status: "live", date: minutes(-30) }], NOW)).toBe(true);
    expect(scheduleBusy([{ status: "scheduled", date: minutes(15) }], NOW)).toBe(true);
    expect(scheduleBusy([{ status: "scheduled", kickoffIso: minutes(-90) }], NOW)).toBe(true);
  });
  it("is quiet with finals, games later on, and old unplayed (postponed) games", () => {
    expect(
      scheduleBusy(
        [
          { status: "final", date: minutes(-60) },
          { status: "scheduled", date: minutes(120) },
          { status: "scheduled", date: minutes(-60 * 24 * 3) },
        ],
        NOW,
      ),
    ).toBe(false);
  });
});

describe("scheduleFirst", () => {
  const quiet = [
    { id: "1", status: "final", date: minutes(-300) },
    { id: "2", status: "scheduled", date: minutes(180) },
  ];

  it("uses a quiet, recent saved copy without calling ESPN", async () => {
    serve({ "nba/schedule.json": { savedAt: minutes(-15), data: quiet } });
    const espn = vi.fn(async () => "espn");
    const live = vi.fn(async () => []);
    expect(await scheduleFirst("nba", espn, { live })).toEqual(quiet);
    expect(espn).not.toHaveBeenCalled();
    expect(live).not.toHaveBeenCalled();
  });

  it("adds lines posted since the copy was saved, asking ESPN once every 10 minutes", async () => {
    const copy = [
      { id: "1", status: "final", date: minutes(-300) },
      { id: "2", status: "scheduled", date: minutes(180), home: { team: { confId: "acc" } } },
      { id: "3", status: "scheduled", date: minutes(60 * 50), spread: "KC -3", total: 44 },
      { id: "4", status: "scheduled", date: minutes(60 * 24 * 5) },
    ];
    serve({ "cbb/schedule.json": { savedAt: minutes(-100), data: copy } });
    const live = vi.fn(async (games: { id?: string }[]) => {
      expect(games.map((g) => g.id)).toEqual(["2", "3"]);
      return [
        {
          id: "2",
          status: "scheduled",
          date: minutes(200),
          home: { team: { confId: "2" } },
          odds: { spread: -16.5, total: 154.5 },
          open: { total: 153 },
        },
        // ESPN shows no line right now: the copy's stays
        { id: "3", status: "scheduled", date: minutes(60 * 50), spread: "—", total: 0 },
      ];
    });
    const want = [
      copy[0],
      {
        ...copy[1],
        date: minutes(200),
        odds: { spread: -16.5, total: 154.5 },
        open: { total: 153 },
      },
      copy[2],
      copy[3],
    ];
    expect(await scheduleFirst("cbb", async () => null as unknown, { live })).toEqual(want);
    expect(await scheduleFirst("cbb", async () => null as unknown, { live })).toEqual(want);
    expect(live).toHaveBeenCalledTimes(1);
  });

  it("keeps the copy when ESPN can't give the upcoming games", async () => {
    serve({ "nba/schedule.json": { savedAt: minutes(-100), data: quiet } });
    const live = vi.fn(async () => {
      throw new Error("ESPN 503");
    });
    expect(await scheduleFirst("nba", async () => "espn", { live })).toEqual(quiet);
  });

  it("refreshes only the live games from ESPN and lays them over the copy", async () => {
    const copy = [
      { id: "1", status: "final", date: minutes(-300), score: "100-90" },
      { id: "2", status: "live", date: minutes(-60), score: "50-48", odds: { spread: -3 } },
      { id: "3", status: "scheduled", date: minutes(180) },
    ];
    serve({ "nba/schedule.json": { savedAt: minutes(-10), data: copy } });
    const espn = vi.fn(async () => "whole schedule");
    const live = vi.fn(async (busy: { id?: string }[]) => {
      expect(busy.map((g) => g.id)).toEqual(["2"]);
      // the fresh copy: final now, no odds on the scoreboard
      return [{ id: "2", status: "final", date: minutes(-60), score: "101-99", odds: undefined }];
    });
    expect(await scheduleFirst("nba", espn, { live })).toEqual([
      copy[0],
      { id: "2", status: "final", date: minutes(-60), score: "101-99", odds: { spread: -3 } },
      copy[2],
    ]);
    expect(espn).not.toHaveBeenCalled();
  });

  it("catches up a game the copy still shows as upcoming after its start", async () => {
    const copy = { games: [{ id: "9", status: "scheduled", date: minutes(-150) }], teams: [] };
    serve({ "cbb/schedule.json": { savedAt: minutes(-5), data: copy } });
    const got = await scheduleFirst("cbb", async () => null, {
      live: async () => [{ id: "9", status: "final" }],
    });
    expect(got).toEqual({ games: [{ id: "9", status: "final", date: minutes(-150) }], teams: [] });
  });

  it("shows the copy as it is when ESPN fails", async () => {
    const copy = [{ id: "1", status: "live", date: minutes(-30) }];
    serve({ "nba/schedule.json": { savedAt: minutes(-10), data: copy } });
    const got = await scheduleFirst("nba", async () => "espn", {
      live: async () => {
        throw new Error("ESPN 503");
      },
    });
    expect(got).toEqual(copy);
  });

  it("loads the whole schedule when the copy is over 6 hours old, or has live games and no live loader", async () => {
    serve({
      "nhl/schedule.json": { savedAt: minutes(-7 * 60), data: quiet },
      "nll/season-2027.json": {
        savedAt: minutes(-10),
        data: { games: [{ id: "1", status: "live", date: minutes(-30) }] },
      },
    });
    expect(await scheduleFirst("nhl", async () => "espn")).toBe("espn");
    expect(await scheduleFirst("nll", async () => "espn", { name: "season-2027" })).toBe("espn");
  });

  it("goes to ESPN when nothing is saved (and remembers the miss)", async () => {
    const calls = serve({});
    expect(await scheduleFirst("cbb", async () => "espn")).toBe("espn");
    expect(await scheduleFirst("cbb", async () => "espn")).toBe("espn");
    expect(calls).toHaveLength(1);
  });

  it("reads a named copy (a college football week, an NLL season)", async () => {
    serve({ "cfb/week-14.json": { savedAt: minutes(-5), data: { week: 14, games: quiet } } });
    expect(await scheduleFirst("cfb", async () => null, { name: "week-14" })).toEqual({
      week: 14,
      games: quiet,
    });
  });
});

describe("busy games and their days", () => {
  it("picks live games and unfinished ones from the last 8 hours or the next 20 minutes", () => {
    const games = [
      { id: "a", status: "live", date: minutes(-30) },
      { id: "b", status: "scheduled", date: minutes(10) },
      { id: "c", status: "scheduled", date: minutes(-7 * 60) },
      { id: "d", status: "scheduled", date: minutes(-9 * 60) },
      { id: "e", status: "final", date: minutes(-60) },
      { id: "f", status: "postponed", date: minutes(-60) },
      { id: "g", status: "scheduled", date: minutes(60) },
    ];
    expect(busyGames(games, NOW).map((g) => g.id)).toEqual(["a", "b", "c"]);
  });
  it("gives Eastern-time days (a 9 PM ET tip is still that day)", () => {
    expect(
      etDays([
        { kickoffIso: "2026-12-06T02:00:00Z" },
        { date: "2026-12-05T18:00:00Z" },
        { date: "2026-12-06T17:00:00Z" },
      ]).map((d) => d.toISOString().slice(0, 10)),
    ).toEqual(["2026-12-05", "2026-12-06"]);
  });
});

describe("gameFirst", () => {
  it("returns a finished game's saved copy without ESPN", async () => {
    const calls = serve({ "nba/games/401.json": { savedAt: minutes(-60), data: { id: "401" } } });
    const espn = vi.fn(async () => ({ id: "espn" }));
    expect(await gameFirst("nba", "401", espn)).toEqual({ id: "401" });
    expect(await gameFirst("nba", "401", espn)).toEqual({ id: "401" });
    expect(espn).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it("asks ESPN for a game with no copy (live or upcoming)", async () => {
    serve({});
    expect(await gameFirst("nhl", "402", async () => ({ id: "espn" }))).toEqual({ id: "espn" });
  });

  it("only reads safe paths", async () => {
    const calls = serve({});
    await gameFirst("nfl", "../../main/secrets", async () => null);
    expect(calls[0]).toBe(`${SNAPSHOT_BASE}/nfl/games/mainsecrets.json`);
  });
});

describe("jsonSafe: only values that come back the same are saved", () => {
  it("accepts plain data", () => {
    expect(jsonSafe({ a: [1, "x", null, { b: true }], c: undefined })).toBe(null);
  });
  it("rejects a Map, a Date, NaN and holes", () => {
    expect(jsonSafe({ m: new Map() })).toMatch(/Map/);
    expect(jsonSafe({ d: new Date() })).toMatch(/Date/);
    expect(jsonSafe({ n: NaN })).toMatch(/NaN/);
    expect(jsonSafe([1, undefined])).toMatch(/undefined/);
  });
});

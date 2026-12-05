import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SNAPSHOT_BASE,
  clearSnapshotMemory,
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

  it("uses a recent, quiet saved copy without calling ESPN", async () => {
    serve({ "nba/schedule.json": { savedAt: minutes(-10), data: quiet } });
    const espn = vi.fn(async () => "espn");
    expect(await scheduleFirst("nba", espn)).toEqual(quiet);
    expect(espn).not.toHaveBeenCalled();
  });

  it("asks ESPN when a game is live, or the copy is old", async () => {
    serve({
      "nba/schedule.json": {
        savedAt: minutes(-10),
        data: [{ id: "1", status: "live", date: minutes(-30) }],
      },
      "nhl/schedule.json": { savedAt: minutes(-120), data: quiet },
    });
    expect(await scheduleFirst("nba", async () => "espn")).toBe("espn");
    expect(await scheduleFirst("nhl", async () => "espn")).toBe("espn");
  });

  it("shows the saved copy when ESPN fails", async () => {
    serve({
      "nba/schedule.json": {
        savedAt: minutes(-10),
        data: [{ id: "1", status: "live", date: minutes(-30) }],
      },
    });
    const got = await scheduleFirst("nba", async () => {
      throw new Error("ESPN 503");
    });
    expect(got).toEqual([{ id: "1", status: "live", date: minutes(-30) }]);
  });

  it("goes to ESPN when nothing is saved (and remembers the miss)", async () => {
    const calls = serve({});
    expect(await scheduleFirst("cbb", async () => "espn")).toBe("espn");
    expect(await scheduleFirst("cbb", async () => "espn")).toBe("espn");
    expect(calls).toHaveLength(1);
  });

  it("reads a named copy (a college football week, an NLL season)", async () => {
    serve({ "cfb/week-14.json": { savedAt: minutes(-5), data: { week: 14, games: quiet } } });
    expect(await scheduleFirst("cfb", async () => null, "week-14")).toEqual({
      week: 14,
      games: quiet,
    });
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

import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findPastCfbGame, loadPastCfbTeamSeason } from "@/data/cfb/past-seasons";
import { findPastNflGame } from "@/data/nfl/past-seasons";
import { gameRoute } from "@/lib/shared/league-links";
import { espnIdOfPastGame } from "@/lib/mlb/mlb.server";

afterEach(() => vi.unstubAllGlobals());

describe("past game pages", () => {
  it("a past college game opens the college page", async () => {
    const games = await loadPastCfbTeamSeason(2021, "cfb-61");
    const sec = games.find((g) => g.id === "cfb-401282154"); // Georgia and Alabama, December 4, 2021
    expect(sec).toBeDefined();
    expect(games.every((g) => gameRoute(g.id) === "/cfb/games/$gameId")).toBe(true);
  });

  it("has the saved result when ESPN has nothing", async () => {
    const sec = await findPastCfbGame("cfb-401282154");
    expect([sec?.quarters.away[0], sec?.quarters.home[0]].sort()).toEqual([24, 41]);
    expect((await findPastNflGame("espn-401437654"))?.status).toBe("final");
    expect(await findPastCfbGame("cfb-1")).toBeUndefined();
  });

  it("lists each college football game once", () => {
    for (const f of readdirSync("src/data/cfb/seasons")) {
      const games = JSON.parse(readFileSync(`src/data/cfb/seasons/${f}`, "utf8")).map(
        (r: unknown[]) => [r[2], r[3], r[4]].join(),
      );
      expect(new Set(games).size).toBe(games.length);
    }
  });

  it("has no quarter-point lines in college football", () => {
    for (const f of readdirSync("src/data/cfb/seasons"))
      for (const r of JSON.parse(readFileSync(`src/data/cfb/seasons/${f}`, "utf8")))
        for (const line of [r[8], r[9]])
          expect(line === null || Number.isInteger(line * 2)).toBe(true);
  });

  it("finds ESPN's id for a past baseball game, doubleheaders included", async () => {
    const event = (id: string, date: string, home: string, away: string) => ({
      id,
      date,
      season: { type: 2 },
      competitions: [
        {
          status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
          competitors: [
            { homeAway: "home", score: "3", team: { id: "1", abbreviation: home } },
            { homeAway: "away", score: "2", team: { id: "2", abbreviation: away } },
          ],
        },
      ],
    });
    const fetch = vi.fn(async (_: RequestInfo | URL) =>
      Response.json({
        events: [
          event("12", "2015-04-05T23:00Z", "CHC", "STL"),
          event("11", "2015-04-05T17:00Z", "CHC", "STL"),
          event("13", "2015-04-05T18:00Z", "OAK", "TEX"),
        ],
      }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await espnIdOfPastGame("sbr-CHN201504051")).toBe("11");
    expect(await espnIdOfPastGame("sbr-CHN201504052")).toBe("12");
    expect(await espnIdOfPastGame("sbr-OAK201504050")).toBe("13");
    expect(await espnIdOfPastGame("sbr-BOS201504050")).toBeUndefined();
    expect(String(fetch.mock.calls[0]![0])).toContain("dates=20150405");
  });

  it("knows every archive team code", () => {
    const src = readFileSync("src/lib/mlb/mlb.server.ts", "utf8");
    const map = Object.fromEntries(
      [...src.matchAll(/^ {2}([A-Z]{3}): "([A-Z]{2,3})",$/gm)].map((m) => [m[1], m[2]]),
    );
    const wrong = new Set<string>();
    for (const f of readdirSync("src/data/mlb/seasons"))
      for (const r of JSON.parse(readFileSync(`src/data/mlb/seasons/${f}`, "utf8"))) {
        const code = r[0].slice(4, 7);
        if ((map[code] ?? code) !== r[3]) wrong.add(`${code} ${r[3]}`);
      }
    expect([...wrong]).toEqual([]);
  });
});

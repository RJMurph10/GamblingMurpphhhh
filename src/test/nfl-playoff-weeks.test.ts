import { afterEach, describe, expect, it, vi } from "vitest";
import { weekName, weekShort, type Game } from "@/data/shared/games";
import { teams } from "@/data/shared/teams";
import { nflFutures, simulateSeason } from "@/lib/nfl/futures-sim";
import { fetchNflWeeks, nflWeeks } from "@/lib/nfl/nfl-schedule.server";
import { buildWatchList, playoffHitsForGame } from "@/lib/nfl/watch-angles";

const id = (abbr: string) => teams.find((t) => t.abbr === abbr)!.id;
const game = (over: Partial<Game>) =>
  ({
    id: "espn-1",
    week: 19,
    playoffRound: "WC",
    date: "Sat, Jan 16",
    kickoffIso: "2027-01-16T21:30Z",
    status: "scheduled",
    homeTeamId: id("DEN"),
    awayTeamId: id("BUF"),
    spread: "DEN -2.5",
    total: 44.5,
    quarters: { home: [], away: [] },
    odds: {},
    ...over,
  }) as Game;

describe("NFL playoff weeks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it("adds the four rounds once January comes", () => {
    expect(nflWeeks(Date.UTC(2026, 11, 20))).toHaveLength(18);
    expect(nflWeeks(Date.UTC(2027, 0, 5)).slice(-4)).toEqual([19, 20, 21, 22]);
  });
  it("names them by round", () => {
    expect([18, 19, 20, 22].map(weekName)).toEqual([
      "Week 18",
      "Wild Card",
      "Divisional",
      "Super Bowl",
    ]);
    expect([18, 21].map(weekShort)).toEqual(["Wk 18", "CON"]);
  });
  it("asks ESPN's postseason scoreboard, and never for the Pro Bowl", async () => {
    vi.useFakeTimers({ now: Date.UTC(2027, 1, 1), toFake: ["Date"] });
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: unknown) => {
      asked.push(String(url));
      return new Response(JSON.stringify({ events: [] }));
    });
    await fetchNflWeeks([18, 19, 22]);
    const weeks = asked.filter((u) => u.includes("scoreboard"));
    expect(weeks.some((u) => /seasontype=2&week=18/.test(u))).toBe(true);
    expect(weeks.some((u) => /seasontype=3&week=1&/.test(u))).toBe(true);
    expect(weeks.some((u) => /seasontype=3&week=5&/.test(u))).toBe(true);
    expect(weeks.some((u) => /seasontype=3&week=4&/.test(u))).toBe(false);
  });
});

describe("playoff watch angles", () => {
  it("takes the under in the first round and the short underdog in any round", () => {
    expect(playoffHitsForGame(game({}), 2026).map((h) => [h.angle, h.label])).toEqual([
      ["wild-card-under", "Under 44.5"],
      ["playoff-short-dog", "BUF +2.5"],
    ]);
    const div = game({ playoffRound: "DIV", week: 20, spread: "BUF -3" });
    expect(playoffHitsForGame(div, 2026)).toEqual([]);
    expect(playoffHitsForGame(game({ playoffRound: undefined, week: 12 }), 2026)).toEqual([]);
  });
  it("leaves out a wild card rematch's under, and says how the spread matters", () => {
    const first = game({ id: "espn-9", week: 3, playoffRound: undefined, status: "final" });
    const under = (list: Game[]) =>
      buildWatchList([], 2026, list, {}).hits.filter((h) => h.angle === "wild-card-under");
    expect(under([first, game({})])).toEqual([]);
    expect(under([game({})])[0].note).toBe("First meeting · 28-6 with a spread under 7");
    expect(under([game({ spread: "DEN -9.5" })])[0].note).toContain("8-5");
  });
  it("grades them, and uses no home or travel angle in the Super Bowl", () => {
    const done = game({ status: "final", quarters: { home: [20], away: [19] } });
    expect(playoffHitsForGame(done, 2026).map((h) => h.result)).toEqual(["win", "win"]);
    const sb = game({ playoffRound: "SB", week: 22, spread: "DEN -9.5" });
    expect(buildWatchList([], 2026, [sb], {}).hits).toEqual([]);
  });
});

describe("futures in the playoffs", () => {
  const nfl = teams.filter((t) => t.conference === "AFC" || t.conference === "NFC");
  it("keeps a beaten team out, whoever the bracket would have given it", () => {
    const sides = nfl.map((t) => ({
      id: t.id,
      conf: t.conference,
      div: `${t.conference} ${t.division}`,
    }));
    const run = (playoffs: Parameters<typeof simulateSeason>[2]["playoffs"]) =>
      new Map(
        simulateSeason(sides, [], { power: {}, homeField: 1.5, sims: 2000, playoffs }).map((t) => [
          t.id,
          t,
        ]),
      );
    expect(run([]).get(id("DEN"))!.superBowl).toBeGreaterThan(0);
    const after = run([{ home: id("DEN"), away: id("BUF"), homeScore: 10, awayScore: 20 }]);
    expect(after.get(id("DEN"))!.superBowl).toBe(0);
    expect(after.get(id("BUF"))!.superBowl).toBeGreaterThan(0);
  });
  it("leaves playoff games out of the standings", () => {
    const reg = game({
      id: "espn-2",
      week: 1,
      playoffRound: undefined,
      status: "final",
      quarters: { home: [20], away: [10] },
    });
    const wc = game({ status: "final", quarters: { home: [20], away: [10] } });
    const den = nflFutures([reg, wc], 50).find((t) => t.id === id("DEN"))!;
    expect([den.wins, den.losses]).toEqual([1, 0]);
  });
});

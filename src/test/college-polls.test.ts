import { afterEach, describe, expect, it, vi } from "vitest";
import { pollAt, withPollRanks, espnSeasonOf, type ApPoll } from "@/lib/shared/college-polls";
import { fetchApPolls, historyGame } from "@/lib/shared/college-hoops-history.server";

const polls: ApPoll[] = [
  { start: "2025-10-20T07:00Z", ranks: { "99": 7 } },
  { start: "2025-11-03T08:00Z", ranks: { "99": 9, "150": 22 } },
  { start: "2025-12-15T08:00Z", ranks: { "99": 5 } },
];
const side = (id: string, rank?: number) => ({ team: { id }, rank });

describe("college polls", () => {
  it("uses the poll of the week a game was played", () => {
    expect(pollAt(polls, "2025-11-10T23:00Z")?.ranks["99"]).toBe(9);
    expect(pollAt(polls, "2025-12-18T23:00Z")?.ranks["99"]).toBe(5);
    expect(pollAt(polls, "2025-10-01T00:00Z")).toBeUndefined();
  });

  it("ranks finished games by that week's poll and upcoming games by the live poll", () => {
    const games = [
      { id: "a", date: "2025-11-14T23:00Z", status: "final", away: side("99"), home: side("150") },
      {
        id: "b",
        date: "2025-12-22T23:00Z",
        status: "scheduled",
        away: side("1", 3),
        home: side("99", 5),
      },
    ];
    const out = withPollRanks(games, polls, { "99": 4 });
    expect(out[0].away.rank).toBe(9);
    expect(out[0].home.rank).toBe(22);
    expect(out[1].home.rank).toBe(4);
    // out of the live poll: no number
    expect(out[1].away.rank).toBeUndefined();
  });

  it("maps a season label to ESPN's year", () => {
    expect(espnSeasonOf("2026-27")).toBe(2027);
  });
});

describe("ESPN weekly AP polls", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads each week's AP poll and skips the coaches poll", async () => {
    const C = "https://core.test/leagues/mcbb";
    const docs: Record<string, unknown> = {
      [`${C}/seasons/2026/types/1/weeks?limit=40`]: { items: [] },
      [`${C}/seasons/2026/types/3/weeks?limit=40`]: { items: [] },
      [`${C}/seasons/2026/types/2/weeks?limit=40`]: {
        items: [{ $ref: `http://core.test/w1` }, { $ref: `http://core.test/w2` }],
      },
      "https://core.test/w1": {
        startDate: "2025-11-03T08:00Z",
        rankings: { $ref: "http://core.test/w1/r" },
      },
      "https://core.test/w2": {
        startDate: "2025-11-10T08:00Z",
        rankings: { $ref: "http://core.test/w2/r" },
      },
      "https://core.test/w1/r": {
        items: [{ $ref: "http://core.test/w1/r/2" }, { $ref: "http://core.test/w1/r/1" }],
      },
      "https://core.test/w2/r": { items: [{ $ref: "http://core.test/w2/r/1" }] },
      "https://core.test/w1/r/2": {
        name: "Coaches Poll",
        type: "usa",
        ranks: [{ current: 1, team: { $ref: "x/teams/5?lang=en" } }],
      },
      "https://core.test/w1/r/1": {
        name: "AP Top 25",
        type: "ap",
        ranks: [{ current: 3, team: { $ref: "http://core.test/teams/99?lang=en" } }],
      },
      "https://core.test/w2/r/1": {
        name: "AP Top 25",
        type: "ap",
        ranks: [{ current: 6, team: { $ref: "http://core.test/teams/99" } }],
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url in docs
          ? new Response(JSON.stringify(docs[url]))
          : new Response("nope", { status: 404 }),
      ),
    );
    const out = await fetchApPolls(C, 2026, true);
    expect(out).toEqual([
      { start: "2025-11-03T08:00Z", ranks: { "99": 3 } },
      { start: "2025-11-10T08:00Z", ranks: { "99": 6 } },
    ]);
  });
});

describe("history rows", () => {
  it("turns a saved row into a final game with its closing line", () => {
    const g = historyGame(
      {
        id: "1",
        date: "2025-11-03T13:00Z",
        type: 2,
        neutral: true,
        h: ["2737", 81],
        a: ["2511", 74],
        close: [-3.5, 163.5, -175, 150, -110, -110, -115, -105, "ESPN BET"],
      },
      new Map(),
    );
    expect(g.status).toBe("final");
    expect(g.home.score).toBe(81);
    expect(g.odds?.spread).toBe(-3.5);
    expect(g.odds?.overOdds).toBe(-115);
    expect(g.neutral).toBe(true);
  });
});

describe("past college football seasons", () => {
  it("puts that week's ranks and the closing line on a saved game", async () => {
    const { pastCfbGame } = await import("@/data/cfb/past-seasons");
    const g = pastCfbGame(
      ["401", 5, "2024-09-28T23:30Z", "194", "127", 38, 7, 0, 23.5, 48.5, [-2000, 1100]],
      [
        { start: "2024-09-01T07:00Z", ranks: { "194": 2 } },
        { start: "2024-09-24T07:00Z", ranks: { "194": 3 } },
      ],
    );
    expect(g.awayTeamId).toBe("cfb-194");
    expect(g.awayRank).toBe(3);
    expect(g.homeRank).toBeUndefined();
    expect(g.total).toBe(48.5);
    expect(g.odds?.homeMoneyline).toBe(-2000);
  });
});

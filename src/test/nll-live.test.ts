import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.restoreAllMocks());

describe("NLL live overlay", () => {
  it("takes the NLL feed's faster score and clock for a game ESPN still shows behind", async () => {
    const now = Date.parse("2026-11-29T00:20:00Z");
    vi.spyOn(Date, "now").mockReturnValue(now);
    const espnEvent = (state: string, ga: string, buf: string) => ({
      id: "1",
      date: "2026-11-29T00:00Z",
      status: { type: { state, completed: false, shortDetail: "7:18 - 1st" }, period: 1 },
      season: { type: 2 },
      competitions: [
        {
          competitors: [
            { homeAway: "home", score: buf, team: { id: "10", abbreviation: "BUF" } },
            { homeAway: "away", score: ga, team: { id: "20", abbreviation: "GA" } },
          ],
        },
      ],
    });
    const feed = [
      {
        matches: [
          {
            squads: {
              home: { code: "BUF", score: { score: 1 } },
              away: { code: "GA", score: { score: 2 } },
            },
            date: { utcMatchStart: "2026-11-29T00:00:00.000Z" },
            status: { typeName: "Live", remainingDisplay: "Q1 07:18" },
          },
        ],
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const body = url.includes("aordev")
          ? feed
          : url.includes("/teams")
            ? {
                sports: [
                  {
                    leagues: [
                      {
                        teams: [
                          { team: { id: "10", abbreviation: "BUF" } },
                          { team: { id: "20", abbreviation: "GA" } },
                        ],
                      },
                    ],
                  },
                ],
              }
            : url.includes("dates=202611")
              ? { events: [espnEvent("pre", "", "")] }
              : url.includes("dates=20261129")
                ? { events: [espnEvent("in", "1", "1")] }
                : { events: [] };
        return new Response(JSON.stringify(body), { status: 200 });
      }),
    );
    const { fetchNllSeasonLive } = await import("@/lib/nll/nll.server");
    const s = await fetchNllSeasonLive(2026);
    expect(s.games[0]).toMatchObject({
      status: "live",
      detail: "Q1 07:18",
      home: { score: 1 },
      away: { score: 2 },
    });
  });
});

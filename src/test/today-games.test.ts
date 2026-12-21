import { afterEach, describe, expect, it, vi } from "vitest";

describe("today's games on the home page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("asks each scoreboard for today's Eastern date and keeps only today's games", async () => {
    const { easternDay } = await import("@/lib/shared/live-leagues.server");
    const now = new Date();
    const today = easternDay(now);
    const urls: string[] = [];
    const ev = (id: string, date: string, state: string) => ({
      id,
      date,
      status: { type: { state, shortDetail: state === "in" ? "Q3 6:12" : "7:00 PM EST" } },
      competitions: [
        {
          competitors: [
            {
              homeAway: "home",
              score: "17",
              team: { id: "3", shortDisplayName: "Bears", abbreviation: "CHI", logo: "x.png" },
            },
            {
              homeAway: "away",
              score: "14",
              team: { id: "9", shortDisplayName: "Packers", abbreviation: "GB" },
            },
          ],
        },
      ],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        const events = /football\/nfl/.test(url)
          ? [
              ev("1", now.toISOString(), "in"),
              ev("2", new Date(now.getTime() + 3 * 86_400_000).toISOString(), "pre"),
            ]
          : [];
        return new Response(JSON.stringify({ events }));
      }),
    );
    const { fetchTodayGames } = await import("@/lib/shared/live-leagues.server");
    const games = await fetchTodayGames();
    expect(urls.every((u) => u.includes(`dates=${today.replace(/-/g, "")}`))).toBe(true);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      league: "nfl",
      id: "1",
      state: "in",
      detail: "Q3 6:12",
      home: { name: "Bears", abbr: "CHI", score: 17, logo: "x.png" },
      away: { name: "Packers", score: 14 },
    });
  });
});

describe("ESPN's odds line → the home spread", () => {
  it("reads the favorite from the abbreviation", async () => {
    const { homeSpreadFrom } = await import("@/lib/shared/live-leagues.server");
    expect(homeSpreadFrom("GS -8.5", "MIL", "GS")).toBe(8.5);
    expect(homeSpreadFrom("BOS -8.5", "BOS", "DET")).toBe(-8.5);
    expect(homeSpreadFrom("EVEN", "BOS", "DET")).toBe(0);
    expect(homeSpreadFrom("XYZ -3", "BOS", "DET")).toBeNull();
  });
});

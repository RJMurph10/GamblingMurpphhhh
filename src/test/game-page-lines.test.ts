import { afterEach, describe, expect, it, vi } from "vitest";
import type { Game } from "@/data/shared/games";
import { fetchGameDetail } from "@/lib/shared/espn-game-detail.server";
import { withScheduleLines } from "@/lib/shared/schedule-lines";

const side = (homeAway: string, id: string, abbreviation: string, displayName: string) => ({
  homeAway,
  id,
  score: "0",
  team: { id, abbreviation, displayName, location: displayName, name: "" },
});
const competition = {
  date: "2026-12-30T20:00Z",
  status: { type: { state: "pre", name: "STATUS_SCHEDULED", detail: "Scheduled" } },
  competitors: [side("home", "96", "UK", "Kentucky"), side("away", "213", "PSU", "Penn State")],
};
const line = {
  details: "UK -3",
  overUnder: 45.5,
  homeTeamOdds: { moneyLine: -162 },
  awayTeamOdds: { moneyLine: 136 },
};

afterEach(() => vi.unstubAllGlobals());

describe("game page lines", () => {
  it("reads a bowl's spread and total from the postseason scoreboard", async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("/summary")
        ? { header: { week: 1, season: { year: 2026, type: 3 }, competitions: [competition] } }
        : url.includes("/scoreboard") && url.includes("seasontype=3")
          ? {
              events: [
                {
                  id: "401874428",
                  date: competition.date,
                  competitions: [{ ...competition, odds: [line] }],
                },
              ],
            }
          : { events: [], items: [] };
      return new Response(JSON.stringify(body));
    });
    const g = await fetchGameDetail("cfb-401874428");
    expect([g?.spread, g?.total]).toEqual(["UK -3", 45.5]);
    expect(g?.odds?.homeMoneyline).toBe(-162);
  });

  it("fills only what's missing from the schedule's line", async () => {
    const game = (spread: string, total: number) => ({ id: "cfb-1", spread, total }) as Game;
    const saved = async () => ({ ...game("UK -3", 45.5), odds: { homeMoneyline: -162 } }) as Game;
    const blank = await withScheduleLines(game("—", 0), saved);
    expect([blank.spread, blank.total, blank.odds?.homeMoneyline]).toEqual(["UK -3", 45.5, -162]);
    const half = await withScheduleLines(game("UK -2.5", 0), saved);
    expect([half.spread, half.total]).toEqual(["UK -2.5", 45.5]);
    const lookup = vi.fn(saved);
    expect((await withScheduleLines(game("UK -2.5", 44), lookup)).total).toBe(44);
    expect(lookup).not.toHaveBeenCalled();
    const failed = await withScheduleLines(game("—", 0), async () => {
      throw new Error("offline");
    });
    expect(failed.spread).toBe("—");
  });
});

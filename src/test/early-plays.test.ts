import { afterEach, describe, expect, it, vi } from "vitest";
import type { Game, PlayByPlayItem } from "@/data/shared/games";
import { isNewerPlay, keepEarlyPlays } from "@/lib/shared/early-plays";
import { fetchGameDetail } from "@/lib/shared/espn-game-detail.server";

const side = (homeAway: string, id: string, abbreviation: string) => ({
  homeAway,
  id,
  score: "0",
  team: { id, abbreviation, displayName: abbreviation },
});
const status = {
  period: 1,
  type: { state: "in", name: "STATUS_IN_PROGRESS", detail: "12:10 - 1st Quarter" },
};
const competition = {
  date: "2027-01-01T01:15Z",
  status,
  competitors: [side("home", "4", "CIN"), side("away", "33", "BAL")],
};
const cin = { id: "4", abbreviation: "CIN" };
const summaryPlay = {
  id: "401873156101",
  text: "C.Brown left tackle to CIN 34 for 4 yards.",
  period: { number: 1 },
  clock: { displayValue: "12:50" },
  start: { yardLine: 30, downDistanceText: "1st & 10 at CIN 30" },
  end: { yardLine: 34, downDistanceText: "2nd & 6 at CIN 34" },
};
const load = async (lastPlay: object, eventId: string) => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    const body = url.includes("/summary")
      ? {
          header: { week: 17, season: { year: 2026, type: 2 }, competitions: [competition] },
          drives: { current: { id: "1", team: cin, plays: [summaryPlay] } },
        }
      : url.includes("/scoreboard")
        ? {
            events: [
              {
                id: eventId,
                date: competition.date,
                status,
                competitions: [
                  {
                    ...competition,
                    situation: {
                      down: 1,
                      distance: 10,
                      possession: "4",
                      possessionText: "BAL 45",
                      shortDownDistanceText: "1st & 10",
                      lastPlay,
                    },
                  },
                ],
              },
            ],
          }
        : { events: [], items: [] };
    return new Response(JSON.stringify(body));
  });
  return fetchGameDetail(eventId);
};

afterEach(() => vi.unstubAllGlobals());

describe("the newest football play", () => {
  it("shows the scoreboard's play before the summary has it, with its down", async () => {
    const g = await load(
      {
        id: "401873156140",
        text: "(Shotgun) J.Burrow pass short right to J.Chase to BAL 45 for 21 yards.",
        type: { text: "Pass Reception" },
        scoreValue: 0,
        team: { id: "4" },
        start: { yardLine: 34 },
      },
      "401873156",
    );
    expect(g?.possessionText).toBe("BAL 45");
    expect(g?.playByPlay?.map((p) => p.id)).toEqual(["401873156140", "401873156101"]);
    expect(g?.playByPlay?.[0]).toMatchObject({
      early: true,
      quarter: 1,
      teamId: g?.homeTeamId,
      header: "2nd & 6 at CIN 34",
      scoring: false,
    });
    expect(g?.playByPlay?.[0].text).toMatch(/Chase/);
  });

  it("isn't listed twice once the summary has it", async () => {
    const g = await load({ id: summaryPlay.id, text: summaryPlay.text }, "401873157");
    expect(g?.playByPlay).toHaveLength(1);
    expect(g?.playByPlay?.[0].early).toBeUndefined();
  });
});

describe("keepEarlyPlays", () => {
  const play = (id: string, early?: boolean): PlayByPlayItem => ({ id, text: id, early });
  const game = (plays: PlayByPlayItem[], status = "live") =>
    ({ id: "espn-1", status, playByPlay: plays }) as Game;
  const ids = (g: Game | null) => g?.playByPlay?.map((p) => p.id);

  it("keeps a play the summary still lacks when the next one arrives", () => {
    const next = keepEarlyPlays(
      game([play("12", true), play("10")]),
      game([play("13", true), play("10")]),
    );
    expect(ids(next)).toEqual(["13", "12", "10"]);
  });
  it("drops them once the summary has caught up or passed them", () => {
    const before = game([play("13", true), play("12", true), play("10")]);
    expect(ids(keepEarlyPlays(before, game([play("12"), play("10")])))).toEqual(["13", "12", "10"]);
    expect(ids(keepEarlyPlays(before, game([play("14"), play("10")])))).toEqual(["14", "10"]);
    expect(ids(keepEarlyPlays(before, game([play("10")], "final")))).toEqual(["10"]);
  });
  it("compares ids as numbers", () => {
    expect(isNewerPlay("4018731561000", "401873156999")).toBe(true);
    expect(isNewerPlay("d-1", "10")).toBe(false);
  });
});

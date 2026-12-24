import { describe, expect, it } from "vitest";
import { NBA_RULES, COLLEGE_RULES } from "@/lib/nba/nba-live";
import { gamePollMs, syncToPlays, withLiveDetail } from "@/lib/shared/live-sync";

const play = (
  period: number,
  clock: string,
  awayScore: number | null,
  homeScore: number | null,
  text = "",
) => ({
  period,
  clock,
  text,
  awayScore,
  homeScore,
});
const game = (
  period: number,
  clock: string,
  away: number,
  home: number,
  statusDetail = "",
  status = "live",
) => ({
  status,
  statusDetail,
  period,
  clock,
  possessionTeamId: undefined as string | undefined,
  away: { score: away as number | null, periods: [26, 38, away - 64] },
  home: { score: home as number | null, periods: [24, 31, home - 55] },
});

describe("live display follows the play-by-play", () => {
  it("shows the newest play's score, clock and period points when the scoreboard is behind", () => {
    const g = syncToPlays(
      game(3, "1:10", 97, 83),
      [play(3, "0:52", 99, 83, "makes layup")],
      NBA_RULES,
    );
    expect([g.away.score, g.home.score, g.period, g.clock]).toEqual([99, 83, 3, "0:52"]);
    expect(g.away.periods).toEqual([26, 38, 35]);
  });
  it("ignores a schedule loaded earlier", () => {
    const old = game(2, "4:00", 50, 45, "4:00 - 2nd");
    const g = withLiveDetail(
      old,
      { game: game(3, "0:52", 99, 83, "0:52 - 3rd"), plays: [play(3, "0:52", 99, 83)] },
      NBA_RULES,
    );
    expect([g.away.score, g.home.score, g.period, g.clock]).toEqual([99, 83, 3, "0:52"]);
  });
  it("goes from scheduled to live, and to final, without the schedule", () => {
    const before = game(0, "", 0, 0, "7:00 PM", "scheduled");
    const live = { game: game(3, "5:00", 80, 70), plays: [] };
    expect(withLiveDetail(before, live, NBA_RULES).status).toBe("live");
    const done = {
      game: game(4, "0.0", 120, 110, "Final", "final"),
      plays: [play(4, "0.0", 118, 110)],
    };
    const f = withLiveDetail(game(4, "1:00", 110, 100), done, NBA_RULES);
    expect([f.status, f.away.score]).toEqual(["final", 120]);
  });
  it("leaves the break as soon as the next period has a play", () => {
    const g = syncToPlays(
      game(3, "0.0", 99, 83, "End of 3rd Quarter"),
      [play(4, "11:40", 101, 83)],
      NBA_RULES,
    );
    expect([g.period, g.clock, g.statusDetail, g.away.score]).toEqual([
      4,
      "11:40",
      "11:40 - 4th",
      101,
    ]);
    expect(g.away.periods).toEqual([26, 38, 35, 2]);
  });
  it("shows a break when the plays end the period first", () => {
    const end = (p: number) => [play(p, "0.0", 99, 83, "End of the period")];
    expect(syncToPlays(game(3, "0:02", 99, 83), end(3), NBA_RULES).statusDetail).toBe("End of 3rd");
    expect(syncToPlays(game(1, "0:02", 99, 83), end(1), COLLEGE_RULES).statusDetail).toBe(
      "Halftime",
    );
  });
  it("uses the scoreboard when the plays have stopped coming", () => {
    const g = game(3, "2:00", 99, 83);
    expect(syncToPlays(g, [play(3, "6:00", 90, 80)], NBA_RULES)).toBe(g);
    expect(syncToPlays(g, [], NBA_RULES)).toBe(g);
    expect(syncToPlays(g, [play(3, "2:10", null, null)], NBA_RULES)).toBe(g);
  });
  it("refreshes quickly while live and around tip-off", () => {
    const now = Date.parse("2026-12-24T00:00Z");
    const at = (status: string, date: string) => gamePollMs({ status, date }, now);
    expect(at("live", "2026-12-23T23:00Z")).toBe(4_000);
    expect(at("scheduled", "2026-12-24T00:05Z")).toBe(15_000);
    expect(at("scheduled", "2026-12-25T00:00Z")).toBe(300_000);
    expect(at("final", "2026-12-23T00:00Z")).toBe(false);
  });
});

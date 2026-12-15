import { describe, expect, it } from "vitest";
import { NFL_PAST_SEASONS, loadPastNflSeason } from "@/data/nfl/past-seasons";
import { teamLineRecord } from "@/lib/shared/team-record";
import { homeLine } from "@/lib/shared/season-pulse";

describe("NFL past seasons", () => {
  it("loads every listed season with scores and closing lines", async () => {
    for (const s of NFL_PAST_SEASONS) {
      const games = await loadPastNflSeason(s);
      expect(games.length).toBeGreaterThan(260);
      expect(games.every((g) => homeLine(g) !== null && g.total > 0)).toBe(true);
    }
  });
  it("2025 opener: Eagles −8.5 over the Cowboys, 24-20", async () => {
    const g = (await loadPastNflSeason(2025))[0];
    expect(g.id).toBe("espn-401772510");
    expect(g.spread).toBe("PHI -8.5");
    expect(homeLine(g)).toBe(-8.5);
    expect(g.total).toBe(47.5);
    const r = teamLineRecord([g], "eagles");
    expect(r.su.w).toBe(1);
    expect(r.ats.l).toBe(1); // won by 4, laid 8.5
    expect(r.ou.u).toBe(1); // 44 under 47.5
  });
});

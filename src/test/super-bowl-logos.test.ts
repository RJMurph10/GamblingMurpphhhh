import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NFL_PAST_SEASONS, loadPastNflSeason } from "@/data/nfl/past-seasons";
import { superBowlNumber } from "@/components/shared/GameDetail";

describe("Super Bowl logos", () => {
  it("every saved Super Bowl has its logo", async () => {
    const nums: string[] = [];
    for (const s of NFL_PAST_SEASONS) {
      const sb = (await loadPastNflSeason(s)).filter((g) => g.playoffRound === "SB");
      expect(sb).toHaveLength(1);
      const n = superBowlNumber(sb[0].kickoffIso);
      nums.push(n);
      expect(existsSync(`public/logos/super-bowl/${n}.png`), n).toBe(true);
    }
    expect(nums).toEqual(["LX", "LIX", "LVIII", "LVII", "LVI", "LV", "LIV", "LIII", "LII", "LI"]);
  });
});

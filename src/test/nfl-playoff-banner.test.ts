import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nflPlayoffRound } from "@/data/shared/games";
import { loadPastNflSeason } from "@/data/nfl/past-seasons";
import { superBowlNumber } from "@/components/shared/GameDetail";

describe("NFL playoff rounds", () => {
  it("reads ESPN's postseason weeks", () => {
    expect(nflPlayoffRound(3, 1)).toBe("WC");
    expect(nflPlayoffRound(3, 3)).toBe("CON");
    expect(nflPlayoffRound(3, 4)).toBeUndefined(); // Pro Bowl
    expect(nflPlayoffRound(3, 5)).toBe("SB");
    expect(nflPlayoffRound(2, 3)).toBeUndefined();
  });
  it("numbers the Super Bowl", () => {
    expect(superBowlNumber("2026-02-08T23:30Z")).toBe("LX");
    expect(superBowlNumber("2025-02-09T23:30Z")).toBe("LIX");
    expect(superBowlNumber("2027-02-14T23:30Z")).toBe("LXI");
  });
  it("tags last season's title games", async () => {
    const con = (await loadPastNflSeason(2025)).filter((g) => g.playoffRound === "CON");
    expect(con.map((g) => [g.awayTeamId, g.homeTeamId].sort().join("-")).sort()).toEqual([
      "broncos-patriots",
      "rams-seahawks",
    ]);
  });
  it("has a logo for every round", () => {
    for (const logo of ["wild-card", "divisional", "afc-championship", "nfc-championship"])
      expect(existsSync(`public/logos/nfl-playoffs/${logo}.png`)).toBe(true);
  });
});

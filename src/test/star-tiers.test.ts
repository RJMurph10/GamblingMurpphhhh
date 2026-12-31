import { describe, expect, it } from "vitest";
import {
  clearOfLuck,
  recordOf,
  seasonStars,
  reboundStars,
  starsFrom,
  starsLive,
  starsOf,
  TIER_RULES,
  trackedStars,
  type TierRule,
} from "@/lib/shared/star-tiers";
import { isStrongWind, nflWeekOf } from "@/lib/nfl/wind-stars";
import { isQbStar } from "@/lib/nfl/qb-stars";

const rule = (over: Partial<TierRule>): TierRule => ({
  league: "NFL",
  name: "x",
  won: 120,
  lost: 80,
  units: 29,
  up: 4,
  of: 4,
  unseen: [60, 5],
  ...over,
});

describe("stars from a rule's record", () => {
  it("needs a winning record for any star, not just a profit", () => {
    // the one exception, starred by its own `keep` until the owner decides: 1-1 (tracked rules have no star)
    const even = (Object.entries(TIER_RULES) as [string, TierRule][])
      .filter(([, r]) => !r.tracked && r.won <= r.lost)
      .map(([id]) => id);
    expect(even).toEqual(["nfl-rest"]);
    const r = { league: "", name: "", won: 55, lost: 68, units: 71.6, up: 5, of: 5 };
    expect(starsFrom(r)).toBe(0);
    expect(starsFrom({ ...r, won: 68, lost: 55 })).toBe(2);
  });

  it("needs three seasons: all but one up is ★, every one is ★★", () => {
    expect(seasonStars(rule({ up: 3, of: 4 }))).toBe(1);
    expect(seasonStars(rule({}))).toBe(2);
    expect(seasonStars(rule({ up: 2, of: 4 }))).toBe(0);
    expect(seasonStars(rule({ up: 2, of: 2 }))).toBe(0);
    expect(seasonStars(rule({ units: -1 }))).toBe(0);
  });

  it("gives ★★★ only with volume, return, little chance of luck and unseen wins", () => {
    expect(starsFrom(rule({}))).toBe(3);
    expect(starsFrom(rule({ up: 3 }))).toBe(1);
    expect(starsFrom(rule({ won: 58, lost: 35, units: 17.8 }))).toBe(2);
    expect(starsFrom(rule({ won: 2000, lost: 1700, units: 118 }))).toBe(2);
    expect(starsFrom(rule({ won: 62, lost: 45, units: 11.4 }))).toBe(2);
    expect(starsFrom(rule({ unseen: undefined }))).toBe(2);
    expect(starsFrom(rule({ unseen: [60, -1] }))).toBe(2);
    expect(starsFrom(rule({ cap: [2, "why"] }))).toBe(2);
    expect(clearOfLuck(rule({ won: 62, lost: 45, units: 11.4 }))).toBe(false);
  });

  it("keeps a tracked rule at none until it wins on 50 unseen bets", () => {
    expect(starsFrom(rule({ tracked: true, unseen: [49, 9] }))).toBe(0);
    expect(starsFrom(rule({ tracked: true, unseen: [80, -2] }))).toBe(0);
    expect(starsFrom(rule({ tracked: true }))).toBe(3);
    expect(trackedStars("lead-qb-carries")).toBe(0);
    expect(trackedStars("lead-qb-carries", [50, 4])).toBe(1);
    expect(trackedStars("lead-qb-carries", [50, -4])).toBe(0);
    // the back-to-back blocks rule passed on 51 bets it hadn't seen
    expect(trackedStars("lead-b2b-blocks")).toBe(2);
    // out of season, but it passes: every bet was new to it
    expect(trackedStars("wnba-reb")).toBe(1);
    // needs more than bets: no stars while that's open
    expect(starsFrom(rule({ tracked: true, needs: "a regrade" }))).toBe(0);
    // two seasons aren't enough, however well it does live
    expect(trackedStars("nhl-shots", [300, 40])).toBe(0);
  });

  it("matches the published tiers", () => {
    const at = (n: number) =>
      Object.entries(TIER_RULES)
        .filter(([, r]) => starsFrom(r) === n)
        .map(([id]) => id)
        .sort();
    expect(at(3)).toEqual([
      "cbb-spread-strong",
      "cfb-prop-pass",
      "clax-home-dog",
      "mlb-spring-under",
      "nfl-preseason-dog",
      "nfl-wind-strong",
      "wcbb-short-strong",
      "wcbb-total",
      "wcbb-tourney-strong",
      "wnba-streak",
    ]);
    // props at the last line before the game: good, but no longer ★★★
    expect(starsOf("nba-prop-strong")).toBe(2);
    expect(starsOf("nba-prop")).toBe(2);
    expect(starsOf("nba-reb-strong")).toBe(1);
    // the rest of the rebound unders lost theirs; what was already posted keeps it
    expect(starsFrom(TIER_RULES["nba-reb"])).toBe(0);
    expect(reboundStars(false, "2026-12-28T23:30Z")).toBe(1);
    expect(reboundStars(false, "2026-12-29T23:30Z")).toBe(0);
    expect(reboundStars(true, "2026-12-29T23:30Z")).toBe(1);
    // a rule that loses at the last line before the game is never ★★★
    expect(starsOf("cbb-total-strong")).toBe(2);
    expect(starsOf("cfb-prop-rec")).toBe(2);
    expect(starsOf("nhl-blocks")).toBe(2);
    expect(starsOf("nfl-underdog")).toBe(2);
    expect(starsOf("nfl-wind")).toBe(1);
    // graded at the opener, which is mostly gone before a pick can go out
    expect(starsOf("nba-total")).toBe(1);
    // exhibition games
    expect(starsOf("mlb-spring-under")).toBe(3);
    expect(starsOf("nhl-preseason-under")).toBe(1);
    expect(starsOf("nba-summer-dog")).toBe(1);
  });

  it("lets a rule with a long record count all of it", () => {
    const short = rule({ won: 34, lost: 17, units: 13.9 });
    expect(starsFrom(short)).toBe(2);
    expect(starsFrom({ ...short, full: { won: 253, lost: 167, units: 62.6, since: 1999 } })).toBe(
      3,
    );
    expect(starsFrom({ ...short, full: { won: 253, lost: 210, units: 20, since: 1999 } })).toBe(2);
  });

  it("keeps the bad-weather receiver under at one star", () => {
    // 2025 lost once it was graded on the right lines: up in 2 of 3 seasons is ★ however it does live
    expect(starsLive("nfl-weather-wr")).toBe(1);
    expect(starsLive("nfl-weather-wr", [50, 8])).toBe(1);
  });

  it("knows the strong wind spots: 15+ mph, week 9 through the playoffs", () => {
    expect(nflWeekOf("2026-09-10T00:20Z")).toBe(1);
    expect(nflWeekOf("2026-12-29T01:15Z")).toBe(16);
    expect(nflWeekOf("2025-11-03T01:20Z")).toBe(9);
    expect(isStrongWind(15, "2026-12-27T18:00Z")).toBe(true);
    expect(isStrongWind(14.6, "2026-12-27T18:00Z")).toBe(true);
    expect(isStrongWind(12, "2026-12-27T18:00Z")).toBe(false);
    expect(isStrongWind(20, "2026-10-11T17:00Z")).toBe(false);
    expect(isStrongWind(20, "2027-01-17T18:00Z")).toBe(true);
  });

  it("holds QB overs to 12% from December 27 and leaves earlier picks alone", () => {
    expect(isQbStar("2026-12-26T21:30Z", 0.1)).toBe(true);
    expect(isQbStar("2026-12-27T21:05Z", 0.1)).toBe(false);
    expect(isQbStar("2026-12-27T21:05Z", 0.12)).toBe(true);
  });

  it("sums the last five seasons of a graded file", () => {
    expect(recordOf({ "2024": [7, 3, 0, 4.4], "2025": [1, 2, 0, -1.1] })).toEqual({
      won: 8,
      lost: 5,
      units: 3.3000000000000003,
      up: 1,
      of: 2,
    });
  });
});

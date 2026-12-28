import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import PAST from "@/data/shared/calendar-past.json";
import { daysOfBets, type DayRec } from "@/lib/shared/calendar";
import { joinBets, readPastBets, type PastBets } from "@/lib/shared/past-bets";
import { betsByDay, type TopBet } from "@/lib/shared/top-bets";
import { logoTeam } from "@/lib/shared/team-logos";

const read = (year: string) =>
  readPastBets(JSON.parse(readFileSync(`public/data/past-bets/${year}.json`, "utf8")) as PastBets);

describe("past ★ bets behind the calendar", () => {
  it("add up to the calendar's saved days, league by league", () => {
    const leagues = PAST.leagues as unknown as Record<string, Record<string, DayRec>>;
    for (const year of ["2022", "2023", "2024", "2025", "2026"]) {
      const bets = read(year);
      for (const [league, days] of Object.entries(leagues)) {
        const mine = daysOfBets(bets.filter((b) => b.league === league));
        const want = Object.entries(days).filter(([d]) => d.startsWith(year));
        expect(Object.keys(mine).length, `${league} ${year}`).toBe(want.length);
        for (const [day, [w, l, , u]] of want) {
          expect(mine[day]?.slice(0, 2), `${league} ${day}`).toEqual([w, l]);
          expect(Math.abs(mine[day][3] - u)).toBeLessThan(0.06);
        }
      }
    }
  });

  it("carry the line, the player and a logo", () => {
    const bets = read("2024");
    const prop = bets.find((b) => b.player === "Nikola Vucevic")!;
    expect(prop).toMatchObject({ league: "nba", team: "CHI", backtest: true, gameId: "" });
    expect(prop.text).toMatch(/^Under \d+(\.5)? (rebounds|blocks)$/);
    expect(bets.every((b) => b.player || /\d|ML/.test(b.text))).toBe(true);
    const lax = bets.find((b) => b.league === "clax")!;
    expect(logoTeam("clax", lax.home)?.logo).toContain("http");
  });

  it("give way to a league's live season from its first day", () => {
    const one = (key: string, when: string, league: TopBet["league"] = "nba") =>
      ({ key, when, league, same: key, stars: 1, side: "under" }) as TopBet;
    const past = [
      one("old", "2026-04-01T23:00Z"),
      one("dup", "2026-10-25T23:00Z"),
      one("puck", "2026-10-26T23:00Z", "nhl"),
    ];
    const live = [one("new", "2026-10-22T23:00Z")];
    expect(joinBets(past, live).map((b) => b.key)).toEqual(["old", "puck", "new"]);
    expect([...betsByDay(joinBets(past, live)).keys()].sort()).toHaveLength(3);
  });
});

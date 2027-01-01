import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { homeRoad } from "@/components/shared/PastHoops";
import {
  pastFootballRoster,
  pastFootballStats,
  type PastFootballTeam,
  type PastHoopsTeam,
  type PastTeamLeague,
} from "@/lib/shared/past-teams";
import { CFB_PAST_SEASONS } from "@/data/cfb/past-seasons";
import { NBA_PAST_SEASONS } from "@/data/nba/past-seasons";
import { NFL_PAST_SEASONS } from "@/data/nfl/past-seasons";
import { WNBA_PAST_SEASONS } from "@/data/wnba/past-seasons";
import { CBB_PAST_SEASONS } from "@/lib/cbb/cbb";
import { WCBB_PAST_SEASONS } from "@/lib/wcbb/wcbb";
import { teams } from "@/data/shared/teams";

const read = <T>(league: PastTeamLeague, season: string | number) =>
  JSON.parse(readFileSync(`public/data/past-teams/${league}/${season}.json`, "utf8")) as Record<
    string,
    T
  >;

describe("past seasons' stats and rosters", () => {
  it("has a file for every season the pickers offer", () => {
    for (const y of NFL_PAST_SEASONS) {
      const t = read<PastFootballTeam>("nfl", y);
      expect(Object.keys(t).sort()).toEqual(
        teams
          .slice(0, 32)
          .map((x) => x.id)
          .sort(),
      );
    }
    for (const y of CFB_PAST_SEASONS)
      expect(Object.keys(read("cfb", y)).length).toBeGreaterThan(120);
    for (const [league, seasons, n] of [
      ["nba", NBA_PAST_SEASONS, 30],
      ["wnba", WNBA_PAST_SEASONS, 12],
      ["cbb", CBB_PAST_SEASONS, 345],
      ["wcbb", WCBB_PAST_SEASONS, 345],
    ] as const)
      for (const y of seasons)
        expect(Object.keys(read(league, y)).length, `${league} ${y}`).toBeGreaterThanOrEqual(n);
  });

  it("matches the record books", () => {
    const ravens = pastFootballStats(read<PastFootballTeam>("nfl", 2019).ravens!);
    expect(ravens.team).toMatchObject({ games: 16, for: { points: 531, rushYards: 3296 } });
    expect(ravens.offense.rushing.find((p) => p.name === "Lamar Jackson")?.stats).toMatchObject({
      gamesPlayed: 15,
      rushingYards: 1206,
    });
    const lsu = pastFootballStats(read<PastFootballTeam>("cfb", 2019)["99"]!);
    expect(lsu.offense.passing.find((p) => p.name === "Joe Burrow")?.stats).toMatchObject({
      passingYards: 5671,
      passingTouchdowns: 60,
    });
    const sixers = read<PastHoopsTeam>("nba", "2022-23").PHI!;
    const [who, gp, , , pts, reb] = sixers.players[0]!;
    expect([sixers.roster[who]![1], gp, pts, reb]).toEqual(["Joel Embiid", 66, 33.1, 10.2]);
  });

  it("says what ESPN never kept instead of showing zeros", () => {
    const old = pastFootballStats(read<PastFootballTeam>("cfb", 2019)["99"]!);
    expect(old.noTackles).toBe(true);
    expect(old.defense[0]!.stats.totalTackles).toBeUndefined();
    expect(old.team!.for.redZoneAtt).toBeNaN();
    expect(pastFootballStats(read<PastFootballTeam>("cfb", 2024)["68"]!).noTackles).toBe(false);
  });

  it("lists a roster by position, each player once", () => {
    const t = read<PastFootballTeam>("cfb", 2019)["99"]!;
    const roster = pastFootballRoster(t);
    expect(roster[0]!.position).toBe("QB");
    expect(new Set(roster.map((p) => p.id)).size).toBe(roster.length);
    expect(roster.filter((p) => p.name === "Clyde Edwards-Helaire")).toHaveLength(1);
  });

  it("counts home and road records, leaving out neutral sites", () => {
    const g = (home: string, away: string, hs: number, as: number, neutral = false) => ({
      home: { team: { id: home, abbr: home }, score: hs },
      away: { team: { id: away, abbr: away }, score: as },
      neutral,
    });
    const games = [g("a", "b", 70, 60), g("b", "a", 70, 60), g("a", "c", 50, 60, true)];
    expect(homeRoad(games, (t) => t.id === "a")).toEqual({ home: "1-0", road: "0-1" });
  });
});

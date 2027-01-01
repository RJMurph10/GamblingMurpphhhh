import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { homeRoad } from "@/components/shared/PastHoops";
import {
  pastFootballRoster,
  pastFootballStats,
  type PastFootballTeam,
  type PastHoopsTeam,
  type PastMlbTeam,
  type PastNhlTeam,
  type PastTeamLeague,
} from "@/lib/shared/past-teams";
import { CFB_PAST_SEASONS } from "@/data/cfb/past-seasons";
import { NBA_PAST_SEASONS } from "@/data/nba/past-seasons";
import { NFL_PAST_SEASONS } from "@/data/nfl/past-seasons";
import { WNBA_PAST_SEASONS } from "@/data/wnba/past-seasons";
import { CBB_PAST_SEASONS } from "@/lib/cbb/cbb";
import { WCBB_PAST_SEASONS } from "@/lib/wcbb/wcbb";
import { MLB_PAST_SEASONS, MLB_STATS_THROUGH } from "@/data/mlb/past-seasons";
import { fetchMlbPlayers } from "@/lib/mlb/mlb.server";
import { NHL_PAST_SEASONS, loadPastNhlSeason, nhlPastSeasonsOf } from "@/data/nhl/past-seasons";
import { buildStandings } from "@/lib/nhl/nhl";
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

describe("past NHL seasons", () => {
  it("adds up to the final standings", async () => {
    // 2018-19: Tampa Bay won 62 games, Boston finished 49-24-9
    const games = await loadPastNhlSeason("2018-19", []);
    const rows = buildStandings(games);
    const rec = (a: string) => {
      const r = rows.find((x) => x.team.abbr === a)!;
      return [r.wins, r.losses, r.otLosses, r.points];
    };
    expect(rec("TB")).toEqual([62, 16, 4, 128]);
    expect(rec("BOS")).toEqual([49, 24, 9, 107]);
  });

  it("offers a club only its own seasons, each with games and stats on file", async () => {
    expect(nhlPastSeasonsOf("UTAH")).toEqual(["2025-26", "2024-25"]);
    expect(nhlPastSeasonsOf("SEA").at(-1)).toBe("2021-22");
    expect(nhlPastSeasonsOf("BOS")).toHaveLength(NHL_PAST_SEASONS.length);
    for (const s of NHL_PAST_SEASONS) {
      const games = await loadPastNhlSeason(s, []);
      const file = read<PastNhlTeam>("nhl", s);
      const clubs = new Set(games.map((g) => g.home.team.abbr));
      expect(Object.keys(file).sort(), s).toEqual([...clubs].sort());
      expect(new Set(games.map((g) => g.id)).size).toBe(games.length);
    }
  });

  it("has whole, two-sided prices", async () => {
    const chance = (a: number) => (a > 0 ? 100 / (a + 100) : -a / (100 - a));
    for (const s of NHL_PAST_SEASONS)
      for (const g of await loadPastNhlSeason(s, [])) {
        const o = g.odds!;
        for (const [a, b] of [
          [o.mlHome, o.mlAway],
          [o.spreadOddsHome, o.spreadOddsAway],
          [o.overOdds, o.underOdds],
        ]) {
          expect(a == null).toBe(b == null);
          if (a != null) expect(chance(a) + chance(b!)).toBeGreaterThanOrEqual(1);
        }
      }
  });

  it("keeps a player's real season", () => {
    const t = read<PastNhlTeam>("nhl", "2022-23").EDM!;
    const [who, gp, g, a, pts] = t.skaters[0]!;
    expect([t.roster[who]![1], gp, g, a, pts]).toEqual(["Connor McDavid", 82, 64, 89, 153]);
  });
});

describe("MLB players", () => {
  it("has every season's players for all 30 clubs, this one included", () => {
    for (let y = 2010; y <= MLB_STATS_THROUGH; y++) {
      const t = read<PastMlbTeam>("mlb", y);
      expect(Object.keys(t)).toHaveLength(30);
      if (MLB_PAST_SEASONS.includes(String(y))) {
        const games = JSON.parse(readFileSync(`src/data/mlb/seasons/${y}.json`, "utf8"));
        const clubs = new Set(games.map((g: string[]) => g[3]));
        expect(Object.keys(t).filter((c) => !clubs.has(c))).toEqual([]);
      }
    }
    const nyy = read<PastMlbTeam>("mlb", 2022).NYY!;
    const judge = nyy.bat.find((r) => nyy.roster[r[0]]![1] === "Aaron Judge")!;
    expect([judge[1], judge[5], judge[6], judge[10]]).toEqual([157, 62, 131, 0.311]);
  });

  it("reads this season's from ESPN", async () => {
    const defs = (names: string[]) => [{ name: "x", names }];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: RequestInfo | URL) => {
        const url = String(u);
        if (url.includes("/roster"))
          return Response.json({
            athletes: [
              {
                position: "Pitchers",
                items: [
                  { id: "1", displayName: "Arm", jersey: "45", position: { abbreviation: "SP" } },
                ],
              },
              {
                position: "Outfielders",
                items: [
                  { id: "2", displayName: "Bat", jersey: "9", position: { abbreviation: "RF" } },
                ],
              },
            ],
          });
        return url.includes("category=batting")
          ? Response.json({
              categories: defs(["gamesPlayed", "atBats", "homeRuns", "RBIs", "avg"]),
              athletes: [{ athlete: { id: "2" }, categories: [{ values: [10, 40, 3, 9, 0.3] }] }],
            })
          : Response.json({
              categories: defs(["gamesPlayed", "wins", "losses", "innings", "ERA"]),
              athletes: [{ athlete: { id: "1" }, categories: [{ values: [2, 1, 0, 12.1, 1.5] }] }],
            });
      }),
    );
    const t = await fetchMlbPlayers("10", 2031);
    vi.unstubAllGlobals();
    expect(t.roster.map((p) => p[1])).toEqual(["Arm", "Bat"]);
    expect(t.bat).toEqual([[1, 10, 40, null, null, 3, 9, null, null, null, 0.3, null, null]]);
    expect(t.pit[0]!.slice(0, 7)).toEqual([0, 2, null, 1, 0, null, 37]);
  });
});

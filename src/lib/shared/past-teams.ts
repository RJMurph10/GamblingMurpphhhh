/**
 * Past seasons' team stats, player stats and rosters for the team pages' Stats and Roster tabs
 * (public/data/past-teams, built by scripts/teams/past-teams.py). One file per league and season, fetched
 * when a past season's Stats or Roster tab is opened.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  LiveRosterPlayer,
  TeamSeasonStatRow,
  TeamSeasonStats,
  TeamSideTotals,
} from "@/lib/shared/espn-teams-players.server";

export type PastTeamLeague = "nfl" | "cfb" | "nba" | "wnba" | "cbb" | "wcbb" | "nhl" | "mlb";

/** [ESPN id, name, number, position, class or college, 1 if he's on a team this season]. */
export type PastPerson = [string, string, string, string, string, 0 | 1];
type N = number | null;
/** [place in the roster, games, ...stats]. */
type StatRow = [number, number, ...N[]];

export interface PastFootballTeam {
  /** Games in the team totals, and in the player stats. */
  g: number;
  pg: number;
  /** Games the team played (college; a few 2013 box scores were never saved). */
  sched?: number;
  for: N[];
  vs: N[];
  pass: StatRow[];
  rush: StatRow[];
  rec: StatRow[];
  def: StatRow[];
  kick: StatRow[];
  roster: PastPerson[];
  /** ESPN's box scores have no tackles that season: only interceptions. */
  noTackles?: 1;
}

export interface PastHoopsTeam {
  g: number;
  /** Teams ranked against. */
  of: number;
  /** HOOPS_TEAM's stats, and their ranks (then the scoring margin's). */
  team: N[];
  rank: N[];
  /** [place in the roster, games, starts, min, pts, reb, ast, stl, blk, FG%, 3P%], by points. */
  players: [number, number, number, ...N[]][];
  roster: PastPerson[];
}

export interface PastNhlTeam {
  g: number;
  /** [place in the roster, GP, G, A, PTS, +/-, SOG, TOI], by points. */
  skaters: [number, number, ...N[]][];
  /** [place in the roster, GP, W, L, OTL, SV%, GAA, SO], by games. */
  goalies: [number, number, ...N[]][];
  roster: PastPerson[];
}

export interface PastMlbTeam {
  g: number;
  /** [place in the roster, GP, AB, R, H, HR, RBI, BB, SO, SB, AVG, OBP, SLG], by plate appearances. */
  bat: [number, number, ...N[]][];
  /** [place in the roster, GP, GS, W, L, SV, outs, SO, BB, ERA, WHIP], by innings. */
  pit: [number, number, ...N[]][];
  roster: PastPerson[];
}

// the order scripts/teams/past-teams.py writes
const SIDE: (keyof TeamSideTotals)[] = [
  "points",
  "totalYards",
  "passYards",
  "rushYards",
  "plays",
  "firstDowns",
  "thirdDownMade",
  "thirdDownAtt",
  "fourthDownMade",
  "fourthDownAtt",
  "redZoneMade",
  "redZoneAtt",
  "turnovers",
  "penalties",
  "penaltyYards",
  "possession",
];
export const HOOPS_TEAM = ["pts", "opp", "reb", "ast", "tov", "fg", "fg3", "ft"] as const;

/** A stat nobody kept that season is NaN, which the tables show as "—". */
const side = (v: N[]) =>
  Object.fromEntries(SIDE.map((k, i) => [k, v[i] ?? NaN])) as unknown as TeamSideTotals;

export type PastFootballStats = TeamSeasonStats & {
  noTackles: boolean;
  /** Players to link to their page (still playing); the others have none. */
  linked: Set<string>;
};

/** A past season in the shape the football team page's tables already read. */
export function pastFootballStats(t: PastFootballTeam): PastFootballStats {
  const rows = (list: StatRow[], keys: string[]): TeamSeasonStatRow[] =>
    list.map(([who, gp, ...v]) => {
      const [id, name, , position] = t.roster[who]!;
      const stats: Record<string, number> = { gamesPlayed: gp };
      keys.forEach((k, i) => {
        if (v[i] != null) stats[k] = v[i] as number;
      });
      return { id, name, position, stats };
    });
  return {
    gamesPlayed: t.pg,
    team: { games: t.g, for: side(t.for), against: side(t.vs) },
    offense: {
      passing: rows(t.pass, [
        "completions",
        "passingAttempts",
        "passingYards",
        "passingTouchdowns",
        "interceptions",
      ]),
      rushing: rows(t.rush, ["rushingAttempts", "rushingYards", "rushingTouchdowns"]),
      receiving: rows(t.rec, ["receptions", "receivingYards", "receivingTouchdowns"]),
    },
    defense: rows(t.def, [
      "totalTackles",
      "soloTackles",
      "sacks",
      "tacklesForLoss",
      "passesDefended",
      "interceptions",
      "forcedFumbles",
    ]),
    kicking: rows(t.kick, [
      "fieldGoalsMade",
      "fieldGoalAttempts",
      "extraPointsMade",
      "extraPointAttempts",
    ]),
    noTackles: Boolean(t.noTackles),
    linked: linkedIds(t.roster),
  };
}

export const linkedIds = (roster: PastPerson[]) =>
  new Set(roster.filter((p) => p[5]).map((p) => p[0]));

/** The roster as the page lists it, positions in depth order (QB, RB, WR…) and numbers within each. */
export function pastFootballRoster(t: PastFootballTeam): LiveRosterPlayer[] {
  const order =
    "QB RB FB HB WR TE OL OT T OG G C LS DL DE DT NT EDGE LB OLB ILB MLB DB CB S FS SS K P PK".split(
      " ",
    );
  const at = (p: string) => (order.indexOf(p) + 1 || order.length + 1) as number;
  return [...t.roster]
    .sort((a, b) => at(a[3]) - at(b[3]) || Number(a[2] || 999) - Number(b[2] || 999))
    .map(([id, name, jersey, position, extra]) => ({
      id,
      name,
      position,
      ...(jersey ? { jersey } : {}),
      ...(extra ? { college: extra } : {}),
    }));
}

/** One team's past season, or null when there's none on file. */
export function usePastTeam<T extends PastFootballTeam | PastHoopsTeam | PastNhlTeam | PastMlbTeam>(
  league: PastTeamLeague,
  season: string | number,
  team: string,
  enabled: boolean,
) {
  const q = useQuery({
    queryKey: ["past-teams", league, String(season)],
    queryFn: async (): Promise<Record<string, T>> => {
      const res = await fetch(`/data/past-teams/${league}/${season}.json`);
      // no file: the site answers with its own page
      if (res.status === 404 || !/json/.test(res.headers.get("content-type") ?? "")) return {};
      if (!res.ok) throw new Error(`${league} ${season} teams: ${res.status}`);
      return (await res.json()) as Record<string, T>;
    },
    staleTime: Infinity,
    enabled,
    retry: 2,
  });
  return { team: q.data?.[team] ?? null, isLoading: enabled && q.isLoading };
}

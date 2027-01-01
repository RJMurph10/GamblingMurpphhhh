/**
 * Past MLB seasons for the team pages' season picker: every game's final score with the closing run
 * line, total and moneylines (SportsBookReview archive through 2021, six books' closing lines
 * 2022-2025; built by scripts/mlb/build-past-seasons.mjs). One file per season, loaded on demand.
 */
import type { MlbGame, MlbTeamRef } from "@/lib/mlb/mlb";

/** Past seasons with saved games, newest first. */
export const MLB_PAST_SEASONS = Array.from({ length: 16 }, (_, i) => String(2025 - i));
/** The last season whose players and rosters are on file (public/data/past-teams/mlb); ESPN has later ones. */
export const MLB_STATS_THROUGH = 2026;
/** Seasons whose saved lines stop before the season's end. */
export const MLB_LINES_NOTE: Record<string, string> = { "2025": "lines through Aug 16" };

type Row = [
  id: string,
  iso: string,
  away: string,
  home: string,
  awayScore: number,
  homeScore: number,
  homeRunLine: number | null,
  total: number | null,
  mlHome: number | null,
  mlAway: number | null,
  post: 0 | 1,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

/** A team as the page shows it: this season's entry (logo, name), or just its abbreviation. */
function teamRef(abbr: string, teams: Map<string, MlbTeamRef>): MlbTeamRef {
  return (
    teams.get(abbr) ?? { id: abbr, abbr, name: abbr, nickname: abbr, color: "#888888", logo: "" }
  );
}

export function pastMlbGame(r: Row, teams: Map<string, MlbTeamRef>): MlbGame {
  const [id, date, away, home, as, hs, spread, total, mlHome, mlAway, post] = r;
  return {
    id,
    date,
    status: "final",
    statusDetail: "Final",
    inning: 9,
    part: post ? "post" : "reg",
    away: { team: teamRef(away, teams), score: as },
    home: { team: teamRef(home, teams), score: hs },
    odds: { spread, total, mlHome, mlAway },
  };
}

/** Every game of a past season (empty when the season isn't saved). */
export async function loadPastMlbSeason(season: string, current: MlbGame[]): Promise<MlbGame[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  const teams = new Map<string, MlbTeamRef>();
  for (const g of current) {
    teams.set(g.home.team.abbr, g.home.team);
    teams.set(g.away.team.abbr, g.away.team);
  }
  return (await load()).default.map((r) => pastMlbGame(r, teams));
}

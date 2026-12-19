/**
 * Past NBA seasons for the team pages' season picker: each game's final score and the closing spread and
 * total (props-history nba-lines; built by scripts/nba/build-past-seasons.mjs). One file per season,
 * loaded on demand.
 */
import type { NbaGame, NbaSeasonPart, NbaTeamRef } from "@/lib/nba/nba";

/** "2026-27" for the season that ends in 2027. */
export const nbaSeasonLabel = (endYear: number) => `${endYear - 1}-${String(endYear).slice(2)}`;
/** The current season (ESPN, live) and the past seasons with saved games, newest first. */
export const NBA_CURRENT_SEASON = "2026-27";
export const NBA_PAST_SEASONS = ["2025-26", "2024-25", "2023-24", "2022-23"];

type Row = [
  espnId: string,
  iso: string,
  away: string,
  home: string,
  awayScore: number,
  homeScore: number,
  homeSpread: number | null,
  total: number | null,
  type: number,
  note: string | null,
  mlHome?: number | null,
  mlAway?: number | null,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

const PART: Record<number, NbaSeasonPart> = { 2: "reg", 3: "post", 5: "play-in" };

/** A team as the page shows it: the live team list's entry, or just its abbreviation and logo. */
function teamRef(abbr: string, teams: NbaTeamRef[]): NbaTeamRef {
  return (
    teams.find((t) => t.abbr === abbr) ?? {
      id: abbr,
      abbr,
      name: abbr,
      nickname: abbr,
      location: "",
      color: "#888888",
      logo: "",
    }
  );
}

export function pastNbaGame(r: Row, teams: NbaTeamRef[]): NbaGame {
  const [id, date, away, home, as, hs, spread, total, type, note, mlHome, mlAway] = r;
  return {
    id,
    date,
    status: "final",
    statusDetail: "Final",
    period: 4,
    clock: "",
    part: PART[type] ?? "reg",
    ...(note ? { note } : {}),
    away: { team: teamRef(away, teams), score: as, periods: [] },
    home: { team: teamRef(home, teams), score: hs, periods: [] },
    odds: { spread, total, mlHome: mlHome ?? null, mlAway: mlAway ?? null },
  };
}

/** Every game of a past season (empty when the season isn't saved). */
export async function loadPastNbaSeason(season: string, teams: NbaTeamRef[]): Promise<NbaGame[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  return (await load()).default.map((r) => pastNbaGame(r, teams));
}

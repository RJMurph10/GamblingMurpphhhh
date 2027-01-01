/**
 * Past NHL seasons for the team pages' season picker: every game's final score with the closing puck line,
 * total and moneylines (SportsBookReview's archive through 2021-22, ESPN's saved lines since; built by
 * scripts/nhl/build-past-seasons.py). One file per season, loaded on demand.
 */
import { canonAbbr, nhlLogoFor, type NhlGame, type NhlTeamRef } from "@/lib/nhl/nhl";

/** "2026-27" for the season that ends in 2027. */
const label = (end: number) => `${end - 1}-${String(end).slice(2)}`;
/** The season going on: a new one starts in September. */
export const nhlSeasonLabel = (iso: string | number) => {
  const d = new Date(iso);
  return label(d.getUTCFullYear() + (d.getUTCMonth() >= 8 ? 1 : 0));
};

/** Past seasons with saved games, newest first. */
export const NHL_PAST_SEASONS = Array.from({ length: 15 }, (_, i) => label(2026 - i));
/** Newer clubs: their first season (the Coyotes' seasons aren't Utah's). */
const FIRST: Record<string, string> = { UTAH: "2024-25", SEA: "2021-22", VGK: "2017-18" };
export const nhlPastSeasonsOf = (abbr: string) =>
  NHL_PAST_SEASONS.filter((s) => s >= (FIRST[canonAbbr(abbr)] ?? ""));
/** What the saved lines leave out. */
export const nhlLinesNote = (season: string) => (season < "2014-15" ? "no puck lines" : "");

type N = number | null;
type Row = [
  id: string,
  iso: string,
  away: string,
  home: string,
  awayScore: number,
  homeScore: number,
  overtime: 0 | 1,
  type: 2 | 3,
  venue: string,
  puckLine: N,
  total: N,
  mlHome: N,
  mlAway: N,
  plHome: N,
  plAway: N,
  over: N,
  under: N,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

function teamRef(abbr: string, teams: Map<string, NhlTeamRef>): NhlTeamRef {
  const gone = abbr === "ARI" ? "Coyotes" : abbr;
  return (
    teams.get(abbr) ?? {
      id: abbr,
      abbr,
      name: gone,
      nickname: gone,
      color: "#888888",
      logo: nhlLogoFor(abbr),
    }
  );
}

function pastNhlGame(r: Row, teams: Map<string, NhlTeamRef>): NhlGame {
  const [id, date, away, home, as, hs, ot, type, venue, spread, total, mlHome, mlAway] = r;
  return {
    id,
    date,
    status: "final",
    statusDetail: ot ? "Final/OT" : "Final",
    period: ot ? 4 : 3,
    clock: "",
    part: type === 3 ? "post" : "reg",
    ...(venue ? { venue } : {}),
    away: { team: teamRef(away, teams), score: as },
    home: { team: teamRef(home, teams), score: hs },
    odds: {
      spread,
      total,
      mlHome,
      mlAway,
      spreadOddsHome: r[13],
      spreadOddsAway: r[14],
      overOdds: r[15],
      underOdds: r[16],
    },
  };
}

/** Every game of a past season (empty when it isn't saved), its teams as this season's games show them. */
export async function loadPastNhlSeason(season: string, teams: NhlTeamRef[]): Promise<NhlGame[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  const byAbbr = new Map(teams.map((t) => [canonAbbr(t.abbr), t]));
  return (await load()).default.map((r) => pastNhlGame(r, byAbbr));
}

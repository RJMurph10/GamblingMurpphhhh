/**
 * Past WNBA seasons for the team pages' season picker: every game's final score with the closing spread
 * and total (ESPN's odds feed, props-history/wnba-lines; built by scripts/wnba/build-past-seasons.mjs).
 * One file per season, loaded on demand. Game ids are ESPN's, so past games link to their game pages.
 */
import type { WnbaGame, WnbaTeamRef } from "@/lib/wnba/wnba";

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
  neutral: 0 | 1,
  mlHome?: number | null,
  mlAway?: number | null,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

/** Past seasons with saved games, newest first. */
export const WNBA_PAST_SEASONS = Object.keys(files)
  .map((f) => f.match(/(\d{4})\.json$/)?.[1] ?? "")
  .filter(Boolean)
  .sort((a, b) => b.localeCompare(a));

function teamRef(abbr: string, teams: WnbaTeamRef[]): WnbaTeamRef {
  return (
    teams.find((t) => t.abbr === abbr) ?? {
      id: abbr,
      abbr,
      name: abbr,
      short: abbr,
      nickname: abbr,
      color: "#888888",
      logo: "",
      confId: "",
    }
  );
}

export function pastWnbaGame(r: Row, teams: WnbaTeamRef[]): WnbaGame {
  const [id, date, away, home, as, hs, spread, total, type, note, neutral, mlHome, mlAway] = r;
  const a = teamRef(away, teams);
  const h = teamRef(home, teams);
  return {
    id,
    date,
    status: "final",
    statusDetail: "Final",
    period: 4,
    clock: "",
    part: type === 3 ? "post" : "reg",
    neutral: !!neutral,
    conference: !!a.confId && a.confId === h.confId,
    ...(note ? { note } : {}),
    away: { team: a, score: as, periods: [] },
    home: { team: h, score: hs, periods: [] },
    odds: { spread, total, mlHome: mlHome ?? null, mlAway: mlAway ?? null },
  };
}

/** Every game of a past season (empty when the season isn't saved). */
export async function loadPastWnbaSeason(
  season: string,
  teams: WnbaTeamRef[],
): Promise<WnbaGame[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  return (await load()).default.map((r) => pastWnbaGame(r, teams));
}

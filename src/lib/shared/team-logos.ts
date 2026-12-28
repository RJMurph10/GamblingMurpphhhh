/**
 * Team logos by abbreviation, for the places that only have a pick's text ("LAC +7.5", "KC @ LAC").
 * The schedule hooks add their league's teams as they load; NFL teams are always known.
 */
import { registeredCollegeTeams, teamByAbbr, teamLogo } from "@/data/shared/teams";

export type LogoLeague =
  | "nfl"
  | "cfb"
  | "nba"
  | "nhl"
  | "mlb"
  | "wnba"
  | "cbb"
  | "wcbb"
  | "cbase"
  | "pll"
  | "clax"
  | "nll";
export interface LogoTeam {
  abbr: string;
  logo?: string;
  name?: string;
}

const known = new Map<string, LogoTeam>();
const key = (league: string, abbr: string) => `${league}|${abbr.toUpperCase()}`;

/** Adds the teams in a league's games. */
export function rememberLogos(
  league: LogoLeague,
  games: { away: { team: LogoTeam }; home: { team: LogoTeam } }[],
) {
  for (const g of games)
    for (const { team } of [g.away, g.home])
      if (team.abbr && team.logo) known.set(key(league, team.abbr), team);
}

/** Adds logos by team name, for past seasons whose schedules aren't loaded. A schedule's own logo wins. */
export function rememberNames(league: LogoLeague, logos: Record<string, string>) {
  for (const [name, logo] of Object.entries(logos))
    if (!known.has(key(league, name))) known.set(key(league, name), { abbr: name, logo });
}

const PRO = new Set(["nba", "nhl", "mlb", "wnba"]);
export function logoTeam(league: LogoLeague, abbr: string): LogoTeam | undefined {
  if (league === "nfl" || league === "cfb") {
    const t =
      league === "nfl"
        ? teamByAbbr(abbr)
        : registeredCollegeTeams().find((x) => x.abbr.toUpperCase() === abbr.toUpperCase());
    return t
      ? { abbr: t.abbr, logo: teamLogo(t), name: `${t.city} ${t.name}`.trim() }
      : known.get(key(league, abbr));
  }
  const t = known.get(key(league, abbr));
  if (t) return t;
  return PRO.has(league)
    ? { abbr, logo: `https://a.espncdn.com/i/teamlogos/${league}/500/${abbr.toLowerCase()}.png` }
    : undefined;
}

/** "KC @ LAC" as its two teams; null for anything else. */
export function splitMatchup(text: string): [away: string, at: string, home: string] | null {
  const m = /^(\S.*?)\s+(@|vs\.?)\s+(.*\S)$/i.exec(text);
  return m ? [m[1], m[2], m[3]] : null;
}
/** "LAC +7.5", "DET ML -155", "SEA team total over 21.5" as its team and the rest; null when there's no team (totals). */
export function splitPick(text: string): [team: string, rest: string] | null {
  const m = /^([A-Z][A-Z0-9&.'-]*)(?=\s|$)\s*(.*)$/.exec(text);
  return m && !/^(OVER|UNDER|ML|PK|O|U)$/.test(m[1]) ? [m[1], m[2]] : null;
}

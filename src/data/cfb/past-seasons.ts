/**
 * Past college football seasons for the team pages' season picker: each FBS game's final score and closing
 * spread, total and moneylines (research data; built by scripts/cfb/build-past-seasons.mjs). One file per
 * season, loaded on demand. Ranks come from that season's weekly polls (see college-polls.ts).
 */
import type { Game, TeamGameStats } from "@/data/shared/games";
import { teamById } from "@/data/shared/teams";
import { pollAt, type ApPoll } from "@/lib/shared/college-polls";

export const CFB_CURRENT_SEASON = 2026;
export const CFB_PAST_SEASONS = [
  2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013,
];

type Row = [
  espnId: string,
  week: number,
  kickoffIso: string,
  awayId: string,
  homeId: string,
  awayScore: number,
  homeScore: number,
  neutral: 0 | 1,
  homeSpread: number | null,
  total: number | null,
  moneylines: [number, number] | null,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

const zero = {} as TeamGameStats;

function spreadText(homeSpread: number | null, homeId: string, awayId: string): string {
  if (homeSpread == null) return "—";
  if (homeSpread === 0) return "PK";
  const fav = homeSpread < 0 ? teamById(homeId) : teamById(awayId);
  return `${fav?.abbr ?? "?"} -${Math.abs(homeSpread)}`;
}

/** Where each game was played: { gameId: [location, venue, note] } (cfb-history branch). */
export type CfbPlaces = Record<string, [string, string, string]>;

export function pastCfbGame(r: Row, polls?: ApPoll[], places?: CfbPlaces): Game {
  const [id, week, iso, awayRaw, homeRaw, as, hs, neutral, homeSpread, total, ml] = r;
  const away = `cfb-${awayRaw}`;
  const home = `cfb-${homeRaw}`;
  const d = new Date(iso);
  const poll = pollAt(polls, iso);
  const [location, venue, note] = places?.[id] ?? ["", "", ""];
  return {
    id: `espn-${id}`,
    week,
    kickoff: d.toLocaleString("en-US", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    }),
    kickoffIso: iso,
    date: d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "America/New_York",
    }),
    status: "final",
    venue: venue || (neutral ? "Neutral site" : ""),
    location,
    ...(note ? { note } : {}),
    awayTeamId: away,
    homeTeamId: home,
    awayRank: poll?.ranks[awayRaw],
    homeRank: poll?.ranks[homeRaw],
    quarters: { away: [as, 0, 0, 0], home: [hs, 0, 0, 0] },
    spread: spreadText(homeSpread, home, away),
    total: total ?? 0,
    drives: [],
    stats: { away: zero, home: zero },
    boxScore: [],
    ...(ml ? { odds: { homeMoneyline: ml[0], awayMoneyline: ml[1] } } : {}),
  };
}

/** One team's games in a past season (empty when the season isn't saved), with that season's ranks. */
export async function loadPastCfbTeamSeason(
  season: number,
  teamId: string,
  polls?: ApPoll[],
  places?: CfbPlaces,
): Promise<Game[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  const raw = teamId.replace(/^cfb-/, "");
  const mod = await load();
  return mod.default
    .filter((r) => r[3] === raw || r[4] === raw)
    .map((r) => pastCfbGame(r, polls, places));
}

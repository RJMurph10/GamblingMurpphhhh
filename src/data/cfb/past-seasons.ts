/**
 * Past college football seasons for the team pages' season picker: each FBS game's final score and closing
 * spread, total and moneylines (research data; built by scripts/cfb/build-past-seasons.mjs). One file per
 * season, loaded on demand. Ranks, bowls, the playoff and FCS opponents are added by
 * scripts/cfb/add-past-games.py.
 */
import type { Game, TeamGameStats } from "@/data/shared/games";
import { registerTeams, teamById } from "@/data/shared/teams";
import finalPolls from "./final-polls.json";
import pastConferences from "./past-conferences.json";
import { collegeLogo } from "@/lib/shared/college-logos";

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
  /** 0 = unranked. The AP's rank when it was played, or the CFP's once it's out. */
  awayRank?: number,
  homeRank?: number,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

/** A team's place in a past season's final AP poll (from the cfb-history branch), or undefined. */
export const finalCfbRank = (season: number, teamId: string): number | undefined =>
  (finalPolls as Record<string, Record<string, number>>)[season]?.[teamId.replace(/^cfb-/, "")];

const zero = {} as TeamGameStats;

function spreadText(homeSpread: number | null, homeId: string, awayId: string): string {
  if (homeSpread == null) return "—";
  if (homeSpread === 0) return "PK";
  const fav = homeSpread < 0 ? teamById(homeId) : teamById(awayId);
  return `${fav?.abbr ?? "?"} -${Math.abs(homeSpread)}`;
}

/** Where each game was played: { gameId: [location, venue, note] } (cfb-history branch). */
export type CfbPlaces = Record<string, [string, string, string]>;

export function pastCfbGame(r: Row, places?: CfbPlaces): Game {
  const [
    id,
    week,
    iso,
    awayRaw,
    homeRaw,
    as,
    hs,
    neutral,
    homeSpread,
    total,
    ml,
    awayRank,
    homeRank,
  ] = r;
  const away = `cfb-${awayRaw}`;
  const home = `cfb-${homeRaw}`;
  const d = new Date(iso);
  const [location, venue, note] = places?.[id] ?? ["", "", ""];
  return {
    // "cfb-" opens the college game page (an "espn-" id is looked up in the NFL's feed)
    id: `cfb-${id}`,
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
    awayRank: awayRank || undefined,
    homeRank: homeRank || undefined,
    quarters: { away: [as, 0, 0, 0], home: [hs, 0, 0, 0] },
    spread: spreadText(homeSpread, home, away),
    total: total ?? 0,
    drives: [],
    stats: { away: zero, home: zero },
    boxScore: [],
    ...(ml ? { odds: { homeMoneyline: ml[0], awayMoneyline: ml[1] } } : {}),
  };
}

/** FCS opponents aren't in the site's conferences: add the ones it doesn't know yet. */
function registerFcs(list: Record<string, string[]>) {
  registerTeams(
    Object.entries(list)
      .filter(([id]) => !teamById(`cfb-${id}`))
      .map(([id, [city, abbr, name, color]]) => ({
        id: `cfb-${id}`,
        espnId: id,
        league: "cfb" as const,
        abbr: abbr!,
        city: city!,
        name: name!,
        conference: "",
        division: "",
        color: color ? `#${color}` : "#8899aa",
        record: { w: 0, l: 0, t: 0 },
        pointsFor: 0,
        pointsAgainst: 0,
        logo: collegeLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`),
      })),
  );
}

/** A past game by its page id ("cfb-401…"), for when ESPN has nothing on it. */
export async function findPastCfbGame(gameId: string): Promise<Game | undefined> {
  const raw = gameId.replace(/^cfb-/, "");
  for (const season of CFB_PAST_SEASONS) {
    const row = (await files[`./seasons/${season}.json`]?.())?.default.find((r) => r[0] === raw);
    if (!row) continue;
    registerFcs((await import("./fcs-teams.json")).default as Record<string, string[]>);
    return pastCfbGame(row);
  }
  return undefined;
}

/** One team's games in a past season (empty when the season isn't saved). */
export async function loadPastCfbTeamSeason(
  season: number,
  teamId: string,
  places?: CfbPlaces,
): Promise<Game[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  const raw = teamId.replace(/^cfb-/, "");
  const [mod, fcs] = await Promise.all([load(), import("./fcs-teams.json")]);
  registerFcs(fcs.default as Record<string, string[]>);
  return mod.default.filter((r) => r[3] === raw || r[4] === raw).map((r) => pastCfbGame(r, places));
}

/** ESPN's conference ids, as the team pages name them ("" = an independent, or no logo or short name). */
const CONFERENCE: Record<string, string> = {
  "1": "ACC",
  "4": "Big 12",
  "5": "Big Ten",
  "8": "SEC",
  "9": "Pac-12",
  "12": "Conference USA",
  "15": "MAC",
  "16": "WAC",
  "17": "Mountain West",
  "20": "Big Sky",
  "21": "Missouri Valley Football",
  "26": "Ohio Valley",
  "29": "Southern",
  "30": "Southland",
  "37": "Sun Belt",
  "40": "Big South",
  "48": "CAA",
  "151": "American",
};

/**
 * The conference a school was in that season when it isn't today's (Oregon in the Pac-12 through 2023), or
 * undefined when it hasn't moved. An independent's name is "". From scripts/cfb/past-conferences.py.
 */
export function pastCfbConference(
  season: number,
  teamId: string,
): { id: string; name: string } | undefined {
  const spans = (pastConferences as unknown as Record<string, [number, number, string][]>)[
    teamId.replace(/^cfb-/, "")
  ];
  const id = spans?.find(([from, to]) => season >= from && season <= to)?.[2];
  return id ? { id, name: CONFERENCE[id] ?? "" } : undefined;
}

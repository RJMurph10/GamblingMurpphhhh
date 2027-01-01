/**
 * Past NFL seasons for the team pages' season picker: each game's final score and the closing spread and
 * total (nflverse; built by scripts/nfl/build-past-seasons.mjs). One file per season, loaded on demand.
 */
import type { Game, TeamGameStats } from "@/data/shared/games";
import { teamById } from "@/data/shared/teams";

/** The current season (ESPN, live) and the past seasons with saved games, newest first. */
export const NFL_CURRENT_SEASON = 2026;
export const NFL_PAST_SEASONS = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];

type Row = [
  espnId: string,
  week: number,
  kickoffIso: string,
  awayId: string,
  homeId: string,
  awayScore: number,
  homeScore: number,
  overtime: 0 | 1,
  homeSpread: number | null,
  total: number | null,
  type: string,
  stadium: string,
  /** Closing prices: home ML, away ML, home spread, away spread, over, under (null = none). */
  prices?: (number | null)[] | null,
];

const files = import.meta.glob<{ default: Row[] }>("./seasons/*.json");

const zero = {} as TeamGameStats;

/** "PHI -8.5" (the favorite and its number), "PK", or "—" when no line was saved. */
function spreadText(homeSpread: number | null, homeId: string, awayId: string): string {
  if (homeSpread == null) return "—";
  if (homeSpread === 0) return "PK";
  const fav = homeSpread < 0 ? teamById(homeId) : teamById(awayId);
  return `${fav?.abbr ?? "?"} -${Math.abs(homeSpread)}`;
}

/** Playoff rounds come after week 18 (17 before 2021); label them like the schedule does. */
const ROUND: Record<string, string> = {
  WC: "Wild Card",
  DIV: "Divisional",
  CON: "Conference",
  SB: "Super Bowl",
};

export function pastGame(r: Row): Game {
  const [id, week, iso, away, home, as, hs, ot, homeSpread, total, type, stadium, prices] = r;
  const px = (i: number) => (prices?.[i] == null ? undefined : (prices[i] as number));
  const pad = (s: number) => (ot ? [s, 0, 0, 0, 0] : [s, 0, 0, 0]);
  const d = new Date(iso);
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
    venue: stadium || ROUND[type] || "",
    location: ROUND[type] ?? "",
    awayTeamId: away,
    homeTeamId: home,
    quarters: { away: pad(as), home: pad(hs) },
    spread: spreadText(homeSpread, home, away),
    total: total ?? 0,
    drives: [],
    stats: { away: zero, home: zero },
    boxScore: [],
    playoffRound: type === "REG" ? undefined : (type as Game["playoffRound"]),
    ...(prices
      ? {
          odds: {
            homeMoneyline: px(0),
            awayMoneyline: px(1),
            homeSpreadOdds: px(2),
            awaySpreadOdds: px(3),
            overOdds: px(4),
            underOdds: px(5),
          },
        }
      : {}),
  };
}

/** Every game of a past season (empty when the season isn't saved). */
export async function loadPastNflSeason(season: number): Promise<Game[]> {
  const load = files[`./seasons/${season}.json`];
  if (!load) return [];
  const mod = await load();
  return mod.default.map(pastGame);
}

/** A past game by its page id ("espn-401…"), for when ESPN has nothing on it. */
export async function findPastNflGame(gameId: string): Promise<Game | undefined> {
  const raw = gameId.replace(/^espn-/, "");
  for (const load of Object.values(files)) {
    const row = (await load()).default.find((r) => r[0] === raw);
    if (row) return pastGame(row);
  }
  return undefined;
}

/**
 * College basketball futures (props-site futures/{m,w}.json, written every morning by scripts/bracket/futures.py;
 * the copy that ships with the site shows until that one loads).
 */
import { useQuery } from "@tanstack/react-query";
import saved from "@/data/shared/college-futures.json";
import { leagueKey, type BracketLeague } from "@/lib/shared/bracket";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/futures";

export const MARKETS = [
  { key: "field", label: "Make the tournament", short: "Tourney" },
  { key: "sweet16", label: "Make the Sweet 16", short: "Sweet 16" },
  { key: "finalFour", label: "Make the Final Four", short: "Final 4" },
  { key: "final", label: "Make the championship game", short: "Final" },
  { key: "champion", label: "Win it all", short: "Champ" },
] as const;
export type FuturesMarket = (typeof MARKETS)[number]["key"];

/** id, school, conference, wins, losses, rating, then the five chances in MARKETS order. */
type Row = [string, string, number, number, number, number, number, number, number, number, number];
export interface FuturesFile {
  season: number;
  /** Last day of games counted. */
  through: string;
  sims: number;
  /** The real field is in: no more simulated selection. */
  fieldSet: boolean;
  teams: Row[];
}
export interface CollegeFuture {
  id: string;
  name: string;
  record: string;
  chance: Record<FuturesMarket, number>;
}

export const readFutures = (file: FuturesFile): CollegeFuture[] =>
  file.teams.map(([id, name, , w, l, , ...p]) => ({
    id,
    name,
    record: `${w}-${l}`,
    chance: Object.fromEntries(MARKETS.map((m, i) => [m.key, p[i]!])) as CollegeFuture["chance"],
  }));

export const savedFutures = (league: BracketLeague) =>
  (saved as unknown as Record<string, FuturesFile>)[leagueKey(league)]!;

/** Whichever copy is newer: the daily one, or the one in the site when it already has the real field. */
export const newerFutures = (a: FuturesFile, b: FuturesFile | undefined) => {
  if (!b?.teams?.length) return a;
  if (a.fieldSet !== b.fieldSet && a.season === b.season) return a.fieldSet ? a : b;
  return b.through >= a.through ? b : a;
};

export function useCollegeFutures(league: BracketLeague): FuturesFile {
  const q = useQuery({
    queryKey: ["college-futures", league],
    queryFn: async (): Promise<FuturesFile> => {
      const r = await fetch(`${RAW}/${leagueKey(league)}.json`);
      if (!r.ok) throw new Error(`futures ${r.status}`);
      return r.json();
    },
    staleTime: 30 * 60_000,
    retry: 1,
  });
  return newerFutures(savedFutures(league), q.data);
}

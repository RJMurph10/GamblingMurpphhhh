/**
 * NBA 1st-quarter points, rebounds and assists: tracked picks at the first price we saw, with the last price before
 * tip-off beside it (props-site nba/quarters-<season>.json, written by scripts/nba/quarters/quarters.py).
 */
import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/lib/shared/fetch-json";

const RAW = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/nba";

export interface NbaQuarterPick {
  game: string;
  commence: string;
  away: string;
  home: string;
  id: string;
  name: string;
  team: string;
  stat: "Points" | "Rebounds" | "Assists";
  side: "over" | "under";
  line: number;
  price: number;
  /** The newest price at the same number: the last one before tip-off once the game starts. */
  last?: number;
  book: string;
  /** Priced on both sides (an over/under); otherwise an "X or more" bet. */
  both: boolean;
  chance: number;
  edge: number;
  got?: number;
  result?: "win" | "loss" | "void";
  units?: number;
}
/** Wins, losses, units: at the first price, and at the last. */
export type NbaQuarterRecord = Record<"first" | "last", [number, number, number]>;
export interface NbaQuarterFile {
  season: string;
  updated: string;
  record: { both: NbaQuarterRecord; one: NbaQuarterRecord };
  picks: NbaQuarterPick[];
}

/** The NBA season a date belongs to ("2026-27"): it turns over in September. */
export function nbaSeasonOf(now = new Date()): string {
  const y = now.getUTCFullYear() - (now.getUTCMonth() >= 8 ? 0 : 1);
  return `${y}-${String(y + 1).slice(2)}`;
}

/** Both kinds of bet together, at the first or the last price. */
export function quarterTotal(
  f: NbaQuarterFile | null | undefined,
  at: "first" | "last",
): [number, number, number] {
  const [a, b] = [f?.record.both[at] ?? [0, 0, 0], f?.record.one[at] ?? [0, 0, 0]];
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** "Over 5.5" for an over/under, "6 or more" for a one-sided bet. */
export const quarterBet = (p: Pick<NbaQuarterPick, "both" | "side" | "line">) =>
  p.both
    ? `${p.side === "over" ? "Over" : "Under"} ${p.line}`
    : p.side === "over"
      ? `${Math.ceil(p.line)} or more`
      : `Under ${p.line}`;

export function useNbaQuarters() {
  const season = nbaSeasonOf();
  return useQuery({
    queryKey: ["nba-quarter-model", season],
    queryFn: () => fetchJson<NbaQuarterFile>(`${RAW}/quarters-${season}.json`),
    staleTime: 10 * 60_000,
    retry: 1,
  });
}

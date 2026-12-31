/**
 * College football favorites of 35 or more: the 1st-half spread and the favorite's team total over (props-site
 * cfb/big-favorites.json, written by scripts/cfb/big-favorites.py from DraftKings' lines).
 */
import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/lib/shared/fetch-json";

const FILE =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/cfb/big-favorites.json";

export type BigFavoriteKind = "half" | "team";
export interface BigFavoritePick {
  game: number;
  season: number;
  date: string;
  kind: BigFavoriteKind;
  team: string;
  opponent: string;
  /** Full-game spread when picked. */
  spread: number;
  line: number;
  price: number;
  backtest?: boolean;
  score?: number[];
  result?: "win" | "loss" | "push";
  units?: number;
}
export interface BigFavoritesFile {
  updated: string;
  /** Kind → season → wins, losses, pushes, units. */
  record: Partial<Record<BigFavoriteKind, Record<string, [number, number, number, number]>>>;
  picks: BigFavoritePick[];
}

export const BIG_FAVORITE_BETS: Record<
  BigFavoriteKind,
  { rule: "cfb-big-half" | "cfb-big-team"; name: string }
> = {
  half: { rule: "cfb-big-half", name: "1st-half spread" },
  team: { rule: "cfb-big-team", name: "Team total over" },
};

/** "−24.5 in the 1st half", "over 52.5 points". */
export const bigFavoriteBet = (p: Pick<BigFavoritePick, "kind" | "line">) =>
  p.kind === "half" ? `${String(p.line).replace("-", "−")} 1st half` : `Over ${p.line} points`;

export const useBigFavorites = () =>
  useQuery({
    queryKey: ["cfb-big-favorites"],
    queryFn: () => fetchJson<BigFavoritesFile>(FILE),
    staleTime: 15 * 60_000,
    retry: 1,
  });

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .replace(/state/g, "st");
/** Action Network's name → ESPN's, where they differ. */
const ALIAS: Record<string, string> = {
  miamiflhurricanes: "miamihurricanes",
  northcarolinastwolfpack: "ncstwolfpack",
  appalachianstmountaineers: "appstmountaineers",
  samhoustonstbearkats: "samhoustonbearkats",
  umassminutemen: "massachusettsminutemen",
};

/** The site's team for a name in the file ("Penn State Nittany Lions"). */
export function bigFavoriteTeam<T extends { city: string; name: string }>(
  name: string,
  teams: T[],
): T | undefined {
  const k = plain(name);
  return teams.find((t) => {
    const full = plain(`${t.city} ${t.name}`);
    return full === k || full === ALIAS[k];
  });
}

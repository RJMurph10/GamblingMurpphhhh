/**
 * College football favorites of 35 or more: the 1st-half spread and the favorite's team total over (props-site
 * cfb/big-favorites.json, written by scripts/cfb/big-favorites.py from DraftKings' lines).
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Game } from "@/data/shared/games";
import { teamById } from "@/data/shared/teams";
import { daysOfBets } from "@/lib/shared/calendar";
import { fetchJson } from "@/lib/shared/fetch-json";
import { american, type GameBet } from "@/lib/shared/game-bets";
import { payout, tally, type Tally } from "@/lib/shared/model-tabs";
import { starsOf, TIER_RULES, type TierRuleId } from "@/lib/shared/star-tiers";
import type { TopBet } from "@/lib/shared/top-bets";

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
  atHome?: boolean;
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

/** Held back until the page has loaded: the server never has this file, and the first render must match it. */
export function useBigFavorites(enabled = true) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const q = useQuery({
    enabled,
    queryKey: ["cfb-big-favorites"],
    queryFn: () => fetchJson<BigFavoritesFile>(FILE),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  return { data: ready ? q.data : undefined, isLoading: !ready || q.isLoading };
}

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

/** Team totals this low have been the strongest of these bets. */
export const LOW_TOTAL = 46;
export const bigFavoriteRule = (p: Pick<BigFavoritePick, "kind" | "line">): TierRuleId =>
  p.kind === "half" ? "cfb-big-half" : p.line <= LOW_TOTAL ? "cfb-big-team-low" : "cfb-big-team";

export interface PlacedFavorite {
  p: BigFavoritePick;
  game: Game;
  side: "home" | "away";
  result: "win" | "loss" | "push" | null;
  units: number;
}

/** The result from the site's own score: at halftime for the 1st-half bet, at the final for the team total. */
function graded(p: BigFavoritePick, g: Game, side: "home" | "away") {
  if (p.result) return { result: p.result, units: p.units ?? 0 };
  const other = side === "home" ? "away" : "home";
  const mine = g.quarters[side];
  const theirs = g.quarters[other];
  const sum = (q: number[]) => q.reduce((a, b) => a + b, 0);
  let margin: number | null = null;
  if (p.kind === "half") {
    if (mine.length > 2 || (g.status === "final" && mine.length === 2))
      margin = sum(mine.slice(0, 2)) - sum(theirs.slice(0, 2)) + p.line;
  } else if (g.status === "final" && mine.length) margin = sum(mine) - p.line;
  if (margin === null || !Number.isFinite(margin)) return { result: null, units: 0 };
  const result = margin > 0 ? "win" : margin < 0 ? "loss" : "push";
  return {
    result: result as "win" | "loss" | "push",
    units: result === "win" ? payout(p.price) : result === "loss" ? -1 : 0,
  };
}

/** The picks posted before their games (never the backtest), each on its game. */
export function placeFavorites(
  file: BigFavoritesFile | null | undefined,
  games: Game[],
): PlacedFavorite[] {
  return (file?.picks ?? [])
    .filter((p) => !p.backtest)
    .flatMap((p) => {
      const side = p.atHome === false ? "away" : "home";
      const game = games.find((g) => {
        const team = teamById(side === "home" ? g.homeTeamId : g.awayTeamId);
        return (
          team &&
          Math.abs(Date.parse(g.kickoffIso ?? "") - Date.parse(p.date)) < 86_400_000 &&
          bigFavoriteTeam(p.team, [team])
        );
      });
      return game ? [{ p, game, side, ...graded(p, game, side) } as PlacedFavorite] : [];
    });
}

const minus = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "−"));
const why = (p: BigFavoritePick) =>
  `${Math.abs(p.spread)}-point favorite${bigFavoriteRule(p) === "cfb-big-team-low" ? ` · totals of ${LOW_TOTAL} or lower have done best` : ""}`;

/** For the day's top bets. */
export function bigFavoriteTop(placed: PlacedFavorite[]): TopBet[] {
  return placed.flatMap(({ p, game, side, result, units }): TopBet[] => {
    const away = teamById(game.awayTeamId)?.abbr ?? "";
    const home = teamById(game.homeTeamId)?.abbr ?? "";
    const team = side === "home" ? home : away;
    const rule = bigFavoriteRule(p);
    const stars = starsOf(rule);
    const id = game.id.replace(/^(espn|cfb)-/, "");
    const market = p.kind === "half" ? "half" : "total";
    if (!stars) return [];
    return [
      {
        key: `cfb|${id}|${market}|${side}`,
        league: "cfb",
        gameId: game.id,
        when: game.kickoffIso ?? p.date,
        away,
        home,
        team,
        text: p.kind === "half" ? `${minus(p.line)} 1st half` : `over ${p.line}`,
        price: p.price,
        book: "DraftKings",
        stars,
        rule,
        ruleName: TIER_RULES[rule].name,
        note: why(p),
        result,
        units,
        same: `cfb|${id}|${p.kind === "half" ? "half" : `total${team}`}`,
        side,
      },
    ];
  });
}

/** For the game's own page. */
export function bigFavoriteBets(placed: PlacedFavorite[], gameId: string): GameBet[] {
  return placed
    .filter((x) => x.game.id === gameId)
    .map(({ p, game, side, result }) => {
      const team = teamById(side === "home" ? game.homeTeamId : game.awayTeamId)?.abbr ?? "";
      const stars = starsOf(bigFavoriteRule(p));
      return {
        key: `big-${p.kind}`,
        stars,
        label: stars ? "Best bet" : "Tracked",
        text:
          p.kind === "half"
            ? `${team} 1st half ${minus(p.line)} (${american(p.price)})`
            : `${team} team total over ${p.line} (${american(p.price)})`,
        team,
        why: why(p),
        to: "/cfb/model",
        result,
      };
    });
}

/** The ★ picks' record this season, and by day, for the dashboard and the home page. */
export function favoriteRecord(placed: PlacedFavorite[]): {
  all: Tally;
  before: (t: number) => Tally;
  days: ReturnType<typeof daysOfBets>;
} {
  const mine = placed.filter((x) => starsOf(bigFavoriteRule(x.p)));
  const when = (x: PlacedFavorite) => x.game.kickoffIso ?? x.p.date;
  return {
    all: tally(mine),
    before: (t) => tally(mine.filter((x) => Date.parse(when(x)) < t)),
    days: daysOfBets(mine.map((x) => ({ when: when(x), result: x.result, units: x.units }))),
  };
}

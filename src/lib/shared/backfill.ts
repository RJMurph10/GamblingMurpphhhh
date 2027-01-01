/**
 * Finished games from before a rule's picks were posted: what today's rules would have picked, at the line and price
 * saved back then (research/backfill, props-site backfill/<league>.json). Always marked as backtests, and a pick
 * that really was posted wins over one of these.
 */
import type { GameBet } from "./game-bets";
import { propText } from "./game-bets";
import { propKey } from "./model-props";
import { TIER_RULES, trackedStars, type TierRule, type TierRuleId } from "./star-tiers";

export type BackfillLeague = "nfl" | "nba" | "nhl" | "wnba" | "mlb";
/** Game bets have no player and no `actual`. */
export type BackfillPick = [
  rule: string,
  player: string,
  team: string,
  market: string,
  side: string,
  line: number,
  price: number | null,
  actual: number | null,
  result: "win" | "loss" | "push",
  note: string,
];

const PAGE: Record<BackfillLeague, [props: string, games: string]> = {
  nfl: ["/model", "/model"],
  nba: ["/nba/props", "/nba/model"],
  nhl: ["/nhl/props", "/nhl/model"],
  wnba: ["/wnba/model", "/wnba/model"],
  mlb: ["/mlb/model", "/mlb/model"],
};
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "PK");

export function backfillBets(
  picks: BackfillPick[],
  league: BackfillLeague,
  have: GameBet[],
): GameBet[] {
  const props = new Set(
    have.flatMap((b) => (b.track ? [propKey(b.track.market, b.track.player)] : [])),
  );
  const games = new Set(have.filter((b) => !b.track).map((b) => b.key));
  return picks.flatMap(([id, player, team, market, side, line, price, actual, result, note]) => {
    if (player ? props.has(propKey(market, player)) : games.has(market)) return [];
    const rule = (TIER_RULES as Record<string, TierRule>)[id];
    if (!rule) return [];
    const stars = trackedStars(id as TierRuleId);
    const s = side as "over" | "under";
    return [
      {
        key: `bf-${id}-${player || market}`,
        stars,
        label: stars
          ? ("Best bet" as const)
          : id.startsWith("lead-")
            ? ("Prop lead" as const)
            : ("Tracked" as const),
        text: player
          ? propText({ player, side, line, market })
          : market === "total"
            ? `${side === "over" ? "Over" : "Under"} ${line}`
            : `${team} ${market === "moneyline" ? "ML" : signed(line)}`,
        // the saved lines these were worked out from are ESPN's DraftKings ones
        at: { books: ["DraftKings"], price },
        team: team || undefined,
        why: [rule.name, note].filter(Boolean).join(" · "),
        to: PAGE[league][player ? 0 : 1],
        result,
        backtest: true,
        actual: actual ?? undefined,
        ...(player
          ? { prop: { player, market, side: s }, track: { player, market, side: s, line } }
          : {}),
      },
    ];
  });
}

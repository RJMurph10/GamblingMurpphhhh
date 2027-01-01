/**
 * Past seasons' ★ bets, one file a year (public/data/past-bets/<year>.json): today's rules at the lines saved
 * then, the same bets the calendar's saved days add up (research/calendar). They give the calendar's Bet of the
 * day, Top 3 and Top 10 tabs their history, with every line and prop.
 */
import type { LinePick } from "./model-tabs";
import type { PropPick } from "./prop-picks";
import { easternDayOf } from "./home-dates";
import { rememberNames, type LogoLeague } from "./team-logos";
import { topFromLines, topFromProps, type TopBet } from "./top-bets";
import { starsOf, TIER_RULES, type TierRuleId } from "./star-tiers";

/** `rule` starts with "=" when it's a name without a record on file; stars 0 = the rule's own. */
export type PastRow = [
  league: LogoLeague,
  when: string,
  gameId: string,
  away: string,
  home: string,
  rule: string,
  market: string,
  side: "home" | "away" | "over" | "under",
  line: number,
  price: number | null,
  player: string | null,
  team: string | null,
  result: 1 | 0 | -1,
  units: number,
  stars: 0 | 1 | 2 | 3,
];
export interface PastBets {
  /** League → team name → logo. */
  logos: Partial<Record<LogoLeague, Record<string, string>>>;
  bets: PastRow[];
}

/** Rules being tracked live: their backtest is on the calendar (owner, Dec 28) but not among a day's top bets. */
const UNRANKED: ReadonlySet<string> = new Set<TierRuleId>(["nhl-both", "nhl-saves"]);

const RESULT = { "1": "win", "0": "push", "-1": "loss" } as const;

export function readPastBets(file: PastBets): TopBet[] {
  for (const [league, logos] of Object.entries(file.logos))
    rememberNames(league as LogoLeague, logos);
  return file.bets.flatMap((r) => {
    const [league, when, id, away, home, rule, market, side, line, price, player, team, v, units] =
      r;
    const known = rule in TIER_RULES;
    const both = {
      key: "",
      line,
      price,
      stars: known ? starsOf(rule as TierRuleId) : r[14] || 1,
      rule: known ? rule : undefined,
      ruleName: known ? undefined : rule.replace(/^=/, ""),
      result: RESULT[`${v}`],
      units,
      backtest: true,
    } as const;
    const list = player
      ? topFromProps(league, [
          {
            ...both,
            when,
            game: `${away} @ ${home}`,
            player,
            team: team ?? "",
            market,
            side: side as PropPick["side"],
            ...(when >= "2026-08" && league !== "cfb" ? { book: "DraftKings" } : {}),
          },
        ])
      : topFromLines(league, [
          {
            ...both,
            game: { id, when, away, home, status: "final" },
            market: market as LinePick["market"],
            side,
            every: false,
            priced: true,
          },
        ]);
    // the site has no page for most past games
    const off = UNRANKED.has(rule) ? ({ unranked: true } as const) : {};
    return list.map((b) => ({ ...b, gameId: "", ...off }));
  });
}

/** The exhibition-game rules' bets (public/data/past-bets/preseason.json), kept apart from the regular season. */
export const readPreseason = (file: PastBets): TopBet[] =>
  readPastBets(file).map((b) => ({ ...b, preseason: true }));

/** Extra bets without the ones a live season already counts. */
export function notLive(extra: TopBet[], live: TopBet[]): TopBet[] {
  const have = new Set(live.map((b) => b.key));
  return extra.filter((b) => !have.has(b.key));
}

/** Past bets and this season's: a league's live season replaces the file from its first day on. */
export function joinBets(past: TopBet[], live: TopBet[]): TopBet[] {
  const first = new Map<string, string>();
  for (const b of live) {
    const had = first.get(b.league);
    if (!had || b.when < had) first.set(b.league, b.when);
  }
  const from = new Map([...first].map(([l, when]) => [l, easternDayOf(when)]));
  return [
    ...past.filter((b) => {
      const start = from.get(b.league);
      return !start || easternDayOf(b.when) < start;
    }),
    ...live,
  ];
}

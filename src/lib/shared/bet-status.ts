/**
 * How a top bet stands while its game is on, and its result the moment the game ends (owner, Dec 28): covering or
 * behind, points or stats so far against the number, and the pace. Pure: live scores come from ESPN's scoreboards
 * and player numbers from the same live box score the Props tab uses.
 */
import { overUnderTone } from "./bet-progress";
import type { TodayGame } from "./live-leagues.server";
import type { LiveProps } from "./live-props.server";
import { propKey } from "./model-props";
import type { TopBet } from "./top-bets";

export interface BetStatus {
  state: "in" | "post";
  /** ESPN's clock: "8:12 - 2nd Half". */
  detail: string;
  away: number;
  home: number;
  /** "Covering by 4.5", "58 so far · on pace for 134". */
  text: string;
  tone: "good" | "bad" | "even";
  /** Totals and player props: how much of the number is used up, 0 to 1. */
  bar?: number;
}

/** The parts a saved bet keeps in its key and text, so lists saved before this existed work too. */
export function partsOf(b: TopBet): { market: string; side: string; line: number } {
  const bits = b.key.split("|");
  const n = /[+−-]?\d+(?:\.\d+)?/.exec(b.text)?.[0].replace("−", "-");
  return { market: bits[bits.length - 2], side: bits[bits.length - 1], line: Number(n ?? 0) };
}

const bare = (id: string) => id.replace(/^espn-/, "");

/** The bet's game on today's scoreboards: by id, else by both teams. */
export function gameOf(b: TopBet, games: TodayGame[]): TodayGame | undefined {
  const mine = games.filter((g) => g.league === b.league);
  const id = bare(b.gameId);
  return (
    (id ? mine.find((g) => g.id === id) : undefined) ??
    mine.find(
      (g) =>
        g.away.abbr === b.away &&
        g.home.abbr === b.home &&
        Math.abs(Date.parse(g.start) - Date.parse(b.when)) < 6 * 3_600_000,
    )
  );
}

/** [periods, minutes each]; baseball has no clock. */
const CLOCK: Record<string, [number, number]> = {
  nfl: [4, 15],
  cfb: [4, 15],
  nba: [4, 12],
  wnba: [4, 10],
  wcbb: [4, 10],
  cbb: [2, 20],
  nhl: [3, 20],
  pll: [4, 12],
  nll: [4, 15],
  clax: [4, 15],
};

/** Share of regulation played, or null (overtime, baseball, an unreadable clock). */
export function playedShare(league: string, detail: string): number | null {
  const c = CLOCK[league];
  if (!c || /ot\b|overtime|shootout/i.test(detail)) return null;
  if (/^half/i.test(detail.trim())) return 0.5;
  const period = Number(/(\d)(?:st|nd|rd|th)|q(\d)/i.exec(detail)?.slice(1).find(Boolean));
  if (!period || period > c[0]) return null;
  if (/\bend\b/i.test(detail)) return period / c[0];
  const t = /(\d{1,2}):(\d\d)/.exec(detail);
  const left = t ? Number(t[1]) + Number(t[2]) / 60 : /\d\.\d/.test(detail) ? 0 : null;
  if (left === null || left > c[1]) return null;
  return (period - left / c[1]) / c[0];
}

const num = (n: number) => String(Math.round(n * 10) / 10);
const paid = (price: number | null) => {
  const p = price ?? -110;
  return p > 0 ? p / 100 : 100 / -p;
};

/** What the bet is counted on right now. `value`: a total or stat so far; `margin`: above zero wins. */
function standing(b: TopBet, g: TodayGame, stats?: LiveProps["stats"]) {
  const { market, side, line } = partsOf(b);
  if (b.player) {
    const who = propKey("", b.player);
    const mine = (stats ?? []).filter((s) => propKey("", s[0]) === who);
    const v = mine.find((s) => s[1] === market)?.[2];
    return { kind: "count" as const, over: side === "over", line, value: v, seen: mine.length > 0 };
  }
  const { away, home } = g;
  // the scoreboard only has the full score: these are graded from the quarters (cfb/big-favorites.ts)
  if (market === "half") return null;
  if (away.score === null || home.score === null) return null;
  if (market === "total") {
    const team = side === "home" || side === "away";
    const value = team ? g[side as "home" | "away"].score! : away.score + home.score;
    return { kind: "count" as const, over: team || side === "over", line, value, seen: true };
  }
  const own = side === "home" ? home.score - away.score : away.score - home.score;
  return { kind: "side" as const, market, margin: own + (market === "spread" ? line : 0) };
}

/** null before the game, or when there's nothing to show yet. */
export function betStatus(
  b: TopBet,
  g: TodayGame | undefined,
  stats?: LiveProps["stats"],
): BetStatus | null {
  if (!g || g.state === "pre") return null;
  const base = {
    state: g.state,
    detail: g.detail,
    away: g.away.score ?? 0,
    home: g.home.score ?? 0,
  };
  const s = standing(b, g, stats);
  if (!s) return null;
  if (s.kind === "side") {
    const by = num(Math.abs(s.margin));
    const spread = s.market === "spread";
    const text =
      s.margin > 0
        ? `${spread ? "Covering" : "Up"} by ${by}`
        : s.margin < 0
          ? `${spread ? "Not covering, short" : "Down"} by ${by}`
          : spread
            ? "Right on the number"
            : "Tied";
    return { ...base, text, tone: s.margin > 0 ? "good" : s.margin < 0 ? "bad" : "even" };
  }
  if (typeof s.value !== "number")
    return {
      ...base,
      text: stats
        ? s.value === "dnp"
          ? "Hasn't played yet"
          : "No stats yet"
        : "Loading his stats…",
      tone: "even",
    };
  const { value, line, over } = s;
  const bar = line > 0 ? Math.max(0, Math.min(1, value / line)) : 1;
  const tone = overUnderTone(over, value, line, g.state === "post");
  if (value > line) return { ...base, bar, text: `${num(value)}, past the number`, tone };
  const share = g.state === "in" ? playedShare(b.league, g.detail) : null;
  // a pace off the first few minutes, or for a count of one or two, says nothing
  const pace = share !== null && share >= 0.2 && line >= 10 ? value / share : null;
  return {
    ...base,
    bar,
    text: `${num(value)} so far${pace === null ? "" : ` · on pace for ${Math.round(pace)}`}`,
    tone,
  };
}

/** A finished game's bet with its result; the picks file's own result always wins. */
export function finishBet(b: TopBet, g: TodayGame | undefined, stats?: LiveProps["stats"]): TopBet {
  // postponed and canceled games are filed as over too
  if (b.result || !g || g.state !== "post" || !/^final/i.test(g.detail)) return b;
  const s = standing(b, g, stats);
  if (!s) return b;
  let margin: number;
  if (s.kind === "side") margin = s.margin;
  else if (typeof s.value === "number") margin = s.over ? s.value - s.line : s.line - s.value;
  else {
    // not in a final box score: he didn't play. Football leaves out receivers with no targets, so that waits
    const football = b.league === "nfl" || b.league === "cfb";
    const out = s.value === "dnp" || (!!stats?.length && !s.seen && !football);
    return out ? { ...b, result: "void", units: 0 } : b;
  }
  const result = margin > 0 ? "win" : margin < 0 ? "loss" : "push";
  return { ...b, result, units: result === "win" ? paid(b.price) : result === "loss" ? -1 : 0 };
}

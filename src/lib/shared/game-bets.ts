/**
 * The picks shown under the score on every league's game page: ★ best bets first, then prop leads and tracked
 * picks, which aren't proven and never carry a ★. Each league maps its own picks to a GameBet here or beside
 * its model; src/components/shared/GameBestBets.tsx draws them.
 */
import { isStrongWind } from "@/lib/nfl/wind-stars";
import type { CbbModelUnder } from "@/lib/cbb/model-unders";
import { bookName } from "./best-lines";
import type { BookedAt } from "./books";
import { bookName as tagName } from "./where-to-bet";
import { LEADS, leadRecord, type LeadLeague, type LeadPick } from "./prop-leads";
import type { TrackedProp } from "./bet-progress";
import { liveRecord, type LivePick } from "./live-results";
import { modelPropStars, propKey, type ModelPropPick } from "./model-props";
import {
  reboundStars,
  starsOf,
  TIER_RULES,
  trackedStars,
  type StarCount,
  type TierRuleId,
} from "./star-tiers";
import {
  isBowl,
  type ModelView,
  type PostedUnder,
  type TrackedUnder,
  type UndersPick,
} from "@/lib/cfb/prop-unders";
import { isRebStrong, type RebSlatePick, type RebStarPick } from "@/lib/nba/nba-reb-stars";

export interface GameBet {
  key: string;
  /** 0 = not proven: a prop lead or a tracked pick. */
  stars: 0 | 1 | 2 | 3;
  label: "Best bet" | "Prop lead" | "Tracked";
  /** "Under 41.5", "IND +7.5", "Jayden Daniels under 4.5 carries". Never the price: that goes beside its book's logo. */
  text: string;
  /** The price it was posted at and the book; without it a game bet takes the page's own line (BetGame.odds). */
  at?: BookedAt;
  /** The team whose logo goes beside the bet. */
  team?: string;
  why: string;
  /** The page that explains the rule. */
  to: string;
  result: "win" | "loss" | "push" | "void" | null;
  /** Player props: so two rules on the same prop show once (mergeProps). */
  prop?: { player: string; market: string; side: "over" | "under" };
  /** Player props: what to follow in the box score while the game is on. */
  track?: TrackedProp;
  /** Worked out afterward by today's rules, not posted before the game. */
  backtest?: boolean;
  /** The final number, when the page has no box score to read it from. */
  actual?: number;
}

export const american = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

const order = (b: GameBet) => (b.stars ? 3 - b.stars : b.label === "Prop lead" ? 3 : 4);
export const sortBets = (bets: GameBet[]) => [...bets].sort((a, b) => order(a) - order(b));

/**
 * One line per player prop. Two rules on the same side share it, with both reasons; when they're on opposite
 * sides the stronger one wins. Equal strength on opposite sides shows neither.
 */
export function mergeProps(bets: GameBet[]): GameBet[] {
  const out: GameBet[] = [];
  const at = new Map<string, number>();
  const cancelled = new Set<string>();
  for (const b of sortBets(bets)) {
    // `track` too: some leagues' props only say what to follow in the box score
    const prop = b.prop ?? b.track;
    if (!prop) {
      out.push(b);
      continue;
    }
    const key = propKey(prop.market, prop.player);
    const i = at.get(key);
    if (i === undefined) {
      at.set(key, out.length);
      out.push(b);
      continue;
    }
    const kept = out[i];
    if ((kept.prop ?? kept.track)!.side === prop.side)
      out[i] = { ...kept, why: `${kept.why} · also: ${b.why}` };
    else if (kept.stars === b.stars) cancelled.add(kept.key);
  }
  return out.filter((b) => !cancelled.has(b.key));
}

const UNITS: Record<string, string> = {
  "Pass yds": "passing yards",
  "Pass TDs": "passing touchdowns",
  "Rec yds": "receiving yards",
  "Reb+Ast": "rebounds + assists",
  "FGs made": "field goals made",
  "Rush yds": "rushing yards",
  "Rush+Rec yds": "rushing + receiving yards",
  "Tackles+Ast": "tackles + assists",
};
export const propText = (p: { player: string; side: string; line: number; market: string }) =>
  `${p.player} ${p.side} ${p.line} ${UNITS[p.market] ?? p.market.toLowerCase()}`;
/** ESPN's prop lines are DraftKings'; a saved tag names the book where DraftKings had no price. */
const at = (price: number | null | undefined, tag?: string | null): BookedAt => ({
  books: [tag ? tagName(tag) : "DraftKings"],
  price: price ?? null,
});

/** Before the game: a posted pick whose line has moved out of range. (Every pick stops being live at the start.) */
function gone(p: { live: boolean; date: string; line: number }, what: string): string {
  if (p.live || !(Date.parse(p.date) > Date.now())) return "";
  return ` · now ${p.line}, no longer ${what}`;
}

/** A lead's stars now: none until it passes on live picks. */
export function leadStars(picks: LeadPick[], lead: string): StarCount {
  const id = `lead-${lead}`;
  if (!(id in TIER_RULES)) return 0;
  const r = leadRecord(picks.filter((p) => p.lead === lead));
  return trackedStars(id as TierRuleId, [r.wins + r.losses, r.units]);
}

/** Prop leads on one game. */
export function leadBets(picks: LeadPick[], league: LeadLeague, gameId: string): GameBet[] {
  return picks
    .filter((p) => p.league === league && p.id === gameId)
    .map((p) => {
      const stars = leadStars(picks, p.lead);
      return { p, stars, label: stars ? ("Best bet" as const) : ("Prop lead" as const) };
    })
    .map(({ p, stars, label }) => ({
      key: `lead-${p.lead}-${p.player}`,
      stars,
      label,
      text: propText(p),
      at: at(p.price, p.book),
      team: p.team,
      why: [LEADS.find((l) => l.key === p.lead)?.name, p.note].filter(Boolean).join(" · "),
      to: league === "nfl" ? "/model" : "/nba/props",
      result: p.result ?? null,
      prop: { player: p.player, market: p.market, side: p.side },
      track: { player: p.player, market: p.market, side: p.side, line: p.line },
    }));
}

/** From this day a quarterback whose average is under half his line counts as a backup. */
const BACKUP_FROM = "2026-12-29T22:00Z";

/** From this day a quarterback under in a bowl or playoff game is ★★ at most. */
const BOWL_FROM = "2026-12-30T12:00Z";

/**
 * Receptions and receiving yards are the weaker half of the college prop unders. A quarterback averaging under
 * half his line has mostly been a backup, so the average says less: ★★ at most. Those bets were up in 2024,
 * 2025 and 2026 (57-28, +17.6u) but there are only 85, short of the 100 that ★★★ needs.
 *
 * Bowls are capped the same way: the unders only broke even there (13-12, +0.3u) against 180-73 in the regular
 * season, before December 29, 2026. Picks posted earlier keep their stars.
 */
export const cfbPropStars = (
  market: string,
  p?: { avg: number; line: number; when: string },
): 0 | 1 | 2 | 3 => {
  if (/^rec/i.test(market)) return starsOf("cfb-prop-rec");
  const stars = starsOf("cfb-prop-pass");
  if (!p || stars <= 2) return stars;
  const backup = p.when >= BACKUP_FROM && p.avg < p.line / 2;
  const bowl = p.when >= BOWL_FROM && isBowl(p.when);
  return backup || bowl ? 2 : stars;
};

/** "projected 226, 66% under" */
export const modelNote = (m: Omit<ModelView, "pos">) =>
  `projected ${Math.round(m.proj * 10) / 10}, ${Math.round(m.under * 100)}% under`;

/** College basketball: the model's unders on one game (the same teams within 12 hours), tracked, no star. */
export function cbbModelBets(
  posted: CbbModelUnder[],
  g: { away: string; home: string; when: string },
): GameBet[] {
  const teams = [g.away, g.home].sort().join();
  return posted
    .filter(
      (p) =>
        p.game.split(" @ ").sort().join() === teams &&
        Math.abs(Date.parse(p.date) - Date.parse(g.when)) < 12 * 3_600_000,
    )
    .map((p) => ({
      key: `cbb-model-${p.market}-${p.player}`,
      stars: 0,
      label: "Tracked",
      text: propText({ ...p, side: "under", line: p.first.line }),
      at: { books: [bookName(p.first.book)], price: p.first.under },
      team: p.team,
      why: `Model: ${modelNote(p.model)}.`,
      to: "/cbb/model",
      result: p.result ?? null,
      actual: p.actual,
      track: { player: p.player, market: p.market, side: "under", line: p.first.line },
    }));
}

/** The projection model's own unders on one game: tracked, no star. */
export function cfbModelBets(posted: TrackedUnder[], gameId: string, have: GameBet[]): GameBet[] {
  const taken = new Set(
    have.map((b) => b.track && `${propKey("", b.track.player)}|${b.track.market}`),
  );
  return posted
    .filter((p) => p.id === gameId && !taken.has(`${propKey("", p.player)}|${p.market}`))
    .map((p) => ({
      key: `cfb-model-${p.market}-${p.player}`,
      stars: 0,
      label: "Tracked",
      text: propText({ ...p, side: "under", line: p.first.line }),
      at: at(p.first.under, p.first.book),
      team: p.team,
      why: `Model: ${modelNote(p.model)}${gone(p, "a pick")}`,
      to: "/cfb/model",
      result: p.result ?? null,
      actual: p.actual ?? undefined,
      track: { player: p.player, market: p.market, side: "under", line: p.first.line },
    }));
}

/** College football prop unders on one game, at the line and price first posted. */
export function cfbPropBets(posted: PostedUnder[], gameId: string): GameBet[] {
  return posted
    .filter((p) => p.id === gameId)
    .map((p) => ({
      key: `cfb-prop-${p.market}-${p.player}`,
      stars: cfbPropStars(p.market, { avg: p.avg, line: p.first.line, when: p.date }),
      label: "Best bet",
      text: propText({ ...p, side: "under", line: p.first.line }),
      at: at(p.first.under, p.first.book),
      team: p.team,
      why: `Averages ${p.avg} in ${p.games} games, 20%+ below the line${p.model ? `. Model: ${modelNote(p.model)}` : ""}${gone(p, "a pick")}`,
      to: "/cfb/model",
      result: p.result ?? null,
      actual: p.actual ?? undefined,
      track: { player: p.player, market: p.market, side: "under", line: p.first.line },
    }));
}

/** The same rule on finished games from before its picks were posted. */
export function cfbPastPropBets(
  picks: UndersPick[],
  posted: PostedUnder[],
  gameId: string,
): GameBet[] {
  const have = new Set(
    posted.filter((p) => p.id === gameId).map((p) => propKey(p.market, p.player)),
  );
  return picks
    .filter((p) => p[1] === gameId && !have.has(propKey(p[5], p[3])))
    .map(([when, , , player, team, market, line, price, avg, actual, result]) => ({
      key: `cfb-past-${market}-${player}`,
      stars: cfbPropStars(market, { avg, line, when }),
      label: "Best bet",
      text: propText({ player, side: "under", line, market }),
      team,
      why: `Averaged ${avg}, 20%+ below the line`,
      to: "/cfb/model",
      result,
      backtest: true,
      actual,
      track: { player, market, side: "under", line },
    }));
}

/** Model props on one game: ★ once proven, else tracked. */
export function modelPropBets(
  picks: ModelPropPick[],
  league: "nba" | "nhl",
  gameId: string,
): GameBet[] {
  return picks
    .filter((p) => p.id === gameId)
    .map((p) => ({ p, stars: modelPropStars(league, p) }))
    .map(({ p, stars }) => ({
      key: `prop-${p.market}-${propKey(p.id, p.player)}`,
      stars,
      label: stars ? "Best bet" : "Tracked",
      text: propText(p),
      at: at(p.price),
      team: p.team,
      why: `Projected ${p.proj.toFixed(1)} · ${(100 * p.edge).toFixed(1)} pts better than the price needs`,
      to: league === "nba" ? "/nba/props" : "/nhl/props",
      result: p.result ?? null,
      track: { player: p.player, market: p.market, side: p.side, line: p.line },
    }));
}

/**
 * ★ rebound unders on one game: the graded picks once it's over, today's slate before that. Players the newer
 * model says to skip are left out, and one it also picked shows once (`have`: that game's model prop keys).
 */
export function reboundBets(
  gameId: string,
  slate: RebSlatePick[],
  graded: RebStarPick[],
  against: ReadonlySet<string>,
  have: ReadonlySet<string>,
): GameBet[] {
  const skip = (player: string) =>
    against.has(propKey(gameId, player)) || have.has(`prop-Rebounds-${propKey(gameId, player)}`);
  const bet = (
    player: string,
    team: string,
    line: number,
    price: number | null,
    proj: number,
    when: string,
    result: GameBet["result"],
    gone = "",
  ): GameBet => ({
    key: `reb-${player}`,
    stars: reboundStars(isRebStrong(line, proj), when),
    label: "Best bet",
    text: propText({ player, side: "under", line, market: "Rebounds" }),
    at: when >= "2026-10" ? at(price) : undefined,
    team,
    why: `Projected ${proj.toFixed(1)}, 10%+ below the line${gone}`,
    to: "/nba/props",
    result,
    track: { player, market: "Rebounds", side: "under", line },
  });
  const done = graded.filter((p) => p[1] === gameId);
  if (done.length)
    return done
      .filter((p) => !skip(p[3]))
      .map((p) => bet(p[3], p[4], p[5], p[6], p[7], p[0], p[9]))
      .filter((b) => b.stars > 0);
  return slate
    .filter((p) => p.id === gameId && !skip(p.player))
    .map((p) =>
      bet(p.player, p.team, p.first.line, p.first.under, p.proj, p.date, null, gone(p, "a ★")),
    )
    .filter((b) => b.stars > 0);
}

/** Why a logged football or MLB pick is a ★, by its rule. */
const TAGS: Record<string, string> = {
  underdog: "Home underdog getting 7+",
  bounce: "Road team off a 28+ point loss",
  wind: "Under in 10+ mph wind",
  linc: "Calm night at the Linc: the over",
  rest: "Week 18: a playoff team rests its quarterback",
  "new-starter": "New home starter, day game after a night game",
  "wrigley-in": "Wind blowing in at Wrigley",
  "model-under": "Totals model likes the under",
};

/** MLB unders logged by their own rule (src/lib/mlb/spots.ts), by tag. */
export const MLB_SPOTS = {
  "new-starter": "mlb-new-starter",
  "wrigley-in": "mlb-wrigley",
  "model-under": "mlb-under",
} as const satisfies Record<string, TierRuleId>;
export const mlbSpotRule = (tag: string | undefined): TierRuleId | null =>
  MLB_SPOTS[tag as keyof typeof MLB_SPOTS] ?? null;

const loggedStars = (league: "nfl" | "nhl" | "mlb", p: LivePick) => {
  if (league === "mlb") return starsOf(mlbSpotRule(p.tag) ?? "mlb-under");
  // the note starts with the wind: "16 mph · rain"
  if (p.tag === "wind" && isStrongWind(parseFloat(p.note ?? "") || null, p.tip))
    return starsOf("nfl-wind-strong");
  const id = `nfl-${p.tag}`;
  return id in TIER_RULES ? starsOf(id as TierRuleId) : 1;
};

/** NHL picks logged to be tracked, by tag: the rule each belongs to. */
export const NHL_TRACKED = {
  rested: "nhl-rest",
  both: "nhl-both",
  "shots-total": "nhl-total",
} as const;
export type NhlTag = keyof typeof NHL_TRACKED;
export const isNhlTag = (t: string | undefined): t is NhlTag => !!t && t in NHL_TRACKED;
/** A tracked NHL rule's stars now: none until it's ahead on enough live picks. */
export function nhlTagStars(picks: LivePick[], tag: NhlTag): StarCount {
  const r = liveRecord(picks.filter((p) => p.tag === tag));
  return trackedStars(NHL_TRACKED[tag], [r.wins + r.losses, r.units]);
}

/**
 * The logged NHL picks that count as ★: a tracked rule's once it has earned its star. One moneyline a game, the
 * strongest rule's. The older 6+ points over the opening price (tag "star") was up in only 9 of 15 seasons, so it is
 * tracked like the Model page has it, and doesn't count.
 */
export function nhlCounted(picks: LivePick[]): LivePick[] {
  const on = new Set(
    (Object.keys(NHL_TRACKED) as NhlTag[]).filter((t) => nhlTagStars(picks, t) > 0),
  );
  const list = picks.filter((p) => isNhlTag(p.tag) && on.has(p.tag));
  const rank = (p: LivePick) => (p.tag === "both" ? 0 : p.tag === "rested" ? 2 : 1);
  const best = new Map<string, LivePick>();
  for (const p of list) {
    const id = `${p.id.split("-")[0]}|${p.market}`;
    const had = best.get(id);
    if (!had || rank(p) < rank(had)) best.set(id, p);
  }
  return [...best.values()];
}

/** NHL: the rested home team's stars now. None until it's ahead on enough live picks. */
export function restStars(picks: LivePick[]): StarCount {
  return nhlTagStars(picks, "rested");
}

/**
 * NHL: one moneyline a game, the strongest rule's: both models, then the older one alone, then rest. The rest rule on the
 * same team shares its line; on the other team it doesn't show.
 */
function oneMoneyline(list: LivePick[]): { p: LivePick; also: boolean }[] {
  const ml = list.filter((p) => p.market === "moneyline");
  const top =
    ml.find((p) => p.tag === "both") ?? ml.find((p) => p.tag !== "rested") ?? ml.find(Boolean);
  const rest = ml.find((p) => p.tag === "rested");
  return list
    .filter((p) => p === top || p.market !== "moneyline")
    .map((p) => ({ p, also: p === top && !!rest && rest !== top && rest.pick === top.pick }));
}
const REST_WHY = "Rested home team vs a team on a back-to-back";

/** The logged pick's best book and price, noted when it went out; else DraftKings', whose line it is. */
function loggedAt(p: LivePick, priced: boolean): BookedAt {
  const own = Number(p.pick.match(/[+\-−]?\d+(?:\.\d+)?$/)?.[0].replace("−", "-") ?? NaN);
  const s = p.shop;
  if (s && s.price !== null && (p.market === "moneyline" || s.line === own))
    return { books: [s.book], price: s.price };
  return { books: ["DraftKings"], price: priced ? (p.price ?? null) : null };
}

/** Picks from a league's live log on one game, at the line first posted. Dropped picks don't show. */
export function loggedBets(
  picks: LivePick[],
  league: "nfl" | "nhl" | "mlb",
  gameId: string,
): GameBet[] {
  const list = picks.filter(
    (p) =>
      (p.best || (league === "nhl" && isNhlTag(p.tag))) &&
      !p.dropped &&
      p.id.startsWith(`${gameId}-`),
  );
  const nhl = league === "nhl";
  const rest = nhl ? restStars(picks) : 0;
  return (nhl ? oneMoneyline(list) : list.map((p) => ({ p, also: false }))).map(({ p, also }) => {
    const byRest = nhl && p.tag === "rested";
    const own = nhl && isNhlTag(p.tag) ? nhlTagStars(picks, p.tag) : 0;
    const stars = nhl ? (Math.max(own, also ? rest : 0) as StarCount) : loggedStars(league, p);
    return {
      key: p.market,
      // NHL moneylines beat the opener in past seasons but aren't proven against DraftKings
      stars,
      label: stars ? "Best bet" : "Tracked",
      text: p.pick,
      at: loggedAt(p, nhl || league === "mlb"),
      team: p.market === "total" ? undefined : p.pick.split(" ")[0],
      why: [
        (p.tag && TAGS[p.tag]) ||
          (byRest
            ? REST_WHY
            : p.tag === "both"
              ? "Both models beat the opening price"
              : p.tag === "shots-total"
                ? `Shot model expects ${p.model?.toFixed(1)} goals`
                : nhl
                  ? "Model beats the opening price"
                  : "Model under at the opener"),
        also ? `also: ${REST_WHY.toLowerCase()}` : "",
        p.note,
        p.latest !== null && p.latest !== p.line && !p.result && p.market !== "moneyline"
          ? `line now ${p.market === "spread" && p.latest > 0 ? "+" : ""}${p.latest}`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      to: league === "nfl" ? "/model" : `/${league}/model`,
      result: p.result,
    };
  });
}

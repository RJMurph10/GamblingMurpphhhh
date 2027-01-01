/**
 * The model pages' Props tab: every player-prop pick a sport has (proven rules, prop leads and tracked ones), in
 * one shape and sorted into the sport's stat groups. Picks from before a rule went live are backtests.
 */
import { NEXT_MAN_UP_OUT, type NextManUpFile } from "@/lib/nfl/next-man-up";
import { isQbStar, QB_STAR_EDGE, type QbStarsFile } from "@/lib/nfl/qb-stars";
import { isTailored, type RushUndersFile } from "@/lib/nfl/rush-unders";
import { weatherText, type WeatherUndersFile } from "@/lib/nfl/weather-unders";
import { isRebStrong, type RebSlatePick, type RebStarPick } from "@/lib/nba/nba-reb-stars";
import {
  backing,
  modelChance,
  type Backing,
  type ModelUndersFile,
  type PropUndersFile,
} from "@/lib/cfb/prop-unders";
import type { BackfillPick } from "./backfill";
import { bookName as sportsbook } from "./best-lines";
import { cfbPropStars, leadStars, modelNote } from "./game-bets";
import type { CbbModelUndersFile } from "@/lib/cbb/model-unders";
import { bookName } from "./where-to-bet";
import { modelPropStars, propKey, type ModelPropPick } from "./model-props";
import { payout, tally, type GameRef, type LinePick, type Result, type Tally } from "./model-tabs";
import type { LeadLeague, LeadPick } from "./prop-leads";
import {
  starsLive,
  starsOf,
  TIER_RULES,
  trackedStars,
  type StarCount,
  type TierRuleId,
  reboundStars,
} from "./star-tiers";

export interface PropPick {
  key: string;
  /** ESPN's game id, when the file has it. */
  gameId?: string;
  when: string;
  /** "WSH @ MIN". */
  game: string;
  player: string;
  team: string;
  market: string;
  side: "over" | "under";
  line: number;
  price: number | null;
  /** The book the price was saved from, when we know it. */
  book?: string;
  stars: StarCount;
  rule?: string;
  ruleName?: string;
  note?: string;
  result: Result | "void" | null;
  units: number;
  actual?: number;
  backtest?: boolean;
  tracked?: boolean;
  /** The rule record it ranks by when a second model likes the same bet. */
  backing?: Backing;
  /** Orders bets under one rule that are otherwise equal, higher first (tieOrder). */
  order?: number;
}

export type PropSport = "football" | "basketball" | "hockey" | "baseball";
export interface PropGroup {
  id: string;
  name: string;
}
/** The tabs, in order, and which stat goes where (the first match wins, in `test` order). */
const GROUPS: Record<PropSport, { tabs: PropGroup[]; test: [string, RegExp][] }> = {
  football: {
    tabs: [
      { id: "passing", name: "Passing" },
      { id: "rushing", name: "Rushing" },
      { id: "receiving", name: "Receiving" },
      { id: "kicking", name: "Kicking" },
      { id: "defense", name: "Defense" },
    ],
    test: [
      ["passing", /pass|completion|interceptions thrown/i],
      ["defense", /tackle|sack|interception/i],
      ["rushing", /rush|carries/i],
      ["kicking", /\bfg|kick|field goal|extra point|\bxp/i],
      ["receiving", /rec|target/i],
    ],
  },
  basketball: {
    tabs: [
      { id: "points", name: "Points" },
      { id: "rebounds", name: "Rebounds" },
      { id: "assists", name: "Assists" },
      { id: "threes", name: "Threes" },
      { id: "defense", name: "Defense" },
      { id: "combos", name: "Combos" },
    ],
    test: [
      ["defense", /block|steal/i],
      ["combos", /\+/],
      ["threes", /3-?p|three/i],
      ["rebounds", /reb/i],
      ["assists", /ast|assist/i],
      ["points", /point|pts/i],
    ],
  },
  hockey: {
    tabs: [
      { id: "shots", name: "Shots" },
      { id: "scoring", name: "Scoring" },
      { id: "defense", name: "Defense" },
      { id: "goalies", name: "Goalies" },
    ],
    test: [
      ["goalies", /save|goals against/i],
      ["defense", /block|hits/i],
      ["shots", /shot/i],
      ["scoring", /goal|assist|point/i],
    ],
  },
  baseball: {
    tabs: [
      { id: "pitching", name: "Pitching" },
      { id: "hitting", name: "Hitting" },
    ],
    test: [
      ["pitching", /allowed|strikeout|pitch|outs|earned/i],
      ["hitting", /./],
    ],
  },
};
export const propGroups = (sport: PropSport) => GROUPS[sport].tabs;
export const groupOf = (sport: PropSport, market: string) =>
  GROUPS[sport].test.find(([, re]) => re.test(market))?.[0] ?? null;

const teamsOf = (game: string) =>
  game
    .split(/\s+(?:@|vs\.?)\s+/i)
    .map((t) => t.toUpperCase())
    .sort()
    .join(" ");
/** Fills in the game a pick is on: by id, else by its two teams within half a day. */
export function gameFinder(games: GameRef[]) {
  const byId = new Map(games.map((g) => [g.id.replace(/^espn-/, ""), g]));
  const byTeams = new Map<string, GameRef[]>();
  for (const g of games) {
    const k = teamsOf(`${g.away} @ ${g.home}`);
    byTeams.set(k, [...(byTeams.get(k) ?? []), g]);
  }
  return (p: { gameId?: string; game?: string; when?: string }): GameRef | undefined => {
    if (p.gameId) return byId.get(p.gameId.replace(/^espn-/, ""));
    const t = Date.parse(p.when ?? "");
    return byTeams
      .get(teamsOf(p.game ?? ""))
      ?.find((g) => Math.abs(Date.parse(g.when) - t) < 12 * 3_600_000);
  };
}

const HOUR = 3_600_000;
/**
 * Open picks at their game's start time now. The picks files keep the time a bet was posted with, so a game moved
 * for weather would close its bets at the old kickoff. Found by game id, or in football (where two teams
 * rarely meet twice) by the two teams within a week. Graded picks keep their time.
 */
export function retime(picks: PropPick[], games: GameRef[], football = false): PropPick[] {
  if (!games.length) return picks;
  const byId = new Map(games.map((g) => [g.id.replace(/^(espn|cfb)-/, ""), g]));
  const byTeams = new Map<string, GameRef[]>();
  if (football)
    for (const g of games) {
      const k = teamsOf(`${g.away} @ ${g.home}`);
      byTeams.set(k, [...(byTeams.get(k) ?? []), g]);
    }
  const gameOf = (p: PropPick) => {
    if (p.gameId) return byId.get(p.gameId.replace(/^(espn|cfb)-/, ""));
    const near = byTeams
      .get(teamsOf(p.game))
      ?.filter((g) => Math.abs(Date.parse(g.when) - Date.parse(p.when)) < 7 * 24 * HOUR);
    return near?.length === 1 ? near[0] : undefined;
  };
  let moved = false;
  const out = picks.map((p) => {
    if (p.result || p.backtest) return p;
    const when = gameOf(p)?.when;
    if (!when || !/^\d{4}-\d\d-\d\dT/.test(when) || Date.parse(when) === Date.parse(p.when))
      return p;
    moved = true;
    return { ...p, when };
  });
  return moved ? out : picks;
}

/** Games over for a while whose picks have no result yet: the grading jobs run a few times a day at most. */
export function unsettledGames(
  picks: PropPick[],
  find: ReturnType<typeof gameFinder>,
  now: number,
): string[] {
  const ids = new Set<string>();
  for (const p of picks) {
    const age = now - Date.parse(p.when);
    if (p.result || !(age > 2 * HOUR && age < 5 * 24 * HOUR)) continue;
    const id = (p.gameId || find(p)?.id || "").replace(/^espn-/, "");
    if (/^\d+$/.test(id)) ids.add(id);
  }
  // newest first isn't needed: a few games at most, unless a job has been down for days
  return [...ids].slice(0, 24);
}

/** A football box score leaves out a receiver nobody threw to, so the grading job gets this long to find his snaps. */
const FOOTBALL_WAIT = 12 * HOUR;
/** Past this nobody is still looking the game up. */
const GIVE_UP = 5 * 24 * HOUR;
/**
 * Gives finished games' picks their result from the final box score. Results already posted stay. A player who isn't
 * in the final box score didn't play, so the bet is void: nothing stays pending once its game is over.
 */
export function settlePicks(
  picks: PropPick[],
  find: ReturnType<typeof gameFinder>,
  boxes: Map<string, { state: string; stats: [string, string, number | "dnp"][] }>,
  now = 0,
  football = false,
): PropPick[] {
  if (!boxes.size && !now) return picks;
  const by = new Map<string, Map<string, number | "dnp">>();
  for (const [id, b] of boxes)
    if (b.state === "post" && b.stats.length)
      by.set(id, new Map(b.stats.map(([n, m, v]) => [`${propKey("", n)}|${m}`, v])));
  const players = new Map(
    [...by].map(([id, m]) => [id, new Set([...m.keys()].map((k) => k.split("|")[1]))]),
  );
  const gone = (p: PropPick): PropPick => ({ ...p, result: "void", units: 0 });
  return picks.map((p) => {
    if (p.result) return p;
    const age = now - Date.parse(p.when);
    if (age > GIVE_UP) return gone(p);
    const gid = (p.gameId || find(p)?.id || "").replace(/^espn-/, "");
    const box = by.get(gid);
    const v = box?.get(`${propKey("", p.player)}|${p.market}`);
    if (v === undefined) {
      const absent = box && !players.get(gid)!.has(propKey("", p.player).split("|")[1]);
      return absent && age > (football ? FOOTBALL_WAIT : 0) ? gone(p) : p;
    }
    if (v === "dnp") return gone(p);
    const result: Result =
      v === p.line ? "push" : v > p.line === (p.side === "over") ? "win" : "loss";
    const units = result === "win" ? payout(p.price ?? -110) : result === "loss" ? -1 : 0;
    return { ...p, result, actual: v, units };
  });
}

/** The day the QB overs and the NBA rebound unders went on the site; earlier games this season are a replay. */
const STARS_FROM = "2026-11-05";

type Draft = Omit<PropPick, "units" | "key"> & { key?: string };
/** ESPN's saved prop lines are DraftKings' from the 2026-27 seasons on; before that they came from several books. */
const dkBook = (when: string) => (when >= "2026-08" ? "DraftKings" : undefined);
function pick(d: Draft): PropPick {
  const units = d.result === "win" ? payout(d.price ?? -110) : d.result === "loss" ? -1 : 0;
  return {
    ...d,
    units,
    tracked: !d.stars,
    key: d.key ?? `${d.rule ?? d.ruleName}|${d.when}|${propKey(d.game, d.player)}|${d.market}`,
  };
}
/** A graded pick wins over the same player's upcoming row, which stays in the file until the next run. */
function firstOf(picks: PropPick[]): PropPick[] {
  const seen = new Set<string>();
  return picks.filter((p) => {
    const k = `${p.rule}|${teamsOf(p.game)}|${p.when.slice(0, 10)}|${propKey("", p.player)}|${p.market}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function leadPropPicks(picks: LeadPick[], league: LeadLeague): PropPick[] {
  const mine = picks.filter((p) => p.league === league);
  return mine.map((p) =>
    pick({
      gameId: p.id,
      when: p.date,
      game: p.game,
      player: p.player,
      team: p.team,
      market: p.market,
      side: p.side,
      line: p.line,
      price: p.price,
      book: bookName(p.book ?? "DraftKings"),
      stars: leadStars(mine, p.lead),
      rule: `lead-${p.lead}`,
      note: p.note || undefined,
      result: p.result ?? null,
      actual: p.actual,
    }),
  );
}

export function nflPropPicks(f: {
  qb?: QbStarsFile | null;
  weather?: WeatherUndersFile | null;
  rush?: RushUndersFile | null;
  next?: NextManUpFile | null;
}): PropPick[] {
  const live = (r: readonly number[] | undefined): [number, number] | undefined =>
    r ? [r[0] + r[1], r[3]] : undefined;
  const stars = {
    "nfl-weather-wr": starsLive("nfl-weather-wr", live(f.weather?.record?.wr.live)),
    "nfl-weather-qb": trackedStars("nfl-weather-qb", live(f.weather?.record?.qb.live)),
    "nfl-rush": trackedStars("nfl-rush", live(f.rush?.record?.strong.live)),
    "nfl-next-man": trackedStars("nfl-next-man", live(f.next?.record?.all.live)),
  };
  const out: PropPick[] = [];
  const add = (
    rule: string,
    s: StarCount,
    row: readonly [string, string, string, string, ...unknown[]],
    side: "over" | "under",
    market: string,
    line: number,
    price: number | null,
    rest: {
      result?: Result;
      actual?: number;
      note?: string;
      since?: string;
      ruleName?: string;
      order?: number;
    } = {},
  ) =>
    out.push(
      pick({
        when: row[0],
        game: row[1],
        player: row[2],
        team: row[3],
        market,
        side,
        line,
        price,
        book: dkBook(row[0]),
        stars: s,
        rule: rest.ruleName ? undefined : rule,
        ruleName: rest.ruleName,
        note: rest.note,
        result: rest.result ?? null,
        order: rest.order,
        actual: rest.actual,
        backtest: rest.since ? row[0].slice(0, 10) < rest.since : undefined,
      }),
    );
  const q = f.qb;
  // picks posted under the old 8% bar keep the ★ they had; today's rule wouldn't fill them in
  const qbStars = (edge: number, day: string): StarCount =>
    edge >= QB_STAR_EDGE ? starsOf("nfl-qb-over") : day < STARS_FROM ? 0 : 1;
  for (const p of q?.picks ?? [])
    add("nfl-qb-over", qbStars(p[6] / p[4] - 1, p[0]), p, "over", "Pass yds", p[4], p[5], {
      result: p[8],
      actual: p[7],
      note: `projected ${Math.round(p[6])}`,
      order: p[0] >= TIE_FROM ? p[6] / p[4] - 1 : undefined,
      since: STARS_FROM,
      ruleName:
        p[6] / p[4] - 1 >= QB_STAR_EDGE
          ? undefined
          : "QB passing yards over, old 8% rule (dropped)",
    });
  const starts = q?.rule.minStarts ?? 3;
  for (const u of q?.upcoming ?? [])
    if (isQbStar(u[0], u[7]) && (u[8] ?? starts) >= starts)
      add("nfl-qb-over", qbStars(u[7], u[0]), u, "over", "Pass yds", u[4], u[5], {
        note: `projected ${Math.round(u[6])}`,
        // the further the projection is over the line, the more these have won
        order: u[0] >= TIE_FROM ? u[7] : undefined,
      });
  const w = f.weather;
  const wx = (kind: "wr" | "qb") =>
    kind === "wr"
      ? (["nfl-weather-wr", "Rec yds"] as const)
      : (["nfl-weather-qb", "Pass yds"] as const);
  for (const p of w?.picks ?? []) {
    const [rule, market] = wx(p[4]);
    add(rule, stars[rule], p, "under", market, p[5], p[6], {
      result: p[8],
      actual: p[7],
      note: weatherText(p[9], w?.rule),
      since: w?.liveFrom,
    });
  }
  for (const u of w?.upcoming ?? []) {
    const [rule, market] = wx(u[4]);
    add(rule, stars[rule], u, "under", market, u[7] ?? u[5], u[6], {
      note: weatherText(u[8], w?.rule),
    });
  }
  for (const p of f.rush?.picks ?? [])
    if (isTailored(p[8]))
      add("nfl-rush", stars["nfl-rush"], p, "under", "Rush yds", p[4], p[5], {
        result: p[7],
        actual: p[6],
        since: f.rush?.liveFrom,
      });
  for (const u of f.rush?.upcoming ?? [])
    if (isTailored(u[7]))
      add("nfl-rush", stars["nfl-rush"], u, "under", "Rush yds", u[6] ?? u[4], u[5]);
  for (const p of f.next?.picks ?? [])
    add("nfl-next-man", stars["nfl-next-man"], p, "under", "Rec yds", p[6], p[7], {
      result: p[9],
      actual: p[8],
      note: `${p[4]} out`,
      since: f.next?.liveFrom,
    });
  for (const u of f.next?.upcoming ?? [])
    if (NEXT_MAN_UP_OUT.has(u[5]))
      add("nfl-next-man", stars["nfl-next-man"], u, "under", "Rec yds", u[7], u[8], {
        note: `${u[4]} ${u[5].toLowerCase()}`,
      });
  return firstOf(out);
}

/** From this game on a model's number for the single bet breaks ties; earlier days keep their order. */
const TIE_FROM = "2026-12-30T12:00Z";
/**
 * What picks best among equal bets, by replaying past days (research/props/ties.py, December 30, 2026): a player's own
 * chance for NBA rebounds and blocks. NHL blocked shots and every league's totals and spreads did no clearly better
 * than the start time, so they have none. NHL shots did (edge over the price): add them if they earn a star.
 */
const tieOrder = (p: ModelPropPick, league: "nba" | "nhl"): number | undefined =>
  league === "nba" && p.date >= TIE_FROM && /^(Rebounds|Blocks)$/.test(p.market)
    ? p.chance
    : undefined;
export function modelPropPicks(picks: ModelPropPick[], league: "nba" | "nhl"): PropPick[] {
  // saves unders are tracked: they turn into a ★ once the posted ones pass
  const saves = picks.filter(
    (p) => p.market === "Saves" && (p.result === "win" || p.result === "loss"),
  );
  const savesStars = trackedStars("nhl-saves", [
    saves.length,
    saves.reduce((t, p) => t + (p.result === "win" ? payout(p.price) : -1), 0),
  ]);
  return picks.map((p) => {
    const rule =
      league === "nhl"
        ? p.market === "Blocked shots"
          ? "nhl-blocks"
          : p.market === "Saves"
            ? "nhl-saves"
            : "nhl-shots"
        : p.stars === 2
          ? "nba-prop-strong"
          : p.stars === 1
            ? "nba-prop"
            : p.market === "Assists" && p.edge > 0.03
              ? "nba-prop-ast"
              : p.market === "Reb+Ast"
                ? "nba-prop-ra"
                : undefined;
    const last = `${p.worst > 0 ? "+" : "−"}${Math.abs(p.worst)}`;
    return pick({
      gameId: p.id,
      when: p.date,
      game: p.game,
      player: p.player,
      team: p.team,
      market: p.market,
      side: p.side,
      line: p.line,
      price: p.price,
      // every pick in this file is saved at DraftKings (scripts/model-props)
      book: "DraftKings",
      stars: rule === "nhl-saves" ? savesStars : modelPropStars(league, p),
      rule,
      ruleName: rule ? undefined : `${p.market} under, tracked`,
      note:
        league === "nba" && !p.result
          ? `projected ${p.proj.toFixed(1)} · pass below ${p.line} or past ${last}`
          : `projected ${p.proj.toFixed(1)}`,
      order: tieOrder(p, league),
      result: p.result ?? null,
      actual: p.actual,
    });
  });
}

/** ★ NBA rebound unders. `against`: game|player keys the newer model says to skip. */
export function reboundPicks(
  graded: RebStarPick[],
  slate: RebSlatePick[],
  against: ReadonlySet<string>,
): PropPick[] {
  const rule = (line: number, proj: number): TierRuleId =>
    isRebStrong(line, proj) ? "nba-reb-strong" : "nba-reb";
  const done = new Set(graded.map((p) => propKey(p[1], p[3])));
  return [
    ...graded
      .filter((p) => !against.has(propKey(p[1], p[3])))
      .map((p) =>
        pick({
          gameId: p[1],
          when: p[0],
          game: p[2],
          player: p[3],
          team: p[4],
          market: "Rebounds",
          side: "under",
          line: p[5],
          price: p[6],
          book: dkBook(p[0]),
          stars: reboundStars(isRebStrong(p[5], p[7]), p[0]),
          rule: rule(p[5], p[7]),
          note: `projected ${p[7].toFixed(1)}`,
          result: p[9],
          actual: p[8],
          backtest: p[0].slice(0, 10) < STARS_FROM,
        }),
      ),
    ...slate
      .filter((p) => !done.has(propKey(p.id, p.player)) && !against.has(propKey(p.id, p.player)))
      .map((p) =>
        pick({
          gameId: p.id,
          when: p.date,
          game: p.game,
          player: p.player,
          team: p.team,
          market: "Rebounds",
          side: "under",
          line: p.first.line,
          price: p.first.under,
          book: "DraftKings",
          stars: reboundStars(isRebStrong(p.first.line, p.proj), p.date),
          rule: rule(p.first.line, p.proj),
          note: `projected ${p.proj.toFixed(1)}`,
          result: null,
        }),
      ),
  ];
}

/** College basketball: the projection model's unders, tracked without a star. */
export function cbbPropPicks(f: CbbModelUndersFile): PropPick[] {
  return f.posted.map((p) =>
    pick({
      gameId: p.id,
      when: p.date,
      game: p.game,
      player: p.player,
      team: p.team,
      market: p.market,
      side: "under",
      line: p.first.line,
      price: p.first.under,
      book: sportsbook(p.first.book),
      stars: 0,
      ruleName: "Projection model under, tracked",
      note: modelNote(p.model),
      result: p.result ?? null,
      actual: p.actual,
    }),
  );
}

export function cfbPropPicks(f: PropUndersFile, model?: ModelUndersFile | null): PropPick[] {
  const rule = (market: string) => (/^rec/i.test(market) ? "cfb-prop-rec" : "cfb-prop-pass");
  const have = new Set(f.posted.map((p) => `${propKey(p.id, p.player)}|${p.market}`));
  return [
    ...f.posted.map((p) =>
      pick({
        gameId: p.id,
        when: p.date,
        game: p.game,
        player: p.player,
        team: p.team,
        market: p.market,
        side: "under",
        line: p.first.line,
        price: p.first.under,
        book: p.first.book ? bookName(p.first.book) : "DraftKings",
        stars: cfbPropStars(p.market, { avg: p.avg, line: p.first.line, when: p.date }),
        rule: rule(p.market),
        note: [`averages ${p.avg}`, p.model ? modelNote(p.model) : ""].filter(Boolean).join(" · "),
        ...(backing(p) ? { backing: backing(p) } : {}),
        order: modelChance(p),
        result: p.result ?? null,
        actual: p.actual ?? undefined,
      }),
    ),
    ...(model?.posted ?? [])
      .filter((p) => !have.has(`${propKey(p.id, p.player)}|${p.market}`))
      .map((p) =>
        pick({
          gameId: p.id,
          when: p.date,
          game: p.game,
          player: p.player,
          team: p.team,
          market: p.market,
          side: "under",
          line: p.first.line,
          price: p.first.under,
          book: p.first.book ? bookName(p.first.book) : "DraftKings",
          stars: 0,
          ruleName: "Projection model under, tracked",
          note: modelNote(p.model),
          result: p.result ?? null,
          actual: p.actual ?? undefined,
        }),
      ),
    ...f.picks
      .filter((p) => !have.has(`${propKey(p[1], p[3])}|${p[5]}`))
      .map((p) =>
        pick({
          gameId: p[1],
          when: p[0],
          game: p[2],
          player: p[3],
          team: p[4],
          market: p[5],
          side: "under",
          line: p[6],
          price: p[7],
          stars: cfbPropStars(p[5], { avg: p[8], line: p[6], when: p[0] }),
          rule: rule(p[5]),
          note: `averaged ${p[8]}`,
          result: p[10],
          actual: p[9],
          backtest: true,
        }),
      ),
  ];
}

/** The season's backfilled prop picks, leaving out any that were really posted (`have`). */
export function backfillPropPicks(
  games: Record<string, BackfillPick[]>,
  find: (p: { gameId?: string }) => GameRef | undefined,
  have: PropPick[],
): PropPick[] {
  const posted = new Set(
    have.flatMap((p) => {
      const id = p.gameId ?? find({ ...p })?.id.replace(/^espn-/, "");
      return id ? [`${propKey(id, p.player)}|${p.market}`] : [];
    }),
  );
  return Object.entries(games).flatMap(([id, picks]) => {
    const g = find({ gameId: id });
    if (!g) return [];
    return picks
      .filter((p) => p[1] && p[0] in TIER_RULES && !posted.has(`${propKey(id, p[1])}|${p[3]}`))
      .map(([rule, player, team, market, side, line, price, actual, result, note]) =>
        pick({
          gameId: id,
          when: g.when,
          game: `${g.away} @ ${g.home}`,
          player,
          team,
          market,
          side: side as "over" | "under",
          line,
          price,
          stars: trackedStars(rule as TierRuleId),
          rule,
          note: note ? note[0].toLowerCase() + note.slice(1) : undefined,
          result,
          actual: actual ?? undefined,
          backtest: true,
        }),
      );
  });
}

/** Backfilled picks on the game itself (the WNBA losing-streak spread), for the Lines tab. */
export function backfillLinePicks(
  games: Record<string, BackfillPick[]>,
  find: (p: { gameId?: string }) => GameRef | undefined,
  rules: string[],
): LinePick[] {
  return Object.entries(games).flatMap(([id, picks]) => {
    const g = find({ gameId: id });
    if (!g) return [];
    return picks
      .filter((p) => !p[1] && rules.includes(p[0]))
      .map(([rule, , team, market, side, line, price, , result]) => ({
        key: `bf-${id}-${rule}`,
        game: g,
        market: market === "total" ? ("total" as const) : ("spread" as const),
        side:
          market === "total"
            ? (side as "over" | "under")
            : team === g.home
              ? ("home" as const)
              : ("away" as const),
        line,
        price,
        stars: trackedStars(rule as TierRuleId),
        rule,
        every: false,
        result,
        units: result === "win" ? payout(price ?? -110) : result === "loss" ? -1 : 0,
        priced: true,
        backtest: true,
      }));
  });
}

const betKey = (p: PropPick) =>
  `${p.when.slice(0, 13)}|${propKey("", p.player)}|${p.market}|${p.side}`;
/**
 * One row a bet: when two rules pick the same prop it shows once, with both reasons. A posted pick comes
 * before a backtest, then the one with more stars.
 */
export function mergePropPicks(picks: PropPick[]): PropPick[] {
  const by = new Map<string, PropPick[]>();
  for (const p of picks) by.set(betKey(p), [...(by.get(betKey(p)) ?? []), p]);
  return [...by.values()].map((same) => {
    if (same.length === 1) return same[0];
    const [main] = [...same].sort(
      (a, b) =>
        Number(!!a.backtest) - Number(!!b.backtest) ||
        Number(b.result === "win" || b.result === "loss") -
          Number(a.result === "win" || a.result === "loss") ||
        b.stars - a.stars,
    );
    const notes = [main, ...same].flatMap((p) => (p.note ? [p.note] : []));
    return { ...main, note: [...new Set(notes)].join(" · ") || undefined };
  });
}
/** One side of a prop for the lists: when two rules disagree, the one with more stars. Give it merged picks. */
export function oneSideAProp(picks: PropPick[]): PropPick[] {
  const by = new Map<string, PropPick>();
  const rank = (p: PropPick) => p.stars * 2 + (p.backtest ? 0 : 1);
  for (const p of picks) {
    const key = `${p.when.slice(0, 13)}|${propKey("", p.player)}|${p.market}`;
    const had = by.get(key);
    if (!had || rank(p) > rank(had)) by.set(key, p);
  }
  // the same side at another line is another bet, so only the other side goes
  return picks.filter(
    (p) => by.get(`${p.when.slice(0, 13)}|${propKey("", p.player)}|${p.market}`)!.side === p.side,
  );
}
/** A record that counts each bet once. */
export function propTally(picks: PropPick[]): Tally {
  return tally(mergePropPicks(picks.filter((p) => p.result && p.result !== "void")));
}

/** What the graded picks have in common: overs and unders, home and road players. */
export function propsInCommon(picks: PropPick[]): { name: string; t: Tally }[] {
  const away = (p: PropPick) => p.game.split(/\s+@\s+/)[0]?.toUpperCase() === p.team.toUpperCase();
  const at = (p: PropPick) => / @ /.test(p.game);
  const kinds: [string, (p: PropPick) => boolean][] = [
    ["Overs", (p) => p.side === "over"],
    ["Unders", (p) => p.side === "under"],
    ["Home players", (p) => at(p) && !away(p)],
    ["Road players", (p) => at(p) && away(p)],
  ];
  const markets = [...new Set(picks.map((p) => p.market))];
  if (markets.length > 1) for (const m of markets) kinds.push([m, (p) => p.market === m]);
  return kinds
    .map(([name, test]) => ({ name, t: propTally(picks.filter(test)) }))
    .filter((x) => x.t.w + x.t.l > 0);
}

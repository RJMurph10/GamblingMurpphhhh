/**
 * Why the NFL and NBA picks won and lost. Every graded pick gets one main reason from what happened in the game, wins and losses
 * by the same yardstick, and is checked against what was known before it. A pregame factor that splits wins from
 * losses isn't acted on: it goes on trial, and only picks made after that day count (50 of them). Past picks and
 * rules never change here; a trial that passes waits for the owner.
 *
 *   node scripts/review/review.mjs --site props-site
 *   in   saved picks (nba/, nfl/, leads/, picks/), nba/box-<season>.json (minutes), nflverse games and snap counts,
 *        the site's NBA schedule. No odds requests.
 *   out  review/report.json (the page), review/live.json (live record by rule, for the stars), review/trials.json
 *
 * How often a "reason" lasts (research/roi/review_loop.md): splits this strong are rare, and some are gone in the
 * next 50 bets. That's why nothing changes without a trial.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { norm, parseCsv } from "../line-history/prop-leads.mjs";

/** The day today's rules were set: from here the ★ rebound and QB rules' picks are live. */
export const RULES_FROM = "2026-12-27T10:00Z";
export const TRIAL_BETS = 50;
const MIN_SIDE = 25;
const MIN_GAP = 2; // z-score between the two sides
const DAY = 86_400_000;
const VERSE = "https://github.com/nflverse/nflverse-data/releases/download";
const TEAM = { WSH: "WAS", LAR: "LA", JAC: "JAX" };
const nfl = (t) => TEAM[t] ?? t;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
export const payout = (price) => (price > 0 ? price / 100 : 100 / -(price || -110));
export const unitsOf = (p) => (p.result === "win" ? payout(p.price) : p.result === "loss" ? -1 : 0);

const read = (f, d = null) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
const decided = (p) => p.result === "win" || p.result === "loss";

/* ------------------------------------------------ Picks ------------------------------------------------ */

const prop = (
  league,
  rule,
  date,
  game,
  player,
  team,
  market,
  side,
  line,
  price,
  act,
  result,
  more,
) => ({
  league,
  rule,
  date,
  game,
  player,
  team,
  market,
  side,
  line,
  price: price ?? -110,
  act,
  result,
  ...more,
});

/** Every graded NBA and NFL pick of the season, with the star rule it belongs to (star-tiers.ts ids). */
export function collect(f) {
  const out = [];
  for (const [date, id, game, player, team, line, price, proj, act, result] of f.reb?.picks ?? []) {
    const strong = line === 4.5 || line === 5.5 || proj <= 0.7 * line;
    const rule = strong ? "nba-reb-strong" : "nba-reb";
    out.push(
      prop("nba", rule, date, game, player, team, "Rebounds", "under", line, price, act, result, {
        id,
        proj,
        live: date >= RULES_FROM,
      }),
    );
  }
  for (const p of f.model?.picks ?? [])
    if (p.stars || p.market === "Reb+Ast" || (p.market === "Assists" && p.edge > 0.03))
      out.push(
        prop(
          "nba",
          p.market === "Reb+Ast"
            ? "nba-prop-ra"
            : p.market === "Assists"
              ? "nba-prop-ast"
              : p.stars >= 2
                ? "nba-prop-strong"
                : "nba-prop",
          p.date,
          p.game,
          p.player,
          p.team,
          p.market,
          p.side,
          p.line,
          p.price,
          p.actual,
          p.result,
          { id: p.id, proj: p.proj, live: true },
        ),
      );
  for (const p of f.leads?.picks ?? [])
    out.push(
      prop(
        p.league,
        `lead-${p.lead}`,
        p.date,
        p.game,
        p.player,
        p.team,
        p.market,
        p.side,
        p.line,
        p.price,
        p.actual,
        p.result,
        { id: p.id, live: true },
      ),
    );
  for (const [date, game, player, team, line, price, proj, act, result] of f.qb?.picks ?? [])
    if (proj / line - 1 >= 0.12)
      out.push(
        prop(
          "nfl",
          "nfl-qb-over",
          date,
          game,
          player,
          team,
          "Pass yds",
          "over",
          line,
          price,
          act,
          result,
          {
            proj,
            live: date >= RULES_FROM,
          },
        ),
      );
  for (const p of f.weather?.picks ?? []) {
    const [date, game, player, team, kind, line, price, act, result] = p;
    const [rule, market] =
      kind === "wr" ? ["nfl-weather-wr", "Rec yds"] : ["nfl-weather-qb", "Pass yds"];
    const live = date.slice(0, 10) >= f.weather.liveFrom;
    out.push(
      prop("nfl", rule, date, game, player, team, market, "under", line, price, act, result, {
        live,
      }),
    );
  }
  for (const p of f.rush?.picks ?? []) {
    const [date, game, player, team, line, price, act, result, why] = p;
    if (!(why ?? []).includes("price")) continue;
    const live = date.slice(0, 10) >= f.rush.liveFrom;
    out.push(
      prop(
        "nfl",
        "nfl-rush",
        date,
        game,
        player,
        team,
        "Rush yds",
        "under",
        line,
        price,
        act,
        result,
        { live },
      ),
    );
  }
  for (const p of f.next?.picks ?? []) {
    const [date, game, player, team, , , line, price, act, result] = p;
    const live = date.slice(0, 10) >= f.next.liveFrom;
    out.push(
      prop(
        "nfl",
        "nfl-next-man",
        date,
        game,
        player,
        team,
        "Rec yds",
        "under",
        line,
        price,
        act,
        result,
        { live },
      ),
    );
  }
  // game bets, at the line first posted
  const logged = (league, picks, ruleOf) => {
    for (const p of picks ?? []) {
      const rule = p.best && !p.dropped ? ruleOf(p) : null;
      if (!rule || !p.score) continue;
      out.push({
        league,
        rule,
        id: p.id.split("-")[0],
        date: p.tip,
        game: p.game,
        market: p.market,
        side:
          p.market === "total" ? (/^over/i.test(p.pick) ? "over" : "under") : p.pick.split(" ")[0],
        pick: p.pick,
        line: p.line,
        price: p.price ?? -110,
        clv: p.clv,
        score: p.score,
        result: p.result,
        live: true,
      });
    }
  };
  logged("nba", f.nbaLog?.picks, (p) =>
    p.market === "total" && p.tag === "star" ? "nba-total" : null,
  );
  const windy = (p) => parseFloat(p.note ?? "") >= 15 && (f.weekOf?.(p.id.split("-")[0]) ?? 0) >= 9;
  logged("nfl", f.nflLog?.picks, (p) =>
    p.tag === "wind"
      ? windy(p)
        ? "nfl-wind-strong"
        : "nfl-wind"
      : ["underdog", "bounce", "linc", "rest"].includes(p.tag)
        ? `nfl-${p.tag}`
        : null,
  );
  return out.filter((p) => ["win", "loss", "push"].includes(p.result));
}

/* ------------------------------------------- What was known, what happened ------------------------------------------- */

/** NBA minutes and schedule → what each pick needs. */
export function nbaContext(box, schedule) {
  const games = new Map((schedule ?? []).map((g) => [g.id, g]));
  const days = Object.entries(box?.games ?? {}).sort((a, b) => a[1].date.localeCompare(b[1].date));
  const mine = new Map(); // "team|player" → [date, game id, minutes]
  const teams = new Map(); // team → [date, Map(player → minutes)]
  for (const [id, g] of days)
    for (const [t, rows] of Object.entries(g.teams)) {
      const m = new Map(rows.map((r) => [norm(r[1]), r[2]]));
      if (!teams.has(t)) teams.set(t, []);
      teams.get(t).push([g.date, m]);
      for (const [n, min] of m) {
        const k = `${t}|${n}`;
        if (!mine.has(k)) mine.set(k, []);
        mine.get(k).push([g.date, id, min]);
      }
    }
  return (p) => {
    const g = games.get(p.id);
    const post = {};
    const pre = {};
    if (g?.home?.score != null) {
      post.margin = Math.abs(g.home.score - g.away.score);
      post.blowout = post.margin >= 20;
      post.overtime = g.period > 4;
    }
    if (g?.odds?.total != null) pre["game total 230 or more"] = g.odds.total >= 230;
    if (!p.player) return { pre, post };
    const [away] = p.game.split(" @ ");
    pre["on the road"] = p.team === away;
    if (g?.odds?.spread != null) {
      const fav = p.team === away ? g.odds.spread : -g.odds.spread;
      pre["favored by 8 or more"] = fav >= 8;
      pre["underdog by 8 or more"] = fav <= -8;
    }
    const rows = mine.get(`${p.team}|${norm(p.player)}`) ?? [];
    const now = rows.find((r) => r[1] === p.id);
    const before = rows.filter((r) => r[0] < p.date && r[2] > 0).map((r) => r[2]);
    if (now && before.length >= 5) {
      post.played = now[2];
      post.usual = Math.round(mean(before.slice(-10)));
      post.unit = "min";
    }
    const past = (teams.get(p.team) ?? []).filter((d) => d[0] < p.date);
    const last = past.at(-1);
    if (last)
      pre["second night of a back-to-back"] = Date.parse(p.date) - Date.parse(last[0]) < 1.4 * DAY;
    if (past.length >= 5) {
      const seen = new Map();
      for (const [, m] of past.slice(-10))
        for (const [n, x] of m) if (x > 0) seen.set(n, [...(seen.get(n) ?? []), x]);
      pre["a regular teammate already out"] = [...seen].some(
        ([n, xs]) =>
          n !== norm(p.player) && xs.length >= 3 && mean(xs) >= 24 && !(last[1].get(n) > 0),
      );
    }
    propFactors(p, pre);
    if (p.market === "Rebounds") {
      pre["line 3.5 or lower"] = p.line <= 3.5;
      pre["line 8.5 or higher"] = p.line >= 8.5;
    }
    if (p.proj != null) pre["projected 30%+ off the line"] = Math.abs(1 - p.proj / p.line) >= 0.3;
    return { pre, post };
  };
}

function propFactors(p, pre) {
  pre["price −130 or worse"] = p.price <= -130;
  pre["plus-money price"] = p.price >= 100;
}

/** nflverse games and snap counts → what each pick needs. */
export function nflContext(games, snaps) {
  const list = games.map((g) => ({ ...g, at: Date.parse(`${g.gameday}T18:00Z`) }));
  const at = new Map(list.filter((g) => g.espn).map((g) => [String(parseInt(g.espn, 10)), g]));
  const snap = new Map(); // "team|player" → [week, share]
  for (const s of snaps) {
    const k = `${s.team}|${norm(s.player)}`;
    if (!snap.has(k)) snap.set(k, []);
    snap
      .get(k)
      .push([Number(s.week), Math.max(Number(s.offense_pct) || 0, Number(s.defense_pct) || 0)]);
  }
  const find = (p) => {
    if (p.id && at.has(p.id)) return at.get(p.id);
    const t = p.game
      .split(/\s+(?:@|vs)\s+/i)
      .map(nfl)
      .sort()
      .join();
    const d = Date.parse(p.date);
    return list.find(
      (g) => [g.away_team, g.home_team].sort().join() === t && Math.abs(g.at - d) < 2 * DAY,
    );
  };
  const context = (p) => {
    const g = find(p);
    const pre = {};
    const post = {};
    if (!g) return { pre, post };
    if (g.home_score !== "" && g.home_score != null) {
      post.margin = Math.abs(g.home_score - g.away_score);
      post.blowout = post.margin >= 17;
      post.overtime = Number(g.overtime) === 1;
    }
    if (g.total_line !== "") pre["game total 45 or more"] = Number(g.total_line) >= 45;
    pre["division game"] = Number(g.div_game) === 1;
    pre["indoors"] = g.roof === "dome" || g.roof === "closed";
    if (!p.player) return { pre, post };
    const t = nfl(p.team);
    const road = g.away_team === t;
    pre["on the road"] = road;
    if (g.spread_line !== "") {
      const fav = Number(g.spread_line) * (road ? -1 : 1);
      pre["favored by 3 or more"] = fav >= 3;
      pre["underdog by 3 or more"] = fav <= -3;
    }
    pre["short week"] = Number(road ? g.away_rest : g.home_rest) <= 5;
    propFactors(p, pre);
    const rows = snap.get(`${t}|${norm(p.player)}`) ?? [];
    const wk = Number(g.week);
    const now = rows.find((r) => r[0] === wk);
    const before = rows.filter((r) => r[0] < wk && r[1] > 0).map((r) => r[1]);
    // a kicker's share of the offense says nothing
    if (now && before.length >= 3 && !/FG/.test(p.market)) {
      post.played = Math.round(100 * now[1]);
      post.usual = Math.round(100 * mean(before.slice(-5)));
      post.unit = "% of snaps";
    }
    return { pre, post };
  };
  return { context, weekOf: (id) => Number(at.get(id)?.week) || 0 };
}

/* ------------------------------------------------ Reasons ------------------------------------------------ */

/** One main reason per pick, by the same yardstick for wins and losses. */
export const REASONS = {
  close: "Close to the line",
  playedMore: "Played more than usual",
  playedLess: "Played less than usual",
  more: "Usual time, bigger numbers",
  less: "Usual time, smaller numbers",
  overtime: "Overtime",
  clear: "Not close",
};
export function reasonOf(p, post) {
  if (!p.player) {
    const [a, h] = p.score;
    const off =
      p.market === "total"
        ? Math.abs(a + h - p.line)
        : Math.abs((p.side === p.game.split(" @ ")[0] ? a - h : h - a) + p.line);
    if (off <= (p.league === "nba" ? 4 : 3)) return "close";
    return post.overtime ? "overtime" : "clear";
  }
  const off = p.act - p.line;
  if (Math.abs(off) <= Math.max(0.5, 0.05 * p.line)) return "close";
  const share = post.usual ? post.played / post.usual : 1;
  if (off > 0) return share >= 1.15 ? "playedMore" : "more";
  return share <= 0.85 ? "playedLess" : "less";
}
export function storyOf(p, post) {
  const parts = [];
  if (p.player) {
    parts.push(`${p.act} on a ${p.line} line`);
    if (post.usual)
      parts.push(
        post.unit === "min"
          ? `${post.played} min, usually ${post.usual}`
          : `${post.played}% of snaps, usually ${post.usual}%`,
      );
  } else parts.push(`final ${p.score[0]}-${p.score[1]}`);
  if (post.overtime) parts.push("overtime");
  if (post.blowout) parts.push(`decided by ${post.margin}`);
  // a double-digit move is a live line that slipped in, not a close
  if (p.clv && Math.abs(p.clv) <= 8)
    parts.push(`line moved ${Math.abs(p.clv)} ${p.clv > 0 ? "our way" : "against us"}`);
  return parts.join(" · ");
}

/* ------------------------------------------------ Factors and trials ------------------------------------------------ */

export const tally = (picks) => {
  const r = [0, 0, 0];
  for (const p of picks) {
    if (p.result === "win") r[0] += 1;
    if (p.result === "loss") r[1] += 1;
    r[2] += unitsOf(p);
  }
  return [r[0], r[1], +r[2].toFixed(2)];
};
const roi = ([w, l, u]) => (w + l ? u / (w + l) : 0);
/** How far apart two groups' returns are, in standard errors (+ = the first did better). */
export function gapOf(a, b) {
  const stat = (picks) => {
    const x = picks.filter(decided).map(unitsOf);
    const m = mean(x);
    return [m, x.reduce((t, v) => t + (v - m) ** 2, 0) / Math.max(1, x.length - 1) / x.length];
  };
  const [ma, va] = stat(a);
  const [mb, vb] = stat(b);
  return va + vb ? (ma - mb) / Math.sqrt(va + vb) : 0;
}

/** Each rule's pregame factors: the record with and without it, strongest split first. */
export function factorsOf(picks) {
  const names = new Set(picks.flatMap((p) => Object.keys(p.pre)));
  return [...names]
    .map((factor) => {
      const a = picks.filter((p) => decided(p) && p.pre[factor] === true);
      const b = picks.filter((p) => decided(p) && p.pre[factor] === false);
      return {
        factor,
        with: tally(a),
        without: tally(b),
        gap: +gapOf(a, b).toFixed(2),
        n: [a.length, b.length],
      };
    })
    .filter((x) => Math.min(...x.n) >= MIN_SIDE)
    .sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));
}

/** Updates the trials: new ones start today, running ones count only picks from after they started. */
export function runTrials(prev, byRule, now) {
  const trials = (prev ?? []).map((t) => ({ ...t }));
  const today = now.toISOString();
  const sinceNov = new Date(now.getTime() - 300 * DAY).toISOString();
  for (const [rule, picks] of byRule)
    for (const f of factorsOf(picks)) {
      const cut = f.gap <= -MIN_GAP && f.with[2] < 0;
      const better = f.gap >= MIN_GAP && roi(f.with) >= 0.1;
      if (!cut && !better) continue;
      // one question per factor a season, whatever the answer was
      if (trials.some((t) => t.rule === rule && t.factor === f.factor && t.since > sinceNov))
        continue;
      trials.push({
        rule,
        factor: f.factor,
        kind: cut ? "worse" : "better",
        since: today,
        before: { with: f.with, without: f.without },
        after: { with: [0, 0, 0], without: [0, 0, 0] },
        status: "running",
      });
    }
  for (const t of trials) {
    if (t.status !== "running") continue;
    const later = (byRule.get(t.rule) ?? []).filter((p) => p.date > t.since && decided(p));
    const a = later.filter((p) => p.pre[t.factor] === true).slice(0, TRIAL_BETS);
    const end = a.length >= TRIAL_BETS ? a.at(-1).date : "9999";
    const b = later.filter((p) => p.pre[t.factor] === false && p.date <= end);
    t.after = { with: tally(a), without: tally(b) };
    if (a.length < TRIAL_BETS) continue;
    const held =
      t.kind === "worse"
        ? t.after.with[2] < 0 && roi(t.after.with) < roi(t.after.without)
        : t.after.with[2] > 0 && roi(t.after.with) > roi(t.after.without);
    t.status = held ? "passed" : "failed";
    t.decided = today;
  }
  return trials;
}

/* ------------------------------------------------ Report ------------------------------------------------ */

/** The same prop under two rules is one bet in the totals. */
export function unique(picks) {
  const seen = new Set();
  return picks.filter((p) => {
    const k = p.player
      ? `${p.date.slice(0, 10)}|${norm(p.player)}|${p.market}|${p.side}`
      : `${p.id}|${p.market}|${p.side}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
const reasonsOf = (picks) => {
  const out = {};
  for (const p of picks)
    if (decided(p)) {
      out[p.reason] ??= [0, 0];
      out[p.reason][p.result === "win" ? 0 : 1] += 1;
    }
  return out;
};

/**
 * Men's college totals posted this season before the rule was cut down (neutral courts on December 14, weak
 * non-conference ones on December 27, 2026): 47-60, -17.3u. They went out as stars, so they stay in the season's
 * star record; they don't count for or against the rule that's left.
 */
const RETIRED_CBB_TOTALS = new Set(createRequire(import.meta.url)("./retired-cbb-totals.json"));

/** Rule of a pick logged before its game, by league; null when it has no star rule. */
export function logRule(league, p) {
  if (league === "nba") return p.market === "total" && p.tag === "star" ? "nba-total" : null;
  if (league === "cbb") {
    if (p.market === "total")
      return RETIRED_CBB_TOTALS.has(p.id) ? "cbb-total-retired" : "cbb-total-strong";
    // picks from before stars were saved: 6+ off, line 20 or less
    const strong = p.stars ? p.stars === 3 : p.edge >= 6 && Math.abs(p.line) <= 20;
    return strong ? "cbb-spread-strong" : "cbb-spread";
  }
  if (league === "wcbb" || league === "cfb") return `${league}-${p.tag}`;
  if (league === "nhl")
    return { rested: "nhl-rest", both: "nhl-both", "shots-total": "nhl-total" }[p.tag] ?? null;
  if (league === "wnba") return "wnba-total";
  if (league === "mlb")
    return { "new-starter": "mlb-new-starter", "wrigley-in": "mlb-wrigley" }[p.tag] ?? "mlb-under";
  return null;
}

/**
 * Live records outside the NFL and NBA review: every ★ or tracked pick saved before its game, at the line first posted.
 * `logs`: picks/<league>/season file per league. `props`: { league, market, price, result, date } per posted prop.
 */
export function liveElsewhere(logs, props) {
  const by = new Map();
  const add = (rule, p) => {
    if (!by.has(rule)) by.set(rule, []);
    by.get(rule).push(p);
  };
  for (const [league, picks] of Object.entries(logs))
    for (const p of picks ?? []) {
      const rule =
        p.dropped || !(p.best || ["rested", "under", "both", "shots-total"].includes(p.tag))
          ? null
          : logRule(league, p);
      if (rule && p.result) add(rule, { ...p, date: p.tip, price: p.price ?? -110 });
    }
  for (const p of props) {
    const rule =
      p.league === "nhl"
        ? { "Blocked shots": "nhl-blocks", "Shots on goal": "nhl-shots", Saves: "nhl-saves" }[
            p.market
          ]
        : /^rec/i.test(p.market)
          ? "cfb-prop-rec"
          : "cfb-prop-pass";
    if (rule && decided(p)) add(rule, p);
  }
  return by;
}

/** [toward, against, all]: how often the closing line moved toward the picks. */
const movesOf = (list) => {
  const c = list.filter((p) => p.clv != null);
  return [c.filter((p) => p.clv > 0).length, c.filter((p) => p.clv < 0).length, c.length];
};

/** The best book against DraftKings on the same picks (scripts/picks/best-price.ts). */
export function shopOf(logs) {
  const out = { bets: 0, best: 0, dk: 0 };
  for (const picks of Object.values(logs))
    for (const p of picks ?? []) {
      if (!p.best || p.dropped || !p.shop?.units) continue;
      out.bets++;
      out.best += p.shop.units.best;
      out.dk += p.shop.units.dk;
    }
  return { bets: out.bets, best: Math.round(out.best * 10) / 10, dk: Math.round(out.dk * 10) / 10 };
}

export function buildReport(picks, prevTrials, now, elsewhere = new Map(), shop = undefined) {
  const sorted = [...picks].sort((a, b) => a.date.localeCompare(b.date));
  const byRule = new Map();
  for (const p of sorted) {
    if (!byRule.has(p.rule)) byRule.set(p.rule, []);
    byRule.get(p.rule).push(p);
  }
  const trials = runTrials(prevTrials, byRule, now);
  const from = new Date(now.getTime() - 7 * DAY).toISOString();
  const all = unique(sorted);
  const week = all.filter((p) => p.date >= from);
  const rules = {};
  const live = {};
  const clv = {};
  const since = {};
  const note = (rule, list) => {
    const l = tally(list);
    if (!(l[0] + l[1])) return;
    live[rule] = l;
    since[rule] = list.reduce((d, p) => (p.date < d ? p.date : d), list[0].date).slice(0, 10);
    const moves = movesOf(list);
    if (moves[2]) clv[rule] = moves;
  };
  for (const [rule, list] of byRule) {
    rules[rule] = {
      league: list[0].league,
      season: tally(list),
      week: tally(list.filter((p) => p.date >= from)),
      reasons: reasonsOf(list),
      factors: factorsOf(list).slice(0, 3),
    };
    const l = tally(list.filter((p) => p.live));
    rules[rule].live = l;
    note(
      rule,
      list.filter((p) => p.live),
    );
  }
  for (const [rule, list] of elsewhere) if (!live[rule]) note(rule, list);
  return {
    report: {
      updated: now.toISOString(),
      from,
      week: { record: tally(week), reasons: reasonsOf(week) },
      season: { record: tally(all), reasons: reasonsOf(all) },
      rules,
      trials,
      picks: week
        .filter(decided)
        .reverse()
        .map((p) => ({
          league: p.league,
          rule: p.rule,
          date: p.date,
          game: p.game,
          team: p.team,
          text: p.player ? `${p.player} ${p.side} ${p.line} ${p.market}` : p.pick,
          price: p.price,
          result: p.result,
          reason: p.reason,
          story: p.story,
        })),
    },
    live: { updated: now.toISOString(), rules: live, clv, since, shop },
    trials,
  };
}

async function csv(url, keep) {
  const res = await fetch(url, { headers: { "User-Agent": "gamblingnfl-review" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return parseCsv((url.endsWith(".gz") ? gunzipSync(buf) : buf).toString("utf8"), keep);
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const site = opt("--site", "props-site");
  const now = new Date(opt("--now", new Date().toISOString()));
  const y = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const label = `${y}-${String(y + 1).slice(2)}`;
  const at = (...p) => join(site, ...p);
  const [games, snaps] = await Promise.all([
    csv("https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv"),
    csv(`${VERSE}/snap_counts/snap_counts_${y}.csv.gz`, [
      "week",
      "team",
      "player",
      "offense_pct",
      "defense_pct",
    ]),
  ]);
  const football = nflContext(
    games.filter((g) => Number(g.season) === y),
    snaps,
  );
  const sched = await fetch(
    "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/game-snapshots/nba/schedule.json",
  ).then((r) => (r.ok ? r.json() : null));
  const basketball = nbaContext(
    await read(at("nba", `box-${label}.json`)),
    sched?.data?.games ?? sched?.data ?? [],
  );
  const picks = collect({
    reb: await read(at("nba", `reb-stars-${label}.json`)),
    model: await read(at("nba", "model-props.json")),
    leads: await read(at("leads", "props.json")),
    qb: await read(at("nfl", `qb-stars-${y}.json`)),
    weather: await read(at("nfl", `weather-unders-${y}.json`)),
    rush: await read(at("nfl", `rush-unders-${y}.json`)),
    next: await read(at("nfl", `next-man-up-${y}.json`)),
    nbaLog: await read(at("picks", "nba", `season-${label}.json`)),
    nflLog: await read(at("picks", "nfl", `season-${label}.json`)),
    weekOf: football.weekOf,
  })
    // the leads file outlives a season
    .filter((p) => p.date >= `${y}-08-01`)
    .map((p) => {
      const { pre, post } = (p.league === "nba" ? basketball : football.context)(p);
      return { ...p, pre, reason: reasonOf(p, post), story: storyOf(p, post) };
    });
  if (!picks.length) return console.log("no graded picks yet");
  const logs = {};
  for (const l of ["nba", "nfl", "cbb", "wcbb", "cfb", "nhl"])
    logs[l] = (await read(at("picks", l, `season-${label}.json`)))?.picks ?? [];
  // summer seasons are calendar years
  for (const l of ["wnba", "mlb"])
    logs[l] = (await read(at("picks", l, `season-${now.getUTCFullYear()}.json`)))?.picks ?? [];
  const cfb = await read(at("cfb", `prop-unders-${y}.json`));
  const nhl = await read(at("nhl", "model-props.json"));
  const { nba: _nba, nfl: _nfl, ...rest } = logs;
  const elsewhere = liveElsewhere(rest, [
    ...(cfb?.posted ?? []).map((p) => ({
      league: "cfb",
      market: p.market,
      price: p.first.under,
      result: p.result,
      date: p.date,
    })),
    ...(nhl?.season === label ? nhl.picks : []).map((p) => ({ ...p, league: "nhl" })),
  ]);
  const { report, live, trials } = buildReport(
    picks,
    await read(at("review", "trials.json"), []),
    now,
    elsewhere,
    shopOf(logs),
  );
  await mkdir(at("review"), { recursive: true });
  await writeFile(at("review", "report.json"), JSON.stringify(report));
  await writeFile(at("review", "live.json"), JSON.stringify(live));
  await writeFile(at("review", "trials.json"), JSON.stringify(trials));
  const [w, l, u] = report.week.record;
  console.log(`review: last 7 days ${w}-${l} ${u}u, ${trials.length} trials`);
}

if (process.argv[1]?.endsWith("review.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });

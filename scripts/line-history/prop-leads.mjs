#!/usr/bin/env node
/**
 * Prop leads: rules that won in past seasons and are being tracked live before any becomes a ★ (research:
 * project docs nfl-prop-leads-tuned, prop-leads-all-sports, tailored-props-research; Dec 25, 2026). Runs every
 * hour after the upcoming boards are built. No odds requests: saved lines plus nflverse's free files.
 *   in   nfl|nba|mlb/upcoming.json, mlb/pens.json, the season's graded days (nfl/<season>/, nba/<season>/), nflverse stats,
 *        snap counts, rosters, injuries and schedule, and the NBA schedule on the game-snapshots branch
 *   out  leads/props.json { updated, liveFrom, picks: [Pick] }
 * A pick is saved at the line and price when it first qualified and never changes; it's graded from the
 * season's files. Nothing is added once a game has started.
 *
 *   node scripts/line-history/prop-leads.mjs --site props-site
 *   node scripts/line-history/prop-leads.mjs --site props-site --replay [--out picks.json]   (this season's record,
 *     to check the rules)
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

export const LIVE_FROM = "2026-12-26";
const VERSE = "https://github.com/nflverse/nflverse-data/releases/download";
const TEAM = { WSH: "WAS", LAR: "LA", JAC: "JAX" }; // ESPN → nflverse
const team = (t) => TEAM[t] ?? t;
export const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/ /g, "");
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** CSV text → objects (quoted fields may hold commas). `keep` limits the columns read. */
export function parseCsv(text, keep) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const head = rows.shift() ?? [];
  const cols = head.map((h, i) => [h, i]).filter(([h]) => !keep || keep.includes(h));
  return rows
    .filter((r) => r.length > 1)
    .map((r) => Object.fromEntries(cols.map(([h, i]) => [h, r[i] ?? ""])));
}

/* ------------------------------------------------ NFL ------------------------------------------------ */

const OL = new Set(["T", "G", "C", "OL", "OT", "OG"]);
const D_LINE = new Set(["DT", "NT", "DE", "DL"]);
const FRONT = new Set([...D_LINE, "LB", "ILB", "MLB", "OLB", "EDGE"]);
const WEST = new Set(["SEA", "SF", "LA", "LAC", "LV", "ARI"]);
// the lightest third of defenses, 2024-26: snap-weighted pounds over their last 5 games
const LIGHT_FRONT = 266.18;
const LIGHT_LINE = 287.48;
/** The regular season's last week; nflverse numbers the playoffs on from it. */
const LAST_WEEK = 18;

/** Lookups from nflverse's rows. Every one takes the week being bet and reads earlier weeks only. */
export function nflContext({
  games,
  snaps,
  stats,
  rosters,
  injuries,
  players,
  /** Teams that rested in week 18 (scripts/nfl/final-week.mjs), nflverse abbreviations. */
  rested = new Set(),
}) {
  const byPfr = new Map(players.filter((p) => p.pfr_id).map((p) => [p.pfr_id, p]));
  const weightOf = new Map(players.map((p) => [p.gsis_id, Number(p.weight) || 0]));
  const game = new Map(games.filter((g) => g.espn).map((g) => [String(parseInt(g.espn, 10)), g]));
  const teamSnaps = new Map(); // team → week → rows
  const playerWeeks = new Map(); // gsis → weeks with a snap row
  for (const s of snaps) {
    const wk = Number(s.week);
    if (!teamSnaps.has(s.team)) teamSnaps.set(s.team, new Map());
    const weeks = teamSnaps.get(s.team);
    if (!weeks.has(wk)) weeks.set(wk, []);
    const p = byPfr.get(s.pfr_player_id);
    weeks.get(wk).push({ ...s, gsis: p?.gsis_id, weight: Number(p?.weight) || 0 });
    if (p?.gsis_id) {
      if (!playerWeeks.has(p.gsis_id)) playerWeeks.set(p.gsis_id, new Set());
      playerWeeks.get(p.gsis_id).add(wk);
    }
  }
  const statRows = new Map();
  for (const s of stats) {
    if (!statRows.has(s.player_id)) statRows.set(s.player_id, []);
    statRows.get(s.player_id).push(s);
  }
  for (const rows of statRows.values()) rows.sort((a, b) => a.week - b.week);
  const roster = new Map(); // "team|name" → rows by week
  const status = new Map(); // gsis → latest roster row
  for (const r of rosters) {
    const k = `${r.team}|${norm(r.full_name)}`;
    if (!roster.has(k)) roster.set(k, []);
    roster.get(k).push(r);
    const old = status.get(r.gsis_id);
    if (!old || Number(r.week) >= Number(old.week)) status.set(r.gsis_id, r);
  }
  const outs = new Set(
    injuries.filter((i) => i.report_status === "Out").map((i) => `${i.gsis_id}|${i.week}`),
  );
  const weeksBefore = (t, wk) =>
    [...(teamSnaps.get(t)?.keys() ?? [])].filter((w) => w < wk).sort((a, b) => a - b);

  const catches = (id, wk) => {
    const mine = (statRows.get(id) ?? []).filter((s) => s.week < wk);
    return mine.length >= 3 ? mean(mine.map((s) => Number(s.receptions) || 0)) : null;
  };
  return {
    game: (id) => game.get(String(id)),
    resting: (t, wk) => wk === LAST_WEEK && rested.has(t),
    player(t, name, wk) {
      const rows = (roster.get(`${t}|${norm(name)}`) ?? []).filter((r) => Number(r.week) <= wk);
      const r = rows.sort((a, b) => a.week - b.week).at(-1);
      return r && { id: r.gsis_id, pos: r.position, weight: weightOf.get(r.gsis_id) ?? 0 };
    },
    /** Team games since his last one; null when he hasn't played this season. */
    missed(t, id, wk) {
      const mine = playerWeeks.get(id);
      const weeks = weeksBefore(t, wk);
      if (!mine || !weeks.some((w) => mine.has(w))) return null;
      let n = 0;
      for (const w of weeks.reverse()) {
        if (mine.has(w)) break;
        // sitting out week 18 by choice isn't missing a game
        if (w === LAST_WEEK && rested.has(t)) continue;
        n += 1;
      }
      return n;
    },
    targetShare: (id, wk) =>
      mean(
        (statRows.get(id) ?? []).filter((s) => s.week < wk).map((s) => Number(s.target_share) || 0),
      ),
    /** Average carries this season in the games he quarterbacked (10+ passes); null before the first. */
    qbCarries(id, wk) {
      const mine = (statRows.get(id) ?? []).filter((s) => s.week < wk && Number(s.attempts) >= 10);
      return mine.length ? mean(mine.map((s) => Number(s.carries) || 0)) : null;
    },
    /** Average catches this season; null before his third game. */
    catches,
    /** His team's leading receiver by catches a game, among the wide receivers able to play. */
    topReceiver(t, id, wk) {
      const mine = catches(id, wk) ?? 0;
      return ![...status.values()].some(
        (r) =>
          r.team === t &&
          r.gsis_id !== id &&
          r.position === "WR" &&
          r.status === "ACT" &&
          !outs.has(`${r.gsis_id}|${wk}`) &&
          (catches(r.gsis_id, wk) ?? 0) > mine,
      );
    },
    lastRecYards(id, wk) {
      const s = (statRows.get(id) ?? []).filter((x) => x.week < wk).at(-1);
      return s ? Number(s.receiving_yards) || 0 : null;
    },
    /** Snap-weighted pounds of a defense's front over its last 5 games (2+ needed). */
    frontWeight(t, wk, lineOnly = false) {
      const weeks = weeksBefore(t, wk).slice(-5);
      if (weeks.length < 2) return NaN;
      const rows = weeks
        .flatMap((w) => teamSnaps.get(t).get(w))
        .filter(
          (s) => (lineOnly ? D_LINE : FRONT).has(s.position) && s.weight && Number(s.defense_snaps),
        );
      const n = rows.reduce((a, s) => a + Number(s.defense_snaps), 0);
      return rows.reduce((a, s) => a + s.weight * Number(s.defense_snaps), 0) / n;
    },
    /** Offensive line starters (70%+ of snaps over the last 4 games) ruled out for this week. */
    linemenOut(t, wk, live) {
      const weeks = weeksBefore(t, wk).slice(-4);
      if (weeks.length < 2) return [];
      const share = new Map();
      for (const w of weeks)
        for (const s of teamSnaps.get(t).get(w))
          if (OL.has(s.position) && s.gsis)
            share.set(s.gsis, {
              name: s.player,
              pct: (share.get(s.gsis)?.pct ?? 0) + Number(s.offense_pct) / weeks.length,
            });
      return [...share]
        .filter(([id, s]) => {
          if (s.pct < 0.7) return false;
          if (outs.has(`${id}|${wk}`)) return true;
          // injured reserve isn't on the weekly report (ACT active, INA last week's inactives, DEV squad)
          const r = live ? status.get(id) : undefined;
          return Boolean(r && !["ACT", "INA", "DEV"].includes(r.status));
        })
        .map(([, s]) => s.name);
    },
  };
}

/** Whether a price is one the research graded. */
const priced = (p, lo, hi) => p != null && Math.abs(p) >= 100 && p >= lo && p <= hi;

/**
 * The NFL leads one posted line fits: [lead, side, price, note][].
 *
 * Cut on Dec 26, 2026, each one a slice that lost or broke even in 2024-26 (research/roi/prop_leads_cuts.md):
 *   first-back   prices worse than -130 (26-23, -6.4u)
 *   dog-kicker   prices worse than -130, and games on 5 days' rest or less (27-37, -15.7u)
 */
export function nflLeads(
  g,
  [name, abbr, market, line, over, under],
  ctx,
  history,
  live = true,
  postedLines = undefined,
) {
  const s = ctx.game(g.id);
  if (!s || line == null) return [];
  const wk = Number(s.week);
  const t = team(abbr);
  const road = s.away_team === t;
  if (!road && s.home_team !== t) return [];
  const opp = road ? s.home_team : s.away_team;
  const spread = s.spread_line === "" ? null : Number(s.spread_line) * (road ? -1 : 1); // + = favored
  const p = ctx.player(t, name, wk);
  const out = [];
  // week 18 resting team: the backup backs take the starter's work, so the backs' unders stop
  // (2002-25: the second and third backs went over what they'd averaged 64-45; research/nfl/week18)
  const fillIn = (p?.pos === "RB" || p?.pos === "FB") && ctx.resting(t, wk);
  const add = (lead, side, note, lo = -200, hi = 200) => {
    if (fillIn && side === "under") return;
    const price = side === "under" ? under : over;
    if (priced(price, lo, hi)) out.push([lead, side, price, note]);
  };
  if (market === "Tackles+Ast") {
    const h = history?.(name, market, g.date) ?? [];
    const proj = 0.6 * mean(h) + 0.4 * mean(h.slice(-10));
    if (h.length >= 4 && 1 - proj / line >= 0.2)
      add("tackles", "under", `Averages ${proj.toFixed(1)}`, -160, 150);
  }
  if (market === "Tackles") {
    // a solo tackles line above his usual one (Jan 2, 2027). At one book's prices: 2025 124-56 (+24%), DraftKings since
    // Nov 15, 2026 69-53 (-2%), so tracked only: research/props/line_above_usual.py
    const posted = postedLines?.(name, market, g.date) ?? [];
    const usual = mean(posted);
    if (posted.length >= 2 && line - usual >= 0.25)
      add("solo-tackles", "under", `Usual line ${usual.toFixed(1)}`);
  }
  if (!p) return out;
  const back = p.pos === "RB" || p.pos === "FB";
  const playoffs = wk > LAST_WEEK;
  if (playoffs && market === "Rec yds" && p.pos === "WR" && spread !== null && spread <= -6) {
    // a team expected to trail throws to its best receiver (research/nfl/playoff_props)
    const avg = ctx.catches(p.id, wk);
    // his team's leading receiver only: the others went 6-6. Getting 7+ 34-8, 6 or 6.5 8-6
    if (avg >= 5 && ctx.topReceiver(t, p.id, wk))
      add("playoff-top-wr", "over", `Averages ${avg.toFixed(1)} catches, +${-spread}`, -130);
  }
  if (playoffs && market === "Carries" && p.pos === "QB") {
    // quarterbacks run more in January (research/nfl/playoff_props): the carries unders stop, and the over on
    // one who averages 5+ is tracked instead
    const avg = ctx.qbCarries(p.id, wk);
    if (avg >= 5) add("playoff-qb-carries", "over", `Averages ${avg.toFixed(1)}`, -150);
  }
  if (!playoffs && market === "Carries" && p.pos === "QB" && road && line >= 4) {
    // split on Dec 26, 2026: line at or below his average 85-33 (+36.7%), the rest 52-35 (+5.5%)
    const avg = ctx.qbCarries(p.id, wk);
    const strong = avg != null && line <= avg;
    const note = avg == null ? "" : `Averages ${avg.toFixed(1)}`;
    add(strong ? "qb-carries" : "qb-carries-other", "under", note);
  }
  if (market === "Rush yds") {
    // split on Dec 26, 2026: road 53-25 (+23.4%), home 44-34 (+1.5%)
    if (p.pos === "QB" && line >= 30)
      add(road ? "running-qb" : "running-qb-other", "under", "", -200, -100);
    if (back && p.weight >= 225) {
      const front = ctx.frontWeight(opp, wk);
      if (front <= LIGHT_FRONT && ctx.frontWeight(opp, wk, true) <= LIGHT_LINE)
        add("big-back", "under", `${p.weight} lb vs a light front`);
    }
    if (road && WEST.has(t) && Number(s.gametime.slice(0, 2)) <= 13) add("west-early", "under", "");
  }
  if (market === "Rush+Rec yds" && back) {
    const names = ctx.linemenOut(t, wk, live);
    if (names.length) add("line-out", "under", `Out: ${names.join(", ")}`);
  }
  if (market === "Receptions") {
    const missed = ctx.missed(t, p.id, wk);
    if ((missed === 1 || missed === 2) && ctx.targetShare(p.id, wk) < 0.2)
      add("first-back", "under", `Missed ${missed} game${missed > 1 ? "s" : ""}`, -130);
    const last = ctx.lastRecYards(p.id, wk);
    if ((p.pos === "WR" || p.pos === "TE") && last >= 100 && spread !== null && spread > -3)
      add("after-100", "under", `${last} yards last game`);
  }
  const rest = Number(road ? s.away_rest : s.home_rest);
  if (market === "FGs made" && spread !== null && spread <= -3 && !(rest <= 5))
    add("dog-kicker", "over", `Underdog of ${-spread}`, -130);
  return out;
}

/* ------------------------------------------------ NBA ------------------------------------------------ */

const etDay = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
};
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** The NBA leads one posted line fits. `teamDays(abbr)` = the days that team plays; `lastLine` = his last line. */
export function nbaLeads(g, [name, abbr, market, line, , under], { teamDays, lastLine, missed }) {
  if (line == null || !priced(under, -160, 150)) return [];
  const day = etDay(g.date);
  // line 1.5+, or any line at plus money (added Dec 26, 2026: 630-513, +13.5%, up every season since 2022-23)
  if (
    market === "Blocks" &&
    (line >= 1.5 || under >= 100) &&
    teamDays(abbr).some((d) => daysBetween(d, day) === 1)
  )
    return [["b2b-blocks", "under", under, ""]];
  // first game back after missing 6+ of his team's games (added Dec 26, 2026: road 72-38, +25.7%; home 85-74, +1.2%)
  if (market === "Rebounds") {
    const gone = missed?.(abbr, name, day) ?? 0;
    if (gone >= 6) {
      const lead = g.away?.abbr === abbr ? "long-absence" : "long-absence-other";
      return [[lead, "under", under, `Missed ${gone} games`]];
    }
  }
  if (market === "Reb+Ast" && g.away?.abbr === abbr) {
    const was = lastLine(name, market, g.date);
    if (was != null && line - was >= 1)
      return [["line-jump", "under", under, `Line was ${was} last game`]];
  }
  return [];
}

/* ------------------------------------------------ MLB ------------------------------------------------ */

/**
 * Day game, total 8.5 or lower, better-than-average bullpen behind him: the starter's earned runs under, -150 or better
 * (dearer ones went 57-37 and lost). `pens` is
 * mlb/pens.json (scripts/picks/mlb-pens.ts), which lists the games and teams that qualify.
 */
export function mlbLeads(g, [, abbr, market, line, , under], pens) {
  const spot = pens?.games?.[String(g.id)];
  if (market !== "Earned runs allowed" || line == null || !priced(under, -150, 170)) return [];
  if (!spot?.good.includes(abbr)) return [];
  return [["good-pen", "under", under, `Game total ${Math.round(spot.total * 10) / 10}`]];
}

/* ------------------------------------------------ Picks ----------------------------------------------- */

// the two halves of the carries rule are one bet: a line that moves past his average doesn't add a second pick
const keyOf = (p) => `${p.lead.replace(/-other$/, "")}|${p.id}|${norm(p.player)}`;

/** Adds the picks that qualify now to the saved ones; a saved pick keeps its first line and price. */
export function addPicks({ prev, league, upcoming, leadsOf, now }) {
  const picks = new Map((prev ?? []).map((p) => [keyOf(p), p]));
  for (const g of upcoming ?? []) {
    if (!(Date.parse(g.date) > now.getTime())) continue;
    // a rescheduled game's posted picks follow it
    for (const [k, p] of picks)
      if (!p.result && p.league === league && p.id === String(g.id) && p.date !== g.date)
        picks.set(k, { ...p, date: g.date });
    for (const row of g.props ?? [])
      for (const [lead, side, price, note] of leadsOf(g, row)) {
        const p = {
          lead,
          league,
          id: String(g.id),
          date: g.date,
          game: g.name,
          player: row[0],
          team: row[1],
          market: row[2],
          side,
          line: row[3],
          price,
          // ESPN's board is DraftKings'; a line it has no price for is tagged with the book that does
          book: g.bk?.[`${row[0]}|${row[2]}`] ?? "DraftKings",
          note,
          at: now.toISOString(),
        };
        if (!picks.has(keyOf(p))) picks.set(keyOf(p), p);
      }
  }
  return [...picks.values()];
}

const VOID_DAYS = 3;
/** Once the game's results are in, a player without one didn't play: void after this many days (the box can be corrected). */
const NO_SHOW_DAYS = 0.5;
/** Grades picks from the season's finished games; void when he didn't play, or with no result three days later. */
export function gradePicks(picks, finished, now) {
  return picks.map((p) => {
    if (p.result) return p;
    const g = finished.get(p.id);
    const row = g?.props.find((r) => r[2] === p.market && norm(r[0]) === norm(p.player));
    if (row && row[6] != null) {
      const actual = row[6];
      const won = p.side === "under" ? actual < p.line : actual > p.line;
      return { ...p, actual, result: actual === p.line ? "push" : won ? "win" : "loss" };
    }
    const age = (now.getTime() - Date.parse(p.date)) / 86_400_000;
    const graded = g?.props.some((r) => r[6] != null);
    return row?.[7] === 1 || age > (graded ? NO_SHOW_DAYS : VOID_DAYS)
      ? { ...p, result: "void" }
      : p;
  });
}

const readJson = (f, d) =>
  readFile(f, "utf8").then(
    (t) => JSON.parse(t),
    () => d,
  );
async function seasonGames(dir) {
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json")).sort();
  const days = await Promise.all(files.map((f) => readJson(join(dir, f), [])));
  return days.flat().sort((a, b) => a.date.localeCompare(b.date));
}
/** (player, market, before) → his earlier rows this season, oldest first. */
export function historyOf(games) {
  const rows = new Map();
  for (const g of games)
    for (const r of g.props ?? []) {
      const k = `${norm(r[0])}|${r[2]}`;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push([g.date, r[3], r[6]]);
    }
  return (name, market, before) =>
    (rows.get(`${norm(name)}|${market}`) ?? []).filter((r) => r[0] < before);
}
async function csv(url, keep) {
  const res = await fetch(url, { headers: { "User-Agent": "gamblingnfl-prop-leads" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return parseCsv((url.endsWith(".gz") ? gunzipSync(buf) : buf).toString("utf8"), keep);
}

async function loadNfl(season, finalWeek) {
  const f = (tag, file) => `${VERSE}/${tag}/${file}.csv.gz`;
  const [games, snaps, stats, rosters, injuries, players] = await Promise.all([
    csv("https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv", [
      "season",
      "week",
      "espn",
      "home_team",
      "away_team",
      "gametime",
      "spread_line",
      "home_rest",
      "away_rest",
    ]),
    csv(f("snap_counts", `snap_counts_${season}`)),
    csv(f("stats_player", `stats_player_week_${season}`), [
      "player_id",
      "week",
      "receptions",
      "receiving_yards",
      "target_share",
      "carries",
      "attempts",
    ]),
    csv(f("weekly_rosters", `roster_weekly_${season}`), [
      "team",
      "week",
      "position",
      "full_name",
      "gsis_id",
      "status",
    ]),
    csv(f("injuries", `injuries_${season}`), ["gsis_id", "week", "report_status"]),
    csv(f("players", "players"), ["gsis_id", "pfr_id", "weight"]),
  ]);
  return nflContext({
    games: games.filter((g) => Number(g.season) === season),
    snaps,
    stats,
    rosters,
    injuries,
    players,
    rested: new Set(
      Object.entries(finalWeek?.teams ?? {})
        .filter(([, x]) => x.resting)
        .map(([t]) => team(t)),
    ),
  });
}

/** (team, player, game day) → team games in a row he has missed, from nba/away.json; 0 when that file is a game behind. */
export function missedOf(file, teamDays) {
  return (abbr, name, day) => {
    const t = file?.teams?.[abbr];
    const before = teamDays(abbr)
      .filter((d) => d < day)
      .sort()
      .at(-1);
    if (!t || t.through !== before) return 0;
    const hit = Object.entries(t.missed).find(([k]) => norm(k) === norm(name));
    return hit ? hit[1] : 0;
  };
}

async function loadNba(finished, away) {
  const res = await fetch(
    "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/game-snapshots/nba/schedule.json",
  );
  if (!res.ok) throw new Error(`NBA schedule ${res.status}`);
  const j = await res.json();
  const days = new Map();
  for (const g of j.data?.games ?? j.data ?? j)
    for (const side of [g.away, g.home]) {
      if (!days.has(side.team.abbr)) days.set(side.team.abbr, []);
      days.get(side.team.abbr).push(etDay(g.date));
    }
  const history = historyOf(finished);
  const teamDays = (t) => days.get(t) ?? [];
  return {
    teamDays,
    missed: missedOf(away, teamDays),
    lastLine: (name, market, before) => history(name, market, before).at(-1)?.[1] ?? null,
  };
}

const payout = (o) => (o > 0 ? o / 100 : 100 / -o);
function summary(picks) {
  const by = new Map();
  for (const p of picks) {
    if (!["win", "loss"].includes(p.result)) continue;
    const r = by.get(p.lead) ?? [0, 0, 0];
    r[p.result === "win" ? 0 : 1] += 1;
    r[2] += p.result === "win" ? payout(p.price) : -1;
    by.set(p.lead, r);
  }
  return [...by].map(([k, [w, l, u]]) => `${k} ${w}-${l} ${u.toFixed(1)}u`).join(" | ");
}

async function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf("--site");
  const site = at >= 0 ? args[at + 1] : "props-site";
  const replay = args.includes("--replay");
  const now = new Date();
  const month = now.getUTCMonth() + 1;
  const nflSeason = month >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const nbaSeason = `${nflSeason}-${String(nflSeason + 1).slice(2)}`;
  const file = join(site, "leads", "props.json");
  const saved = await readJson(file, null);
  let picks = saved?.picks ?? [];

  const season = {
    nfl: String(nflSeason),
    nba: nbaSeason,
    mlb: String(month >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1),
  };
  for (const league of ["nfl", "nba", "mlb"]) {
    const finished = await seasonGames(join(site, league, season[league]));
    const upcoming = await readJson(join(site, league, "upcoming.json"), []);
    const games = replay ? finished : upcoming;
    const clock = replay ? new Date(0) : now;
    try {
      let leadsOf = null;
      if (games.some((g) => Date.parse(g.date) > clock.getTime() && g.props?.length)) {
        if (league === "nfl") {
          const ctx = await loadNfl(
            nflSeason,
            await readJson(join(site, "nfl", `final-week-${nflSeason}.json`), null),
          );
          const rows = historyOf(finished);
          const results = (n, m, d) =>
            rows(n, m, d)
              .map((r) => r[2])
              .filter((v) => v != null);
          // one line a game, the earlier games only
          const posted = (n, m, d) => [
            ...new Map(
              rows(n, m, d)
                .filter((r) => r[1] != null)
                .map((r) => [r[0], r[1]]),
            ).values(),
          ];
          leadsOf = (g, row) => nflLeads(g, row, ctx, results, !replay, posted);
        } else if (league === "mlb") {
          // the grades are today's, so past games can't be replayed from them (research/mlb/pitching does that)
          const pens = replay ? null : await readJson(join(site, "mlb", "pens.json"), null);
          leadsOf = (g, row) => mlbLeads(g, row, pens);
        } else {
          // replaying past games can't use today's absences
          const away = replay ? null : await readJson(join(site, "nba", "away.json"), null);
          const ctx = await loadNba(finished, away);
          leadsOf = (g, row) => nbaLeads(g, row, ctx);
        }
      }
      if (leadsOf)
        picks = addPicks({
          prev: replay && league === "nfl" ? [] : picks,
          league,
          upcoming: games,
          leadsOf,
          now: clock,
        });
    } catch (e) {
      console.error(`${league}: no new picks this run (${e.message})`);
    }
    // one league's results never grade the other's picks: ESPN game ids are unique
    picks = gradePicks(
      picks,
      new Map(finished.map((g) => [String(g.id), g])),
      replay ? clock : now,
    );
  }
  if (replay) {
    console.log(summary(picks));
    // for the finished games' cards (research/backfill): what today's rules would have picked
    const out = args.indexOf("--out");
    if (out >= 0) await writeFile(args[out + 1], JSON.stringify(picks));
    return;
  }
  picks.sort((a, b) => a.date.localeCompare(b.date) || a.player.localeCompare(b.player));
  await mkdir(join(site, "leads"), { recursive: true });
  await writeFile(file, JSON.stringify({ updated: now.toISOString(), liveFrom: LIVE_FROM, picks }));
  console.log(`prop leads: ${picks.length} picks. ${summary(picks)}`);
}

if (process.argv[1]?.endsWith("prop-leads.mjs"))
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });

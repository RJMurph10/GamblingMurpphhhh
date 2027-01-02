/**
 * Looks up DraftKings prices saved by odds-api-nfl.mjs and sgo-nfl-props.mjs, to fill in prop rows ESPN lists without prices.
 * Matches on home team, kickoff (within 12 hours), player name, market and the exact line.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { shop } from "./best-books.mjs";

const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Words that make a different school when they follow a school's name (see link()). */
const QUALIFIER =
  /^(tech|state|st|a&m|am|christian|southern|international|atlantic|monroe|lafayette|san antonio|el paso|\(oh\)|\(fl\)|poly|wesleyan|central|north|south)\b/;

/** SportsGameOdds' school names that ESPN spells another way. */
const SCHOOL_ALIAS = {
  umass: "massachusetts",
  "appalachian state": "app state",
  "south florida": "usf",
  usf: "south florida",
  "florida international": "fiu",
  "louisiana monroe": "ul monroe",
  "southern mississippi": "southern miss",
  "miami (fl)": "miami",
  "miami fl": "miami",
  "texas san antonio": "utsa",
  "texas el paso": "utep",
  "central florida": "ucf",
  "brigham young": "byu",
  "southern methodist": "smu",
  "texas christian": "tcu",
  "louisiana state": "lsu",
  mississippi: "ole miss",
  "north carolina state": "nc state",
  connecticut: "uconn",
  "nevada las vegas": "unlv",
  "alabama birmingham": "uab",
  "sam houston state": "sam houston",
};

const imp = (o) => (o < 0 ? -o / (-o + 100) : 100 / (o + 100));

/** Props only the SportsGameOdds pulls carry (ESPN's feed doesn't list them): added to the board as is. */
export const isPullOnly = (label) => /^(1H|1Q|2Q|3Q|4Q) /.test(label) || label === "Longest comp";
const isPullOnlyLabel = isPullOnly;

/**
 * Returns lookup(homeName, isoDate, player, label, line) → [over, under] | null.
 * { allPulled: true } (college football, which has no ESPN prop lines to fill): every market is treated
 * like the pull-only ones, so extra() returns each player's whole board from the pulls.
 */
export async function loadPrices(dir, { allPulled = false } = {}) {
  const isPullOnly = allPulled ? () => true : isPullOnlyLabel;
  const files = dir
    ? (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json")).sort()
    : [];
  // newest pull wins: read oldest first and overwrite
  const byHome = new Map(); // home → [{ t, map }]
  for (const f of files) {
    let games;
    try {
      games = JSON.parse(await readFile(join(dir, f), "utf8"));
    } catch {
      continue;
    }
    for (const g of games) {
      const t = Date.parse(g.commence);
      const list = byHome.get(norm(g.home)) ?? [];
      let slot = list.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
      if (!slot)
        list.push(
          (slot = {
            t,
            away: norm(g.away),
            map: new Map(),
            main: new Map(),
            alts: new Map(),
            td: null,
            tdOpen: new Map(),
            other: new Map(),
            close: new Map(),
            otherMain: new Map(),
            opened: new Map(),
            sides: new Map(),
            tdb: new Map(),
            bp: new Map(),
          }),
        );
      slot.at = g.at ?? slot.at;
      // best price per side across the big books, by player / market / line (newest pull wins)
      // (and every book tied at it, when there's more than one)
      if (g.bp?.length) {
        const source = f.includes("sgo") ? "sgo" : "odds-api";
        const pull = {
          at: Date.parse(g.at ?? `${f.match(/\d{4}-\d{2}-\d{2}T\d{2}/)?.[0]}:00:00Z`) || 0,
          carries: new Set(),
        };
        const rows = new Map(); // "player|market" → Map(line → sides)
        for (const [n, label, line, ...sides] of g.bp) {
          const k = `${norm(n)}|${label}`;
          if (!rows.has(k)) rows.set(k, new Map());
          rows.get(k).set(Number(line), sides);
          for (const b of [sides[1], sides[3], ...(sides[4] ?? []), ...(sides[5] ?? [])])
            if (b) pull.carries.add(b);
        }
        // a prop's newest pull from each source; numbers from older pulls are gone
        for (const [k, r] of rows)
          slot.bp.set(k, { ...slot.bp.get(k), [source]: { ...pull, rows: r } });
      }
      for (const [n, side] of Object.entries(g.sides ?? {})) slot.sides.set(norm(n), [n, side]);
      for (const [n, side, price, book] of g.tdb ?? [])
        slot.tdb.set(norm(n), [n, side, price, book]);
      // other books' prices where DraftKings has none (newest pull wins)
      for (const [player, label, line, o, u, book] of g.others ?? []) {
        slot.other.set(`${norm(player)}|${label}|${Number(line)}`, [o, u, book]);
        // finished games' consensus closing line and price (--live and --final pulls, tagged CLOSE)
        if (book === "CLOSE" && o != null && u != null)
          slot.close.set(`${norm(player)}|${label}`, [Number(line), o, u]);
        if (isPullOnly(label)) {
          const k = `${norm(player)}|${label}`;
          slot.otherMain.set(k, [player, Number(line), o, u, book]);
          if (!slot.opened.has(k)) slot.opened.set(k, Number(line));
        }
      }
      // newest pull's touchdown-scorer prices win; the first pull that had a player is where it opened
      if (g.td?.length) {
        slot.td = g.td;
        for (const r of g.td)
          if (!slot.tdOpen.has(norm(r[0]))) slot.tdOpen.set(norm(r[0]), r.slice(2, 6));
      }
      // newest pull's ladder wins (files are read oldest first)
      for (const [player, label, ladder] of g.alts ?? [])
        slot.alts.set(`${norm(player)}|${label}`, ladder);
      for (const [player, label, line, o, u] of g.props ?? []) {
        slot.map.set(`${norm(player)}|${label}|${line}`, [o, u]);
        // the player's main line in this pull: the most balanced priced pair
        if (o == null || u == null) continue;
        const k = `${norm(player)}|${label}`;
        if (isPullOnly(label)) {
          slot.names ??= new Map();
          slot.names.set(k, player);
        }
        const bal = Math.abs(imp(o) - imp(u));
        const cur = slot.main.get(k);
        if (!cur || cur.at < f || (cur.at === f && bal < cur.bal))
          slot.main.set(k, { at: f, bal, v: [line, o, u] });
      }
      // where a pull-only prop opened: its main line in the first pull that had it
      for (const [k, m] of slot.main)
        if (m.at === f && isPullOnly(k.split("|")[1]) && !slot.opened.has(`${k}|dk`))
          slot.opened.set(`${k}|dk`, m.v[0]);
      byHome.set(norm(g.home), list);
    }
  }
  const size = [...byHome.values()].flat().length;
  return Object.assign(
    (home, date, player, label, line) => {
      const t = Date.parse(date);
      const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
      return slot?.map.get(`${norm(player)}|${label}|${Number(line)}`) ?? null;
    },
    {
      size,
      /**
       * College football: SportsGameOdds names a school ("Army", "Buffalo Bulls") where ESPN adds the
       * mascot ("Army Black Knights"), and may list a neutral-site game the other way round. Finds the
       * pull's game whose two teams both match ESPN's (same name, or ESPN's starting with it), kickoff
       * within 12 hours, and files it under ESPN's home name so every lookup above finds it: "home" when found
       * (the pull's home team is ESPN's), "flipped" when the pull has them the other way round, else null.
       */
      /** When the newest pull for a game was saved. */
      at(home, date) {
        const t = Date.parse(date);
        return byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000)?.at ?? null;
      },
      link(home, away, date) {
        const h = norm(home);
        const a = norm(away);
        const t = Date.parse(date);
        const near = (s) => Math.abs(s.t - t) < 12 * 3_600_000;
        const have = byHome.get(h)?.find(near);
        if (have) return have.flipped ? "flipped" : "home";
        // ESPN's name is the pull's plus a mascot, never plus another school's qualifier ("Texas" isn't
        // Texas Tech, Texas State or Texas A&M; "Miami" isn't Miami (OH))
        const like = (pull, espn) =>
          !!pull &&
          (espn === pull ||
            (espn.startsWith(`${pull} `) && !QUALIFIER.test(espn.slice(pull.length + 1))));
        const same = (pull, espn) => like(pull, espn) || like(SCHOOL_ALIAS[pull], espn);
        let best = null;
        for (const [k, list] of byHome)
          for (const s of list) {
            if (!near(s)) continue;
            const flipped = !(same(k, h) && same(s.away, a));
            const ok = !flipped || (same(k, a) && same(s.away, h));
            // the longest names win ("texas tech" over "texas")
            if (ok && (!best || k.length + s.away.length > best.n))
              best = { s, flipped, n: k.length + s.away.length };
          }
        if (!best) return null;
        byHome.set(h, [...(byHome.get(h) ?? []), { ...best.s, flipped: best.flipped }]);
        return best.flipped ? "flipped" : "home";
      },
      /** The player's priced main line from the newest pull before kickoff: [line, over, under] | null. */
      main(home, date, player, label) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        return slot?.main.get(`${norm(player)}|${label}`)?.v ?? null;
      },
      /**
       * The newest saved touchdown-scorer prices, with where each opened (the first saved pull):
       * [[player, team, anytime, first, 2+, last, open anytime, open first, open 2+, open last]] | null.
       */
      td(home, date) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        if (!slot?.td && !slot?.tdb.size) return null;
        const rows = (slot.td ?? []).map((r) => [
          ...r.slice(0, 6),
          ...(slot.tdOpen.get(norm(r[0])) ?? [null, null, null, null]),
        ]);
        // players DraftKings doesn't price, from the other books
        const have = new Set(rows.map((r) => norm(r[0])));
        for (const [k, [n, side]] of slot.tdb)
          if (!have.has(k)) rows.push([n, side, null, null, null, null, null, null, null, null]);
        // the best anytime price across the books, and which book: positions 10, 11
        return rows.map((r) => {
          const b = slot.tdb.get(norm(r[0]));
          return [...r, b ? b[2] : null, b ? b[3] : null];
        });
      },
      /**
       * Props only the pulls carry (1st-half / quarter props, longest completion), newest pull's main line:
       * [[player, home|away|"", label, line, over, under, opened, book tag | null]]. DraftKings first, else
       * another book's.
       */
      extra(home, date) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        if (!slot) return [];
        const out = new Map();
        for (const [k, m] of slot.main) {
          const [p, label] = k.split("|");
          if (!isPullOnly(label)) continue;
          const name = slot.names?.get(k) ?? p;
          out.set(k, [
            name,
            slot.sides.get(p)?.[1] ?? "",
            label,
            ...m.v,
            slot.opened.get(`${k}|dk`) ?? m.v[0],
            null,
          ]);
        }
        for (const [k, [name, line, o, u, book]] of slot.otherMain) {
          if (out.has(k) || o == null || u == null) continue;
          const p = k.split("|")[0];
          out.set(k, [
            name,
            slot.sides.get(p)?.[1] ?? "",
            k.split("|")[1],
            line,
            o,
            u,
            slot.opened.get(k) ?? line,
            book,
          ]);
        }
        return [...out.values()];
      },
      /**
       * The consensus closing line and price saved after kickoff (tagged CLOSE): at exactly this line
       * when the close was there, else the closing line: [line, over, under] | null.
       */
      close(home, date, player, label, line) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        const at = slot?.other.get(`${norm(player)}|${label}|${Number(line)}`);
        if (at && at[2] === "CLOSE" && at[0] != null && at[1] != null)
          return [Number(line), at[0], at[1]];
        return slot?.close.get(`${norm(player)}|${label}`) ?? null;
      },
      /** The best over / under price across the big books at this line: [over, book, under, book, books tied on each?] | null. */
      best(home, date, player, label, line) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        const pulls = slot?.bp.get(`${norm(player)}|${label}`);
        return pulls ? shop(Object.values(pulls)).at(Number(line)) : null;
      },
      /** A better number than this line at another book, per side: [over, under], each [line, price, books] | null. */
      better(home, date, player, label, line) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        const pulls = slot?.bp.get(`${norm(player)}|${label}`);
        return pulls ? shop(Object.values(pulls)).better(Number(line)) : null;
      },
      /** Another book's prices at exactly this line, where DraftKings has none: [over, under, book tag] | null. */
      other(home, date, player, label, line) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        return slot?.other.get(`${norm(player)}|${label}|${Number(line)}`) ?? null;
      },
      /** The newest saved alternate over lines: [[line, over price], ...] | null. */
      ladder(home, date, player, label) {
        const t = Date.parse(date);
        const slot = byHome.get(norm(home))?.find((s) => Math.abs(s.t - t) < 12 * 3_600_000);
        return slot?.alts.get(`${norm(player)}|${label}`) ?? null;
      },
    },
  );
}

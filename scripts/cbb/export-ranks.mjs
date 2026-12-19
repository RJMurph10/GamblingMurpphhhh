#!/usr/bin/env node
/**
 * From ESPN's daily scoreboards for a past college basketball season (one request a day), two files
 * next to the season file on the cbb-history / wcbb-history branch:
 *   <label>-ranks.json   { gameId: [homeRank, awayRank] }  the AP ranks shown when each game was played
 *                        (0 = unranked; games with neither team ranked are left out)
 *   <label>-places.json  { gameId: [location, venue] }     where it was played ("Kansas City, MO",
 *                        "T-Mobile Center")
 *   <label>-final.json   { teamId: rank }                   the final AP poll (after the national
 *                        championship)
 * Runs in .github/workflows/college-hoops-ranks.yml.
 *
 *   node scripts/cbb/export-ranks.mjs 2025 out [--league wcbb]   → out/2025-26-ranks.json, -places.json
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const YEAR = Number(args[0]);
const OUT = args[1] ?? "out";
const li = args.indexOf("--league");
const LEAGUE = li >= 0 ? args[li + 1] : "cbb";
const ESPN_LEAGUE = { cbb: "mens-college-basketball", wcbb: "womens-college-basketball" }[LEAGUE];
if (!ESPN_LEAGUE || !Number.isFinite(YEAR))
  throw new Error("usage: export-ranks.mjs <year> <out> [--league wcbb]");
const SITE = `https://site.api.espn.com/apis/site/v2/sports/basketball/${ESPN_LEAGUE}`;
const CORE = `https://sports.core.api.espn.com/v2/sports/basketball/leagues/${ESPN_LEAGUE}`;
const LABEL = `${YEAR}-${String(YEAR + 1).slice(2)}`;
const H = { "User-Agent": "GamblingNFL/1.0", Accept: "application/json" };

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(20_000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 600 * (i + 1)));
  }
  return null;
}

const rankOf = (c) => {
  const r = Number(c?.curatedRank?.current);
  return r >= 1 && r <= 25 ? r : 0;
};

const ranks = {};
/** Every finished game: [id, date, homeId, awayId], to fill ranks the scoreboard left out. */
const seen = [];
const places = {};
const start = Date.UTC(YEAR, 10, 1);
const end = Math.min(Date.now(), Date.UTC(YEAR + 1, 3, 12));
let days = 0;
for (let t = start; t <= end; t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
  const sb = await get(`${SITE}/scoreboard?dates=${day}&groups=50&limit=1000`);
  days += 1;
  for (const e of sb?.events ?? []) {
    const comp = e?.competitions?.[0];
    if (!comp?.status?.type?.completed) continue;
    const h = comp.competitors?.find((c) => c.homeAway === "home");
    const a = comp.competitors?.find((c) => c.homeAway === "away");
    // NCAA / NIT games: ESPN's scoreboard shows tournament seeds there, not AP ranks; the last
    // regular-season poll fills them below
    const post = Number(e?.season?.type) === 3;
    const hr = post ? 0 : rankOf(h);
    const ar = post ? 0 : rankOf(a);
    seen.push([String(e.id), String(e.date), String(h?.team?.id ?? ""), String(a?.team?.id ?? "")]);
    if (hr || ar) ranks[String(e.id)] = [hr, ar];
    const addr = comp.venue?.address;
    const location = [addr?.city, addr?.state ?? addr?.country].filter(Boolean).join(", ");
    const venue = String(comp.venue?.fullName ?? "");
    if (location || venue) places[String(e.id)] = [location, venue];
  }
}
// Older scoreboards leave some ranks out (Challenge games, some conference tournament games): fill a
// team's rank from the AP poll in force that week (preseason and regular-season weeks; tournament games
// keep the last regular-season poll).
const fix = (u) => String(u ?? "").replace(/^http:\/\//, "https://");
const polls = [];
for (const type of [1, 2]) {
  const list = await get(`${CORE}/seasons/${YEAR + 1}/types/${type}/weeks?limit=40`);
  for (const w of list?.items ?? []) {
    const week = w?.$ref ? await get(fix(w.$ref)) : w;
    const start = String(week?.startDate ?? "");
    const listRef =
      week?.rankings?.$ref ?? (w?.$ref ? fix(w.$ref).replace(/\?.*$/, "") + "/rankings" : "");
    if (!start || !listRef) continue;
    const rl = await get(fix(listRef));
    for (const it of rl?.items ?? []) {
      const poll = it?.$ref ? await get(fix(it.$ref)) : it;
      if (!/\bap\b/i.test(`${poll?.type ?? ""} ${poll?.name ?? ""} ${poll?.shortName ?? ""}`))
        continue;
      const r = {};
      for (const x of poll?.ranks ?? []) {
        const id =
          /\/teams\/(\d+)/.exec(String(x?.team?.$ref ?? ""))?.[1] ??
          (x?.team?.id ? String(x.team.id) : "");
        const n = Number(x?.current);
        if (id && n >= 1 && n <= 25) r[id] = n;
      }
      if (Object.keys(r).length) polls.push({ start, r });
      break;
    }
  }
}
polls.sort((x, y) => x.start.localeCompare(y.start));

// The final poll after the national championship, for the team page's header on a past season. The AP
// takes its last poll before the NCAA tournament, so the post-tournament final is the USA Today Coaches
// Poll: ESPN's postseason week first, then ESPN's season rankings page; the AP's postseason poll if a
// season has one; else the last regular-season AP poll.
const pollLabel = (p) => `${p?.type ?? ""} ${p?.name ?? ""} ${p?.shortName ?? ""}`;
const ranksOf = (poll) => {
  const r = {};
  for (const x of poll?.ranks ?? []) {
    const id =
      /\/teams\/(\d+)/.exec(String(x?.team?.$ref ?? ""))?.[1] ??
      (x?.team?.id ? String(x.team.id) : "");
    const n = Number(x?.current);
    if (id && n >= 1 && n <= 25) r[id] = n;
  }
  return Object.keys(r).length ? r : null;
};
let finalPoll = null;
let finalFrom = "";
{
  const post = [];
  const list = await get(`${CORE}/seasons/${YEAR + 1}/types/3/weeks?limit=40`);
  for (const w of [...(list?.items ?? [])].reverse()) {
    const week = w?.$ref ? await get(fix(w.$ref)) : w;
    const listRef =
      week?.rankings?.$ref ?? (w?.$ref ? fix(w.$ref).replace(/\?.*$/, "") + "/rankings" : "");
    const rl = listRef ? await get(fix(listRef)) : null;
    for (const it of rl?.items ?? []) post.push(it?.$ref ? await get(fix(it.$ref)) : it);
  }
  const coaches = post.find((p) => /coach|usa/i.test(pollLabel(p)));
  if (coaches && ranksOf(coaches))
    [finalPoll, finalFrom] = [ranksOf(coaches), "postseason Coaches Poll"];
  if (!finalPoll) {
    const page = await get(`${SITE}/rankings?season=${YEAR + 1}`);
    const c = (page?.rankings ?? []).find(
      (p) =>
        /coach|usa/i.test(pollLabel(p)) &&
        /final|post/i.test(`${p?.headline ?? ""} ${p?.occurrence?.displayValue ?? ""}`),
    );
    if (c && ranksOf(c))
      [finalPoll, finalFrom] = [ranksOf(c), "final Coaches Poll (rankings page)"];
  }
  if (!finalPoll) {
    const ap = post.find((p) => /\bap\b/i.test(pollLabel(p)));
    if (ap && ranksOf(ap)) [finalPoll, finalFrom] = [ranksOf(ap), "postseason AP poll"];
  }
  if (!finalPoll && polls.length)
    [finalPoll, finalFrom] = [polls[polls.length - 1].r, "last regular-season AP poll"];
}
if (finalPoll) {
  const top = Object.entries(finalPoll).sort((a, b) => a[1] - b[1])[0];
  console.log(`final poll: ${finalFrom}; #1 is team ${top?.[0]}`);
}
let filled = 0;
for (const [id, date, hid, aid] of seen) {
  let p;
  for (const q of polls) {
    if (q.start <= date) p = q;
    else break;
  }
  if (!p) continue;
  const cur = ranks[id] ?? [0, 0];
  const next = [cur[0] || p.r[hid] || 0, cur[1] || p.r[aid] || 0];
  if (next[0] !== cur[0] || next[1] !== cur[1]) {
    ranks[id] = next;
    filled += 1;
  }
}
console.log(`${polls.length} weekly AP polls; ${filled} games' ranks filled from them`);

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, `${LABEL}-ranks.json`), JSON.stringify(ranks));
await writeFile(join(OUT, `${LABEL}-places.json`), JSON.stringify(places));
if (finalPoll) await writeFile(join(OUT, `${LABEL}-final.json`), JSON.stringify(finalPoll));
console.log(
  `${LEAGUE} ${LABEL}: ${Object.keys(ranks).length} games with a ranked team, ${Object.keys(places).length} with a place (${days} days)`,
);

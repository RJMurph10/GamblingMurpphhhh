/**
 * College lacrosse play-by-play from ncaa.com's game center (the same feed its Play-by-Play tab reads):
 * every faceoff, shot, save, turnover, penalty and goal with the clock and the running score.
 *
 *   node scripts/clax/pbp.mjs <saved-dir> <out-dir> <year> [<year>...]
 *
 * Reads each season's games from <saved-dir>/clax/ncaa-<year>.json (the props-site files) and writes one
 * file per game: <out-dir>/clax/pbp/<year>/<row id>.json =
 *   { id, contestId, plays: [[period, clock, side, text, homeScore, awayScore], ...] }
 * side: 1 home, 0 away, -1 neither; scores are null except after a goal. Games already saved are skipped,
 * so the scheduled run only fetches new finals.
 *
 * The game center asks with persisted GraphQL queries whose hashes ncaa.com publishes in each game page,
 * so they're read from a game page every run (they change when ncaa.com redeploys).
 */
import fs from "node:fs";
import path from "node:path";

const [saved, out, ...years] = process.argv.slice(2);
const HEADERS = { "user-agent": "Mozilla/5.0 (GamblingNFL research)", accept: "*/*" };

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25_000) });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
    } catch {
      // retry
    }
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  return null;
}

const QUERY = "NCAA_GetGamecenterPbpGenericById_web";
let hash = null;
async function readHash(contestId) {
  const page = (await get(`https://www.ncaa.com/game/${contestId}`)) ?? "";
  return new RegExp(`"${QUERY}"\\s*:\\s*"([0-9a-f]{64})"`).exec(page)?.[1] ?? null;
}

const pbpUrl = (contestId) =>
  `https://sdataprod.ncaa.com/?meta=${QUERY}&extensions=${encodeURIComponent(
    JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }),
  )}&variables=${encodeURIComponent(JSON.stringify({ contestId: String(contestId), staticTestEnv: null }))}`;

/** A 2019 game's url is a slug: its page names the contest id. */
async function contestFromSlug(url) {
  const page = (await get(`https://www.ncaa.com${url}`)) ?? "";
  return (
    /"gameEventId"\s*:\s*"?(\d{5,})/.exec(page)?.[1] ??
    /"contestId"\s*:\s*"?(\d{5,})/.exec(page)?.[1] ??
    null
  );
}

const num = (v) => (v == null || v === "" ? null : Number(v));

function compact(pbp) {
  const home = new Set(pbp.teams.filter((t) => t.isHome).map((t) => Number(t.teamId)));
  const away = new Set(pbp.teams.filter((t) => !t.isHome).map((t) => Number(t.teamId)));
  const plays = [];
  for (const p of pbp.periods ?? []) {
    for (const s of p.playbyplayStats ?? []) {
      const side = home.has(Number(s.teamId)) ? 1 : away.has(Number(s.teamId)) ? 0 : -1;
      for (const pl of s.plays ?? []) {
        const text = String(pl.playText ?? "").trim();
        if (!text) continue;
        plays.push([p.periodNumber, pl.clock || s.clock || "", side, text, num(pl.homeScore), num(pl.visitorScore)]);
      }
    }
  }
  return plays;
}

for (const year of years) {
  const file = path.join(saved, "clax", `ncaa-${year}.json`);
  if (!fs.existsSync(file)) {
    console.log(`${year}: no season file`);
    continue;
  }
  const season = JSON.parse(fs.readFileSync(file, "utf8"));
  const rows = (season.games ?? season).filter((r) => r[2] === "final" && r[4] != null);
  const dir = path.join(out, "clax", "pbp", String(year));
  const have = path.join(saved, "clax", "pbp", String(year));
  fs.mkdirSync(dir, { recursive: true });
  const todo = rows.filter((r) => !fs.existsSync(path.join(have, `${r[0]}.json`)));
  let got = 0;
  let empty = 0;
  let noId = 0;
  let failed = 0;
  let i = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < todo.length) {
        const r = todo[i++];
        const url = String(r[10] ?? "");
        let contestId = /^\/game\/(\d+)$/.exec(url)?.[1] ?? null;
        if (!contestId && url.startsWith("/game/")) contestId = await contestFromSlug(url);
        if (!contestId) {
          noId += 1;
          continue;
        }
        if (!hash) hash = await readHash(contestId);
        if (!hash) {
          failed += 1;
          continue;
        }
        const text = await get(pbpUrl(contestId));
        const pbp = text ? JSON.parse(text)?.data?.playbyplay : null;
        if (!pbp) {
          failed += 1;
          continue;
        }
        // the id must be this lacrosse game (a wrong id answers with another sport's game)
        if (!/^MLA/.test(String(pbp.title ?? ""))) {
          failed += 1;
          continue;
        }
        const plays = compact(pbp);
        if (plays.length < 20) {
          empty += 1;
          continue;
        }
        fs.writeFileSync(
          path.join(dir, `${r[0]}.json`),
          JSON.stringify({ id: r[0], contestId: Number(contestId), plays }),
        );
        got += 1;
      }
    }),
  );
  console.log(
    `${year}: play-by-play for ${got} of ${todo.length} new finished games (${rows.length - todo.length} already saved; ${empty} without plays, ${noId} without an NCAA id, ${failed} failed)`,
  );
}

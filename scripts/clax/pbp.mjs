/**
 * College lacrosse play-by-play from ncaa.com's game center (the same feed its Play-by-Play tab reads):
 * every faceoff, shot, save, turnover, penalty and goal with the clock and the running score.
 *
 *   node scripts/clax/pbp.mjs <saved-dir> <out-dir> <year> [<year>...]
 *
 * Reads each season's games from <saved-dir>/clax/ncaa-<year>.json (the props-site files) and writes one
 * file per game: <out-dir>/clax/pbp/<year>/<row id>.json =
 *   { id, contestId, plays: [[period, clock, side, text, homeScore, awayScore], ...], box: { home, away } }
 * side: 1 home, 0 away, -1 neither; scores are null except after a goal. box (the NCAA box score) per team:
 *   players: [[number, name, goals, assists, shots, shotsOnGoal, groundBalls, turnovers, causedTurnovers,
 *              penalties, penaltySeconds, manUpGoals, gameWinners, starter 1/0, position], ...]
 *   goalies: [[number, name, minutes, goalsAllowed, saves], ...]
 *   team: { goals, assists, shots, sog, gb, to, ct, pen, penSec, ppg, ppo, ga, saves }
 * Games already saved with a box score are skipped (a saved game without one gets just its box score), so
 * the scheduled run only fetches new finals.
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
const BOX = "NCAA_GetGamecenterBoxscoreLacrosseById_web";
let hashes = null;
async function readHashes(contestId) {
  const page = (await get(`https://www.ncaa.com/game/${contestId}`)) ?? "";
  const one = (q) => new RegExp(`"${q}"\\s*:\\s*"([0-9a-f]{64})"`).exec(page)?.[1] ?? null;
  const h = { [QUERY]: one(QUERY), [BOX]: one(BOX) };
  return h[QUERY] && h[BOX] ? h : null;
}

const gqlUrl = (q, contestId) =>
  `https://sdataprod.ncaa.com/?meta=${q}&extensions=${encodeURIComponent(
    JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hashes[q] } }),
  )}&variables=${encodeURIComponent(JSON.stringify({ contestId: String(contestId), staticTestEnv: null }))}`;

const n = (v) => (v == null || v === "" ? 0 : Number(v) || 0);
/** "HUNTER SPIESS" → "Hunter Spiess" (schools differ); mixed-case names stay as typed. */
const nameOf = (p) => {
  const full = [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
  return full === full.toUpperCase()
    ? full
        .toLowerCase()
        .replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
        .replace(/\b(Mc)([a-z])/g, (_, a, b) => a + b.toUpperCase())
    : full;
};

function compactBox(box) {
  const out = {};
  for (const tb of box.teamBoxscore ?? []) {
    const team = (box.teams ?? []).find((t) => Number(t.teamId) === Number(tb.teamId));
    if (!team) continue;
    const players = [];
    const goalies = [];
    for (const p of tb.playerStats ?? []) {
      if (p.participated === false) continue;
      const row = [
        n(p.number),
        nameOf(p),
        n(p.goals),
        n(p.assists),
        n(p.shots),
        n(p.shotsOnGoal),
        n(p.groundBalls),
        n(p.turnovers),
        n(p.causedTurnovers),
        n(p.penalties?.count),
        n(p.penalties?.seconds),
        n(p.goalTypes?.powerplayGoals),
        n(p.goalTypes?.gameWinningGoals),
        p.starter ? 1 : 0,
        // the roster position as the NCAA lists it ("A", "M", "D", "LSM", "SSDM", "FO", "G"; "" when none)
        String(p.position ?? p.positionAbbreviation ?? "").trim().toUpperCase(),
      ];
      players.push(row);
      const g = p.goalie;
      if (g && (n(g.minutesPlayed) > 0 || n(g.saves) > 0 || n(g.goalsAllowed) > 0))
        goalies.push([n(p.number), nameOf(p), n(g.minutesPlayed), n(g.goalsAllowed), n(g.saves)]);
    }
    const t = tb.teamStats ?? {};
    out[team.isHome ? "home" : "away"] = {
      players,
      goalies,
      team: {
        goals: n(t.goals),
        assists: n(t.assists),
        shots: n(t.shots),
        sog: n(t.shotsOnGoal),
        gb: n(t.groundBalls),
        to: n(t.turnovers),
        ct: n(t.causedTurnovers),
        pen: n(t.penalties?.count),
        penSec: n(t.penalties?.seconds),
        ppg: n(t.powerPlay?.goals),
        ppo: n(t.powerPlay?.opportunities),
        ga: n(t.goalie?.goalsAllowed),
        saves: n(t.goalie?.saves),
      },
    };
  }
  // an empty box score (the NCAA has none before 2023) isn't saved
  return out.home?.players.length && out.away?.players.length ? out : null;
}

async function fetchBox(contestId) {
  const text = await get(gqlUrl(BOX, contestId));
  const box = text ? JSON.parse(text)?.data?.boxscore : null;
  return box && /^MLA/.test(String(box.title ?? "")) ? compactBox(box) : null;
}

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
  const savedOf = (r) => {
    const f = path.join(have, `${r[0]}.json`);
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
  };
  // POSITIONS=1: also re-fetch box scores saved before positions were kept (owner, Dec 20)
  const noPositions = (b) => !b || [...(b.home?.players ?? []), ...(b.away?.players ?? [])].every((x) => x.length < 15);
  const todo = rows.filter((r) => {
    const b = savedOf(r)?.box;
    return !b || (process.env.POSITIONS === "1" && noPositions(b));
  });
  let got = 0;
  let boxes = 0;
  let empty = 0;
  let noId = 0;
  let failed = 0;
  let i = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (i < todo.length) {
        const r = todo[i++];
        const before = savedOf(r);
        if (before?.contestId) {
          // saved earlier without its box score: add just that
          if (!hashes) hashes = await readHashes(before.contestId);
          const box = hashes ? await fetchBox(before.contestId) : null;
          if (box) {
            fs.writeFileSync(path.join(dir, `${r[0]}.json`), JSON.stringify({ ...before, box }));
            boxes += 1;
          }
          continue;
        }
        const url = String(r[10] ?? "");
        let contestId = /^\/game\/(\d+)$/.exec(url)?.[1] ?? null;
        if (!contestId && url.startsWith("/game/")) contestId = await contestFromSlug(url);
        if (!contestId) {
          noId += 1;
          continue;
        }
        if (!hashes) hashes = await readHashes(contestId);
        if (!hashes) {
          failed += 1;
          continue;
        }
        const text = await get(gqlUrl(QUERY, contestId));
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
        let plays = compact(pbp);
        if (plays.length < 20) {
          empty += 1;
          plays = [];
        }
        const box = await fetchBox(contestId);
        if (box) boxes += 1;
        // no plays and no box score: nothing to save
        if (!plays.length && !box) continue;
        fs.writeFileSync(
          path.join(dir, `${r[0]}.json`),
          JSON.stringify({ id: r[0], contestId: Number(contestId), plays, ...(box ? { box } : {}) }),
        );
        if (plays.length) got += 1;
      }
    }),
  );
  console.log(
    `${year}: play-by-play for ${got} new games, box scores for ${boxes} of ${todo.length} to fetch (${rows.length - todo.length} already complete; ${empty} without plays, ${noId} without an NCAA id, ${failed} failed)`,
  );
}

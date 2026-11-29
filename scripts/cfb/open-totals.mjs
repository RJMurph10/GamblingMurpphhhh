// Opening totals for finished FBS games, saved for the college ★ "totals vs the opener" record.
// ESPN's scoreboard stops listing the opener once a game starts; the game summary's pickcenter keeps it
// (total.over.open.line, "o50.5"). Looking it up on page loads costs too many requests on Cloudflare,
// so this runs in Actions and writes props-site/cfb/open-totals-<season>.json: { "<espn id>": 50.5 }.
// Games with no opener anywhere are saved as null and retried for 3 days. The opening home spread is
// saved too (pickcenter pointSpread.home.open.line) in "spreads": { "<espn id>": -3.5 }, for the
// rivalry ★'s line-move note.
// Usage: node scripts/cfb/open-totals.mjs <out.json> <season>
import fs from "node:fs";

const [out, seasonArg] = process.argv.slice(2);
const season = Number(seasonArg);
const B = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
const saved = fs.existsSync(out)
  ? JSON.parse(fs.readFileSync(out, "utf8"))
  : { season, totals: {}, missing: {} };
saved.missing ??= {};
saved.spreads ??= {};
// games already checked for a spread opener (found or not), so they aren't looked up again
saved.spreadChecked ??= {};

async function get(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  return null;
}
const lineOf = (s) => {
  const m = String(s ?? "").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

const finished = [];
for (let week = 1; week <= 16; week++) {
  const d = await get(
    `${B}/scoreboard?groups=80&dates=${season}&seasontype=2&week=${week}&limit=400`,
  );
  for (const e of d?.events ?? []) if (e.status?.type?.completed) finished.push(e.id);
}
const now = Date.now();
const todo = finished.filter((id) => {
  if (saved.totals[id] !== undefined) return !saved.spreadChecked[id];
  const first = saved.missing[id];
  return !first || now - first < 3 * 86400e3;
});
console.log(`finished ${finished.length}, to look up ${todo.length}`);

let found = 0;
for (let i = 0; i < todo.length; i += 8) {
  await Promise.all(
    todo.slice(i, i + 8).map(async (id) => {
      const s = await get(`${B}/summary?event=${id}`);
      if (!s) return;
      const sp = (s.pickcenter ?? []).find((p) => p?.pointSpread?.home?.open?.line != null);
      const spread = sp ? lineOf(sp.pointSpread.home.open.line) : null;
      if (spread !== null && Math.abs(spread) < 70) saved.spreads[id] = spread;
      saved.spreadChecked[id] = 1;
      if (saved.totals[id] !== undefined) return;
      const pc = (s.pickcenter ?? []).find((p) => p?.total?.over?.open?.line);
      const open = pc ? lineOf(pc.total.over.open.line) : null;
      if (open && open > 20 && open < 120) {
        saved.totals[id] = open;
        delete saved.missing[id];
        found++;
      } else saved.missing[id] ??= now;
    }),
  );
}
saved.season = season;
saved.updated = new Date().toISOString();
fs.writeFileSync(out, JSON.stringify(saved));
console.log(
  `found ${found}; saved ${Object.keys(saved.totals).length} total openers, ${Object.keys(saved.spreads).length} spread openers, ${Object.keys(saved.missing).length} without`,
);

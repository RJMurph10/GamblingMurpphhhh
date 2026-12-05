import { readFileSync } from "node:fs";
import { findLineRow } from "@/lib/shared/all-lines";
const [snapPath, espnPath, label] = process.argv.slice(2);
const snap = JSON.parse(readFileSync(snapPath, "utf8"));
const espn = JSON.parse(readFileSync(espnPath, "utf8"));
const index = snap.games.map((g: any) => ({ f: g.id, home: g.home, away: g.away, commence: g.commence }));
let hit = 0, total = 0; const miss: string[] = [];
for (const e of espn.events ?? []) {
  const c = e.competitions[0];
  const h = c.competitors.find((x: any) => x.homeAway === "home").team.displayName;
  const a = c.competitors.find((x: any) => x.homeAway === "away").team.displayName;
  if (Date.parse(e.date) < Date.now()) continue;
  total++;
  if (findLineRow(index, h, a, e.date)) hit++; else miss.push(`${a} @ ${h}`);
}
const used = new Set<string>();
console.log(`MATCH ${label}: ${hit}/${total} ESPN games found among ${index.length} Rundown games`);
console.log(`MISSES ${label}: ${miss.slice(0, 25).join(" | ")}`);
console.log(`RUNDOWN ${label}: ${index.slice(0, 12).map((g: any) => `${g.away} @ ${g.home}`).join(" | ")}`);

import { readFileSync, writeFileSync } from "fs";
import { seeder, finalWeek, teamKey, TEAMS } from "../../../scripts/nfl/seeding.mjs";
const L = readFileSync("/tmp/w18/games.csv", "utf8").trim().split("\n");
const H = L[0].split(",");
const R = L.slice(1).map((l) => {
  const f = l.split(",");
  return Object.fromEntries(H.map((h, i) => [h, f[i]]));
});
const out = [];
let ok = 0,
  n = 0;
for (let y = 2002; y <= 2025; y++) {
  const S = R.filter((r) => +r.season === y);
  const reg = S.filter((r) => r.game_type === "REG" && r.result !== "" && r.result !== "NA");
  const lw = Math.max(...reg.map((r) => +r.week));
  const g = (r) => ({ home: teamKey(r.home_team), away: teamKey(r.away_team), margin: +r.result });
  const seeds = y >= 2020 ? 7 : 6;
  const all = seeder(reg.map(g), [], seeds);
  const o = new Uint8Array(32);
  all.run(0, o);
  const wc = S.filter((r) => r.game_type === "WC");
  let good = 0;
  for (const r of wc) {
    const h = o[TEAMS.indexOf(teamKey(r.home_team))],
      a = o[TEAMS.indexOf(teamKey(r.away_team))];
    n++;
    if (h && a && h + a === (seeds === 7 ? 9 : 9) && h < a) {
      ok++;
      good++;
    } else console.log(y, r.away_team, a, "@", r.home_team, h);
  }
  const t = Date.now();
  const f = finalWeek(
    reg.filter((r) => +r.week < lw).map(g),
    reg.filter((r) => +r.week === lw).map(g),
    seeds,
  );
  for (const x of f) out.push({ season: y, week: lw, ...x });
  if (y % 6 === 0) console.log(y, "ms", Date.now() - t);
}
console.log("bracket games right", ok, "of", n);
writeFileSync("/tmp/w18/hist.json", JSON.stringify(out));

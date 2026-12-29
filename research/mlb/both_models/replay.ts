import { readFileSync, writeFileSync } from "node:fs";
import * as a from "/home/claude/nbaprops/src/lib/mlb/_r17";
import * as b from "/home/claude/nbaprops/src/lib/mlb/_r16";
const d = JSON.parse(readFileSync("/home/claude/bfl/mlb.json", "utf8")); const out: any = {};
for (const y of ["2021","2022","2023","2024","2025","2026"]) for (const [n, m] of [["n17", a], ["n16", b]] as const)
  (m as any).gradeMlbSeason(d.games[y], undefined, d.wx, (c: any) => { if (c.market === "star") (out[c.game.id] ??= {})[n] = [c.chance, c.line, c.result]; });
writeFileSync("/tmp/rep.json", JSON.stringify(out)); console.log(Object.keys(out).length);

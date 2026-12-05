import { describe, expect, it } from "vitest";
import games from "@/data/pll-player-games.json";
import fills from "@/data/pll-stat-fills.json";
import teamStats from "@/data/pll-team-stats-2026.json";
import { pllPlayer, totalsOf, withStatFills, type PllStatFills } from "@/lib/pll/player-stats";

type Games = Parameters<typeof withStatFills>[0];
const raw = (games as unknown as { games: Games }).games;
const filled = withStatFills(raw, fills as unknown as PllStatFills);
const ts = teamStats as unknown as {
  fields: [string][];
  games: { date: string; home: string; away: string; stats: unknown[][] }[];
};
const CT = ts.fields.findIndex((f) => f[0] === "ct");

const playerCt = (gs: Games, date: string, team: string) =>
  gs
    .find((g) => g.season === 2026 && g.date === date && g.team === team)!
    .players.reduce((n, p) => n + (p.stats?.CT ?? 0), 0);

describe("2026 caused-turnover fills (owner, Dec 5)", () => {
  it("adds 61 caused turnovers, all on attackmen", () => {
    const f = fills as unknown as PllStatFills;
    const ct =
      f.fills.reduce((n, x) => n + (x.CT ?? 0), 0) +
      f.addLines.reduce((n, a) => n + (a.stats.CT ?? 0), 0);
    expect(ct).toBe(61);
  });

  it("makes every 2026 team-game's player CTs equal the team sheet (all 106)", () => {
    const off: string[] = [];
    let before = 0;
    for (const g of ts.games)
      for (const [side, i] of [
        ["home", 0],
        ["away", 1],
      ] as const) {
        const team = g[side];
        const want = g.stats[CT][i] as number;
        if (playerCt(raw, g.date, team) !== want) before++;
        const got = playerCt(filled, g.date, team);
        if (got !== want) off.push(`${g.date} ${team}: players ${got}, sheet ${want}`);
      }
    expect(before).toBe(47);
    expect(off).toEqual([]);
  });

  it("never replaces a number the sheet has", () => {
    for (const g of raw)
      for (const p of g.players) {
        const after = filled
          .find((x) => x.team === g.team && x.date === g.date)!
          .players.find((x) => x.name === p.name)!;
        for (const [k, v] of Object.entries(p.stats ?? {}))
          if (v != null) expect(after.stats![k as "CT"]).toBe(v);
      }
  });

  it("shows on player pages", () => {
    const kirst = pllPlayer("cj-kirst")!;
    expect(totalsOf(kirst.games.filter((g) => g.season === 2026)).CT).toBe(5);
    const richmond = pllPlayer("silas-richmond")!;
    expect(richmond.games.find((g) => g.date === "2026-06-28")?.stats.CT).toBe(1);
    const boehm = pllPlayer("michael-boehm")!;
    expect(boehm.games.find((g) => g.date === "2026-08-29")?.stats.Pen).toBe(2);
    // a 2026 attackman with no caused turnover shows 0, not a blank
    const sowers = pllPlayer("michael-sowers")!;
    expect(sowers.games.find((g) => g.date === "2026-05-09")?.stats.CT).toBe(0);
  });
});

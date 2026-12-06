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
      f.fills.filter((x) => x.season === 2026).reduce((n, x) => n + (x.CT ?? 0), 0) +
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

describe("2021-2025 attackmen caused turnovers (owner's profile totals, Dec 5)", () => {
  const f = fills as unknown as PllStatFills;
  const seasons = [2021, 2022, 2023, 2024, 2025];
  const sheets = import.meta.glob<{
    fields: [string][];
    games: { date: string; home: string; away: string; stats: unknown[][] }[];
  }>("../data/pll-team-stats-202[1-5].json", { eager: true, import: "default" });
  // CTs on the team sheets that no attackman's season total covers: left open
  const open: Record<string, number> = {
    "2024 Outlaws": 1,
    "2022 Whipsnakes": 1,
    "2023 Chaos": 1,
    "2022 Redwoods": 1,
  };

  it("adds 246 caused turnovers: 35 placed in a game, 211 by season only", () => {
    const placed = f.fills
      .filter((x) => seasons.includes(x.season))
      .reduce((n, x) => n + (x.CT ?? 0), 0);
    const unplaced = (f.unplaced ?? []).reduce((n, u) => n + u.CT, 0);
    expect([placed, unplaced]).toEqual([35, 211]);
  });

  it("makes every team-season's player CTs equal its team sheet, but for the four open ones", () => {
    const off: string[] = [];
    for (const s of seasons) {
      const ts = sheets[`../data/pll-team-stats-${s}.json`];
      const ci = ts.fields.findIndex((x) => x[0] === "ct");
      const sheet = new Map<string, number>();
      const have = new Map<string, number>();
      for (const g of ts.games)
        for (const [side, i] of [
          ["home", 0],
          ["away", 1],
        ] as const) {
          const team = g[side];
          const box = filled.find((x) => x.season === s && x.date === g.date && x.team === team);
          if (!box) continue;
          sheet.set(team, (sheet.get(team) ?? 0) + (g.stats[ci][i] as number));
          const ct = box.players.reduce(
            (n, p) => n + (p.stats?.CT ?? 0) + (p.stats?.CTUnplaced ?? 0),
            0,
          );
          have.set(team, (have.get(team) ?? 0) + ct);
          // a game's placed CTs never pass its sheet
          if (
            (box.players.reduce((n, p) => n + (p.stats?.CT ?? 0), 0) as number) >
            (g.stats[ci][i] as number)
          )
            off.push(`${s} ${g.date} ${team}: over the sheet`);
        }
      for (const [team, want] of sheet) {
        const gap = want - (have.get(team) ?? 0);
        if (gap !== (open[`${s} ${team}`] ?? 0)) off.push(`${s} ${team}: ${gap} short`);
      }
    }
    expect(off).toEqual([]);
  });

  it("puts each player's unplaced CTs on his candidate games", () => {
    const want = new Map<string, { CT: number; games: Set<string> }>();
    for (const u of f.unplaced ?? []) {
      const k = `${u.season}|${u.team}|${u.name}`;
      const w = want.get(k) ?? { CT: 0, games: new Set<string>() };
      w.CT += u.CT;
      u.games.forEach((d) => w.games.add(d));
      want.set(k, w);
    }
    for (const [k, w] of want) {
      const [season, team, name] = k.split("|");
      let got = 0;
      for (const g of filled.filter((x) => x.season === +season && x.team === team))
        for (const p of g.players)
          if (p.name === name && p.stats?.CTUnplaced) {
            expect(w.games.has(g.date), `${k} ${g.date}`).toBe(true);
            got += p.stats.CTUnplaced;
          }
      expect(got, k).toBe(w.CT);
    }
  });

  it("shows on player pages", () => {
    // Lyle Thompson's 2021 caused turnovers (6) are in his season total, though no game shows one
    const lyle = pllPlayer("lyle-thompson")!;
    const g21 = lyle.games.filter((g) => g.season === 2021);
    expect(totalsOf(g21).CT).toBe(6);
    expect(g21.every((g) => !g.stats.CT)).toBe(true);
    // placed: Kraus and Ryan Brown on 6/11/2021, Byrne 2 on 6/15/2024
    expect(pllPlayer("michael-kraus")!.games.find((g) => g.date === "2021-06-11")?.stats.CT).toBe(
      1,
    );
    expect(pllPlayer("josh-byrne")!.games.find((g) => g.date === "2024-06-15")?.stats.CT).toBe(2);
    // Dickson's 2025 regular (4) and post (2) season
    expect(totalsOf(pllPlayer("xander-dickson")!.games.filter((g) => g.season === 2025)).CT).toBe(
      6,
    );
  });
});

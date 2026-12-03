import { describe, expect, it } from "vitest";
import tablesJson from "@/data/nfl/pregame-outcomes.json";
import { parseGamesCsv } from "@/lib/nfl/nfl-history.server";
import {
  noVigHome,
  outcomes,
  pregameView,
  projectLines,
  rateTeams,
  split,
  type OutcomeTables,
  type PregameLine,
} from "@/lib/nfl/pregame-model";

const tables = tablesJson as unknown as OutcomeTables;

describe("NFL pregame model", () => {
  it("takes the bookmaker's margin out of the moneyline", () => {
    expect(noVigHome(-294, 240)).toBeCloseTo(0.717, 3);
    expect(noVigHome(-110, -110)).toBeCloseTo(0.5, 6);
    expect(noVigHome(null, 120)).toBeNull();
  });

  it("keeps key numbers: a 3-point home favorite wins by exactly 3 about 9% of the time", () => {
    const rows = outcomes(tables, "margin", 3);
    expect(rows.reduce((a, r) => a + r.p, 0)).toBeCloseTo(1, 3);
    const by = (m: number) => rows.find((r) => r.value === m)?.p ?? 0;
    expect(by(3)).toBeGreaterThan(0.08);
    expect(by(3)).toBeGreaterThan(2 * by(2));
    expect(by(7)).toBeGreaterThan(by(6));
    const s = split(rows, 3);
    expect(s.on).toBeCloseTo(by(3), 6);
    // at the posted line it's close to a coin flip once pushes are set aside
    expect(s.above / (s.above + s.below)).toBeGreaterThan(0.45);
    expect(s.above / (s.above + s.below)).toBeLessThan(0.55);
  });

  it("centers totals on the line, past the table's end too", () => {
    for (const line of [37.5, 44.5, 51.5, 75.5]) {
      const s = split(outcomes(tables, "total", line), line);
      expect(s.above).toBeGreaterThan(0.42);
      expect(s.above).toBeLessThan(0.58);
    }
  });

  const posted: PregameLine = {
    espnId: 1,
    week: 14,
    home: "NE",
    away: "MIN",
    neutral: false,
    homeFavoredBy: -6.5,
    total: 39.5,
    homeMoneyline: 240,
    awayMoneyline: -294,
  };

  it("uses the posted line and the no-vig moneyline when nflverse has them", () => {
    const v = pregameView(tables, posted, { homeFavoredBy: 0, total: 44 })!;
    expect(v.source).toBe("posted");
    expect(v.winFrom).toBe("moneyline");
    expect(v.homeWin).toBeCloseTo(1 - 0.717, 3);
    expect(v.total).toBe(39.5);
  });

  it("falls back to a projected line, with the win chance from the spread", () => {
    const v = pregameView(tables, undefined, { homeFavoredBy: 7, total: 44 })!;
    expect(v.source).toBe("projected");
    expect(v.winFrom).toBe("spread");
    expect(v.homeWin!).toBeGreaterThan(0.7);
    expect(v.homeWin!).toBeLessThan(0.8);
  });

  it("rates teams from past closing lines", () => {
    const games = Array.from({ length: 8 }, (_, i) => ({
      season: 2026,
      week: i + 1,
      home: i % 2 ? "KC" : "LV",
      away: i % 2 ? "LV" : "KC",
      homeFavoredBy: i % 2 ? 10.5 : -7.5,
      total: 45,
    }));
    const r = rateTeams(games);
    const p = projectLines(r, "KC", "LV");
    expect(p.homeFavoredBy).toBeGreaterThan(5);
    expect(p.total).toBeGreaterThan(43);
    expect(projectLines(r, "LV", "KC").homeFavoredBy).toBeLessThan(0);
  });

  it("reads upcoming lines from nflverse's games file", () => {
    const header =
      "game_id,season,game_type,week,gameday,espn,away_team,home_team,away_score,home_score,location,away_moneyline,home_moneyline,spread_line,total_line";
    const csv = [
      header,
      "a,2026,REG,14,2026-12-10,401873109,MIN,NE,NA,NA,Home,-294,240,-6.5,39.5",
      "b,2026,REG,15,2026-12-17,401873200,LA,WAS,NA,NA,Home,NA,NA,NA,NA",
      "c,2026,REG,13,2026-12-03,401873000,KC,DEN,20,17,Home,-150,130,-3,44",
    ].join("\n");
    const { upcomingLines } = parseGamesCsv(csv, 2026, 2026);
    expect(upcomingLines).toHaveLength(1);
    expect(upcomingLines[0]).toMatchObject({
      espnId: 401873109,
      home: "NE",
      away: "MIN",
      homeFavoredBy: -6.5,
      total: 39.5,
      homeMoneyline: 240,
    });
  });
});

describe("NFL pregame model display", () => {
  it("balances the posted line to 50/50 and keeps the push", () => {
    const v = pregameView(tables, undefined, { homeFavoredBy: 6.5, total: 44 })!;
    const s = split(v.margins, 6.5);
    expect(s.above).toBeCloseTo(s.below, 6);
    const t = split(v.totals, 44);
    expect(t.above).toBeCloseTo(t.below, 6);
    expect(t.on).toBeGreaterThan(0.02);
  });
});

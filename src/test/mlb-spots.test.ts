import { describe, expect, it } from "vitest";
import type { MlbGame, MlbGameDetail } from "@/lib/mlb/mlb";
import {
  addPitching,
  isNewStarter,
  mlbSpots,
  penGrades,
  pitchingBox,
  windIn,
  type PenState,
} from "@/lib/mlb/spots";
import { mlbSpotLines } from "@/lib/shared/model-tabs";
import { loggedBets } from "@/lib/shared/game-bets";
import type { LivePick } from "@/lib/shared/live-results";
import { starsOf, trackedStars } from "@/lib/shared/star-tiers";
import { goodPens } from "../../scripts/picks/mlb-pens";
import { savedSpot } from "../../scripts/picks/mlb-picks";
// @ts-expect-error plain .mjs script
import { grade } from "../../scripts/picks/grade-picks.mjs";
// @ts-expect-error plain .mjs script
import { mlbLeads } from "../../scripts/line-history/prop-leads.mjs";
import seed from "../../scripts/picks/mlb-pens-seed.json";

const team = (abbr: string) => ({ id: abbr, abbr, name: abbr });
const game = (
  id: string,
  date: string,
  away: string,
  home: string,
  total: number | null,
  starter = "Old Hand",
  status = "scheduled",
) =>
  ({
    id,
    date,
    status,
    part: "reg",
    away: { team: team(away), score: null },
    home: { team: team(home), score: null, probable: { id: "1", name: starter } },
    odds: total === null ? undefined : { total, overOdds: -110, underOdds: -112 },
  }) as unknown as MlbGame;
const NOW = Date.parse("2027-06-10T12:00Z");
const state = { starts: { oldhand: 80, newguy: 4 } };

describe("MLB pitching rules", () => {
  it("picks the under for a new home starter only by day after a night game, at 8.5+", () => {
    const last = game("1", "2027-06-09T23:10Z", "BOS", "CIN", 9, "Old Hand", "final");
    const today = (total: number, who: string, at = "2027-06-10T16:40Z") =>
      mlbSpots([last, game("2", at, "BOS", "CIN", total, who)], {}, state, NOW);
    expect(today(9, "New Guy")).toMatchObject([
      { tag: "new-starter", line: 9, price: -112, note: "New Guy: 4 career starts" },
    ]);
    expect(today(8, "New Guy")).toEqual([]);
    expect(today(9, "Old Hand")).toEqual([]);
    // 6:10 PM in Cincinnati is a night game
    expect(today(9, "New Guy", "2027-06-10T22:10Z")).toEqual([]);
    expect(
      mlbSpots([game("2", "2027-06-10T16:40Z", "BOS", "CIN", 9, "New Guy")], {}, state, NOW),
    ).toEqual([]);
  });

  it("counts the wind blowing in at Wrigley, from June", () => {
    const g = game("3", "2027-06-10T18:20Z", "STL", "CHC", 7.5);
    const w = (windFrom: string, windMph: number) => ({ "3": { tempF: 70, windMph, windFrom } });
    // center field is northeast of home plate there
    expect(windIn(g, w("NE", 6)["3"])).toBeCloseTo(6);
    expect(windIn(g, w("SW", 20)["3"])).toBe(0);
    expect(mlbSpots([g], w("NE", 6), state, NOW)).toMatchObject([{ tag: "wrigley-in", line: 7.5 }]);
    expect(mlbSpots([g], w("NE", 4), state, NOW)).toEqual([]);
    const may = { ...g, date: "2027-05-20T18:20Z" } as MlbGame;
    expect(mlbSpots([may], w("NE", 9), state, Date.parse("2027-05-20T12:00Z"))).toEqual([]);
  });

  it("adds a box score once: the first pitcher started, the rest are the bullpen", () => {
    const pitchers = (ip: string[]) => ({
      name: "pitching",
      labels: ["IP", "H", "R", "ER", "BB", "K", "HR"],
      athletes: ip.map((x, i) => ({
        id: `${i}`,
        name: `P ${"abc"[i]}`,
        stats: [x, "2", "1", "1", "1", "3", "0"],
      })),
    });
    const d = {
      game: game("9", "2027-04-01T17:00Z", "BOS", "CIN", null, "x", "final"),
      box: [
        { teamId: "BOS", groups: [pitchers(["6.0", "1.2", "0.1"])] },
        { teamId: "CIN", groups: [pitchers(["9.0"])] },
      ],
    } as unknown as MlbGameDetail;
    const box = pitchingBox(d, "2027")!;
    expect(box.sides[0].pitchers.map((p) => p.outs)).toEqual([18, 5, 1]);
    const st: PenState = {
      season: "2026",
      teams: { BOS: [100, 0, 0, 0, 0, 0] },
      starts: { pa: 3 },
      done: [],
    };
    expect(addPitching(st, box)).toBe(true);
    expect(addPitching(st, box)).toBe(false);
    // last year's half, plus 6 outs, 4 hits and 2 walks, all faded once
    expect(st.teams.BOS[0]).toBeCloseTo((50 + 12) * 0.98);
    expect(st.starts.pa).toBe(5);
    expect(pitchingBox({ ...d, box: [] }, "2027")).toBeNull();
  });

  it("starts from every bullpen and knows veterans from new starters", () => {
    const teams = seed.teams as unknown as PenState["teams"];
    const g = penGrades(teams);
    expect(Object.keys(g)).toHaveLength(30);
    const good = Object.values(g).filter((x) => x < 0).length;
    expect(good).toBeGreaterThan(9);
    expect(good).toBeLessThan(21);
    expect(isNewStarter(seed as never, "Gerrit Cole")).toBe(false);
    expect(isNewStarter(seed as never, "Nobody Yet")).toBe(true);
  });

  it("lists good bullpens in low-total day games, and picks the starter's earned runs under", () => {
    const st = seed as unknown as PenState;
    const g = penGrades(st.teams);
    const [best] = Object.keys(g).sort((a, b) => g[a] - g[b]);
    const worst = Object.keys(g).sort((a, b) => g[b] - g[a])[0];
    const at = "2027-06-10T17:40Z";
    const pens = { games: goodPens([game("5", at, worst, best, 8, "Gerrit Cole")], st, NOW) };
    expect(pens.games["5"].good).toEqual([best]);
    expect(goodPens([game("5", at, worst, best, 9.5)], st, NOW)).toEqual({});
    // no starters with 10 or fewer career starts
    expect(goodPens([game("5", at, worst, best, 8, "Nobody Yet")], st, NOW)).toEqual({});
    const row = (abbr: string, market = "Earned runs allowed", under = -120) => [
      "A Starter",
      abbr,
      market,
      2.5,
      -110,
      under,
      2.4,
    ];
    expect(mlbLeads({ id: "5" }, row(best), pens)).toEqual([
      ["good-pen", "under", -120, "Game total 8"],
    ]);
    expect(mlbLeads({ id: "5" }, row(worst), pens)).toEqual([]);
    expect(mlbLeads({ id: "5" }, row(best, "Hits allowed"), pens)).toEqual([]);
    expect(mlbLeads({ id: "5" }, row(best, undefined, -155), pens)).toEqual([]);
    expect(mlbLeads({ id: "5" }, row(best), null)).toEqual([]);
  });

  it("logs, grades and shows the total at its own price", () => {
    const [s] = mlbSpots(
      [
        game("1", "2027-06-09T23:10Z", "BOS", "CIN", 9, "x", "final"),
        game("2", "2027-06-10T16:40Z", "BOS", "CIN", 9, "New Guy"),
      ],
      {},
      state,
      NOW,
    );
    const p = savedSpot(s, "now");
    expect(p).toMatchObject({ id: "2-new-starter", pick: "Under 9", price: -112, best: true });
    expect(grade({ ...p, price: 105 }, [3, 4])).toMatchObject({ result: "win", units: 1.05 });
    expect(grade(p, [6, 4])).toMatchObject({ result: "loss", units: -1 });
    const log = [
      { ...p, day: "2027-06-10", close: null, score: [3, 4], result: "win", units: 0.89, clv: 0 },
    ] as unknown as LivePick[];
    const ref = { id: "2", when: p.tip, away: "BOS", home: "CIN", status: "final" } as never;
    expect(mlbSpotLines(log, () => ref)).toMatchObject([
      {
        market: "total",
        side: "under",
        line: 9,
        price: -112,
        stars: 1,
        rule: "mlb-new-starter",
        units: 0.89,
      },
    ]);
    expect(loggedBets(log, "mlb", "2")).toMatchObject([{ stars: 1, text: "Under 9 (−112)" }]);
  });

  it("gives all three rules one star until they win live", () => {
    expect(trackedStars("lead-good-pen")).toBe(1);
    expect(starsOf("mlb-new-starter")).toBe(1);
    expect(starsOf("mlb-wrigley")).toBe(1);
  });
});

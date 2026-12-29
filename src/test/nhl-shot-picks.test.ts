import { describe, expect, it } from "vitest";
import type { NhlGame } from "@/lib/nhl/nhl";
import type { LivePick } from "@/lib/shared/live-results";
import { forecastRows } from "@/components/nhl/NhlShotForecast";
import { loggedBets, nhlCounted } from "@/lib/shared/game-bets";
import { nhlLines } from "@/lib/shared/model-tabs";
// @ts-expect-error plain .mjs script
import { grade } from "../../scripts/picks/grade-picks.mjs";
import { shotGames, shotPicks, totalValue, type ShotGame } from "../../scripts/picks/nhl-picks";

const game = (odds: object, over: object = {}) =>
  ({
    id: "9",
    date: "2026-12-30T00:00Z",
    part: "reg",
    status: "scheduled",
    away: { team: { abbr: "TB" }, score: null },
    home: { team: { abbr: "BUF" }, score: null },
    odds,
    ...over,
  }) as unknown as NhlGame;
const m = (over: Partial<ShotGame> = {}): ShotGame => ({
  id: "1",
  day: "2026-12-29",
  start: "2026-12-30T00:00Z",
  home: "BUF",
  away: "TB",
  win: 0.6,
  plain: 0.58,
  goals: 6.1,
  played: 30,
  playoff: false,
  ...over,
});
const even = { mlHome: -110, mlAway: -110, open: { mlHome: -105, mlAway: -115 } };

describe("NHL shot-quality picks", () => {
  it("takes a moneyline only when both models beat the opener and the price now by 5 points", () => {
    expect(shotPicks(game(even), m(), "now")).toMatchObject([
      { id: "9-both", pick: "BUF ML", price: -110, tag: "both", best: false, openHome: -105 },
    ]);
    expect(shotPicks(game(even), m({ plain: 0.54 }), "")).toEqual([]);
    expect(shotPicks(game(even), m({ win: 0.4, plain: 0.6 }), "")).toEqual([]);
    expect(shotPicks(game(even), m({ win: 0.4, plain: 0.41 }), "")[0].pick).toBe("TB ML");
    // the price has caught up
    expect(shotPicks(game({ ...even, mlHome: -140, mlAway: 120 }), m(), "")).toEqual([]);
  });
  it("sits out early games, the playoffs and games the model doesn't have", () => {
    expect(shotPicks(game(even), m({ played: 9 }), "")).toEqual([]);
    expect(shotPicks(game(even, { part: "post" }), m(), "")).toEqual([]);
    expect(shotPicks(game(even), undefined, "")).toEqual([]);
  });
  it("takes a total worth 5%+ while the opening number stands", () => {
    const o = { total: 6.5, overOdds: -110, underOdds: -110, open: { total: 6.5 } };
    const [p] = shotPicks(game(o), m({ goals: 5.6 }), "");
    expect(p).toMatchObject({ id: "9-shots-total", pick: "Under 6.5", line: 6.5, price: -110 });
    expect(shotPicks(game({ ...o, open: { total: 6 } }), m({ goals: 5.6 }), "")).toEqual([]);
    expect(shotPicks(game(o), m({ goals: 6.6 }), "")).toEqual([]);
  });
  it("values a total the way the backtest did", () => {
    // research/nhl/shot_quality: Poisson chance, 80% model and 20% price
    const v = totalValue(6.5, -110, -110, 5.6);
    expect(v.under).toBeCloseTo(0.21835, 4);
    expect(v.over).toBeCloseTo(-0.30926, 4);
    // a whole number can push
    expect(totalValue(6, -110, -110, 6).under).toBeCloseTo(0.00156, 4);
    expect(totalValue(5.5, -130, 110, 6.3).over).toBeCloseTo(0.04332, 4);
  });
  it("matches teams by either spelling and ignores an old file", () => {
    const file = { updated: "2026-12-29T12:00:00Z", games: [m({ home: "UTA", away: "LAK" })] };
    const now = Date.parse("2026-12-29T20:00:00Z");
    expect([...shotGames(file, now).keys()]).toEqual(["2026-12-29|LA @ UTAH"]);
    expect(shotGames(file, now + 3 * 86_400_000).size).toBe(0);
  });
  it("grades a total at its own price", () => {
    const p = { game: "TB @ BUF", market: "total", pick: "Under 6.5", line: 6.5, latest: 6.5 };
    expect(grade({ ...p, price: 120, tag: "shots-total" }, [2, 3])).toMatchObject({
      result: "win",
      units: 1.2,
    });
    expect(grade({ ...p, price: 120, tag: "shots-total" }, [4, 3]).units).toBe(-1);
  });
});

describe("on the site", () => {
  const log = [
    { id: "9-ml", tag: "star", best: true, market: "moneyline", pick: "BUF ML", price: -110 },
    { id: "9-both", tag: "both", best: false, market: "moneyline", pick: "BUF ML", price: -110 },
    {
      id: "9-shots-total",
      tag: "shots-total",
      best: false,
      market: "total",
      pick: "Under 6.5",
      line: 6.5,
      price: -115,
      model: 5.6,
    },
  ].map((p) => ({ ...p, result: null, latest: null })) as unknown as LivePick[];
  it("shows one moneyline, tracked, and the total, a best bet", () => {
    const bets = loggedBets(log, "nhl", "9");
    expect(bets.map((b) => [b.text, b.label, b.why])).toEqual([
      ["BUF ML (−110)", "Tracked", "Both models beat the opening price"],
      ["Under 6.5 (−115)", "Best bet", "Shot model expects 5.6 goals"],
    ]);
  });
  it("lists them on the model page with the stars they've earned", () => {
    const row = { game: game({}), picks: [], trackedPick: null, trackedMove: null };
    const shots = nhlLines([row] as never, log).filter((p) => p.rule);
    expect(shots.map((p) => [p.rule, p.side, p.stars, p.tracked])).toEqual([
      ["nhl-both", "home", 0, true],
      ["nhl-total", "under", 1, false],
    ]);
  });
});

describe("the NHL record", () => {
  const p = (id: string, tag: string, market: string, result: string, price = -110) =>
    ({
      id,
      tag,
      market,
      pick: "BUF ML",
      price,
      result,
      best: tag === "star",
    }) as unknown as LivePick;
  it("counts starred rules, one moneyline a game", () => {
    const log = [
      p("1-ml", "star", "moneyline", "win"),
      p("1-both", "both", "moneyline", "win"),
      p("1-shots-total", "shots-total", "total", "loss"),
      p("2-rest", "rested", "moneyline", "win"),
    ];
    // both and rested haven't earned a star
    expect(nhlCounted(log).map((x) => x.id)).toEqual(["1-ml", "1-shots-total"]);
    const won = Array.from({ length: 50 }, (_, i) => ({
      ...p(`${i + 10}-both`, "both", "moneyline", "win"),
      units: 0.9,
    }));
    expect(nhlCounted([...log, ...won]).map((x) => x.id)).toContain("1-both");
    expect(nhlCounted([...log, ...won]).map((x) => x.id)).not.toContain("1-ml");
  });
});

describe("the forecast table", () => {
  it("pairs each scheduled game with its forecast and shows the favorite's side", () => {
    const g = game({ mlHome: 120, mlAway: -140, total: 6.5 });
    const [r] = forecastRows([g, game({}, { status: "final" })], [m({ win: 0.42 })]);
    expect(r).toMatchObject({ home: false, total: 6.5 });
    expect(r.win).toBeCloseTo(0.58);
    expect(r.price).toBeCloseTo(0.562, 2);
    expect(forecastRows([g], [])).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { liveElsewhere, logRule, shopOf } from "../../scripts/review/review.mjs";
// @ts-expect-error plain .mjs script without types
import { gradeShop } from "../../scripts/picks/grade-picks.mjs";
// @ts-expect-error plain .mjs script without types
import { newlyOut, newsPicks } from "../../scripts/picks/nba-news.mjs";
import { shopFor } from "../../scripts/picks/best-price";
import { picksOf } from "../../scripts/picks/wcbb-picks";
import { bestLineFor, type ShopFile } from "@/lib/shared/best-lines";
import { liveRows, liveTotal } from "@/lib/shared/live-check";
import { starsOf, TIER_RULES, trackedStars } from "@/lib/shared/star-tiers";
import type { WcbbModelRow } from "@/lib/wcbb/wcbb-model";

const at = "2026-12-28T18:00:00Z";
const file: ShopFile = {
  at,
  league: "NBA",
  games: [
    {
      home: "Toronto Raptors",
      away: "New Orleans Pelicans",
      commence: "2026-12-29T00:30:00Z",
      at,
      books: [
        {
          key: "draftkings",
          spread: [-4.5, -110, -110],
          total: [223.5, -111, -109],
          ml: [-184, 155],
        },
        { key: "fanduel", spread: [-5, -108, -112], total: [224.5, -110, -110], ml: [-180, 150] },
      ],
    },
  ],
};
const names = { home: "Toronto Raptors", away: "New Orleans Pelicans" };
const pick = (p: object) => ({
  id: "1-total",
  game: "NO @ TOR",
  tip: "2026-12-29T00:30Z",
  market: "total" as const,
  pick: "Under 223",
  ...p,
});
const now = Date.parse("2026-12-28T19:00:00Z");

describe("best price on logged picks", () => {
  it("notes the best book next to DraftKings", () => {
    expect(shopFor(pick({}), names, file, now)).toMatchObject({
      book: "FanDuel",
      line: 224.5,
      dkLine: 223.5,
      dkPrice: -109,
    });
    expect(shopFor(pick({ market: "spread", pick: "NO +4" }), names, file, now)).toMatchObject({
      line: 5,
      price: -112,
      dkLine: 4.5,
    });
    expect(shopFor(pick({}), names, file, now + 4 * 3_600_000)).toBeNull();
  });
  it("shops moneylines", () => {
    const b = bestLineFor(
      file,
      { ...names, market: "moneyline", side: "home" },
      "2026-12-29T00:30Z",
    );
    expect([b?.book, b?.price, b?.draftkingsPrice]).toEqual(["FanDuel", -180, -184]);
  });
  it("grades both numbers on the same result", () => {
    const shop = shopFor(pick({}), names, file, now);
    // 224: over DraftKings' 223.5, under FanDuel's 224.5
    expect(gradeShop({ ...pick({}), shop }, [110, 114])).toEqual({ best: 0.909, dk: -1 });
    const side = pick({ market: "spread", pick: "NO +4" });
    const s = shopFor(side, names, file, now);
    // the Pelicans lose by 5: a push at +5, a loss at +4.5
    expect(gradeShop({ ...side, shop: s }, [100, 105])).toEqual({ best: 0, dk: -1 });
    expect(shopOf({ nba: [{ best: true, shop: { units: { best: 0, dk: -1 } } }] })).toEqual({
      bets: 1,
      best: 0,
      dk: -1,
    });
  });
});

describe("live records by rule", () => {
  it("gives each logged pick its rule", () => {
    expect(logRule("cbb", { market: "spread", edge: 6.5, line: -12 })).toBe("cbb-spread-strong");
    expect(logRule("cbb", { market: "spread", edge: 6.5, line: -22 })).toBe("cbb-spread");
    expect(logRule("wcbb", { market: "total", tag: "short-ml" })).toBe("wcbb-short-ml");
    expect(logRule("nhl", { market: "moneyline", tag: "star" })).toBeNull();
  });
  it("skips dropped and ungraded picks", () => {
    const p = { best: true, tag: "bounce", market: "spread", tip: "2026-12-01", result: "win" };
    const by = liveElsewhere({ cfb: [p, { ...p, dropped: true }, { ...p, result: null }] }, []);
    expect(by.get("cfb-bounce")).toHaveLength(1);
  });
  it("covers every women's rule it logs", () => {
    for (const t of ["total", "short", "short-strong", "short-ml", "tourney", "tourney-strong"])
      expect(TIER_RULES).toHaveProperty(`wcbb-${t}`);
  });
  it("calls a rule losing, early or fine", () => {
    const rows = liveRows({
      updated: at,
      rules: {
        "cbb-spread": [33, 33, -3],
        "nba-total": [20, 9, 9.2],
        "cbb-total-strong": [82, 72, 2.6],
      },
      clv: { "nba-total": [23, 4, 29] },
    });
    const s = (id: string) => rows.find((r) => r.id === id)?.status;
    expect([s("cbb-spread"), s("nba-total"), s("cbb-total-strong"), s("wcbb-total")]).toEqual([
      "behind",
      "early",
      "ok",
      "none",
    ]);
    const t = liveTotal(rows);
    expect([t.won, t.lost, t.toward]).toEqual([135, 114, 23]);
  });
});

describe("injury news", () => {
  const star = { id: "7", name: "A Star", ppg: 27.4, missed: 0.1 };
  it("only fires when a regular star goes from in to out", () => {
    const run = (was: string | undefined, is: string, missed = 0.1) =>
      newlyOut({ TOR: [{ ...star, missed }] }, was ? { 7: was } : {}, { 7: is }).length;
    expect(run("Day-To-Day", "Out")).toBe(1);
    expect(run("Out", "Out")).toBe(0);
    expect(run(undefined, "Out")).toBe(0);
    expect(run("Active", "Out", 0.6)).toBe(0);
    expect(run("Active", "Day-To-Day")).toBe(0);
  });
  it("logs the other side and the under at the number right then", () => {
    const g = {
      id: "1",
      date: "2026-12-29T00:30Z",
      home: "TOR",
      away: "NO",
      spread: -4.5,
      total: 223.5,
    };
    const [side, total] = newsPicks(g, { ...star, team: "TOR" }, at);
    expect([side.pick, side.line, total.pick, side.best]).toEqual([
      "NO +4.5",
      -4.5,
      "Under 223.5",
      false,
    ]);
    expect(newsPicks(g, { ...star, team: "NO" }, at)[0].pick).toBe("TOR -4.5");
  });
});

describe("women's pick log", () => {
  it("writes each ★ with its rule", () => {
    const team = (abbr: string) => ({ team: { abbr }, score: null });
    const row = {
      game: {
        id: "9",
        date: "2026-12-29T00:00Z",
        away: team("A"),
        home: team("B"),
        open: { total: 130 },
        odds: { total: 131, spread: -6, mlHome: -240, mlAway: 200 },
      },
      pred: { total: 124.96, margin: 8, homeWinProb: 0.76 },
      best: { pick: "under", line: 130, edge: 5.04, rule: "edge", stars: 3 },
      short: { pick: "home", line: -6, minutes: 40, stars: 3 },
      shortMl: { pick: "home", price: -240, stars: 2 },
    } as unknown as WcbbModelRow;
    expect(picksOf(row, at).map((p) => [p.pick, p.line, p.tag])).toEqual([
      ["Under 130", 130, "total"],
      ["B -6", -6, "short-strong"],
      ["B ML", -240, "short-ml"],
    ]);
  });
});

describe("the MLB under's star", () => {
  it("is tracked from 2027 while past picks keep theirs", () => {
    expect(trackedStars("mlb-under", [500, 40])).toBe(0);
    expect(starsOf("mlb-under")).toBe(1);
  });
});

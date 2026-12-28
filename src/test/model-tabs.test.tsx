import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ModelTabs } from "@/components/shared/ModelTabs";
import {
  bestPicks,
  hoopsLines,
  laxLines,
  mlbLines,
  modelBoxes,
  onePickAGame,
  nhlLines,
  ruleRows,
  splitPicks,
  tally,
  type LinePick,
} from "@/lib/shared/model-tabs";
import {
  groupOf,
  nflPropPicks,
  oneSideAProp,
  propGroups,
  propTally,
  type PropPick,
} from "@/lib/shared/prop-picks";
import type { LivePick } from "@/lib/shared/live-results";

const line = (o: Partial<LinePick> = {}): LinePick => ({
  key: Math.random().toString(),
  game: {
    id: "1",
    when: "2026-11-20T18:00Z",
    away: "AAA",
    home: "BBB",
    status: "final",
    score: [1, 2],
  },
  market: "total",
  side: "under",
  line: 40,
  price: null,
  stars: 0,
  every: true,
  result: "win",
  units: 100 / 110,
  priced: true,
  ...o,
});
const prop = (o: Partial<PropPick> = {}): PropPick =>
  ({
    key: Math.random().toString(),
    when: "2026-11-20T18:00Z",
    game: "AAA @ BBB",
    player: "A Player",
    team: "AAA",
    market: "Rush yds",
    side: "under",
    line: 50.5,
    price: -110,
    stars: 1,
    result: "win",
    units: 100 / 110,
    ...o,
  }) as PropPick;

describe("the six boxes", () => {
  it("counts every game by market and ★ picks apart, with a price needed for units", () => {
    const picks = [
      line(),
      line({ result: "loss", units: -1 }),
      line({ market: "moneyline", side: "home", line: null, units: 0, priced: false }),
      line({ stars: 2, every: false, clv: 1 }),
    ];
    const by = Object.fromEntries(modelBoxes(picks).map((b) => [b.label, b]));
    expect(modelBoxes(picks)).toHaveLength(6);
    expect(by["Units · every game"].value).toBe("−0.09u");
    expect(by["Winner · every game"]).toMatchObject({ value: "1-0", note: "100.0% · no prices" });
    expect(by["Over / under"].value).toBe("1-1");
    expect(by["★ Best bets"].value).toBe("1-0");
    expect(by["★ Line moved our way"].value).toBe("100%");
  });
  it("labels ★ backtests, and never mixes them with picks made before the games", () => {
    const back = line({ stars: 1, backtest: true });
    expect(bestPicks([back])).toEqual({ list: [back], backtest: true });
    const live = line({ stars: 1, result: "loss", units: -1 });
    expect(bestPicks([back, live])).toEqual({ list: [live], backtest: false });
    expect(modelBoxes([back])[4].label).toBe("★ Best bets · backtest");
  });
});

describe("the lists", () => {
  it("show one pick a game in a market: the bet, not the model's lean on the other team", () => {
    const lean = line({ key: "lean", market: "moneyline", side: "away", result: "loss" });
    const bet = line({
      key: "bet",
      market: "moneyline",
      side: "home",
      stars: 2,
      every: false,
      backtest: true,
    });
    const tracked = line({
      key: "tracked",
      market: "moneyline",
      side: "away",
      tracked: true,
      every: false,
    });
    const total = line({ key: "total" });
    const other = line({ key: "other", market: "moneyline", game: { ...lean.game, id: "2" } });
    const keys = (p: LinePick[]) => onePickAGame(p).map((x) => x.key);
    expect(keys([lean, tracked, bet, total, other])).toEqual(["bet", "total", "other"]);
    expect(keys([bet, lean])).toEqual(["bet"]);
    expect(keys([lean, tracked])).toEqual(["tracked"]);
    const teamTotal = line({ key: "team", side: "home", stars: 2 });
    expect(keys([total, teamTotal])).toEqual(["total", "team"]);
  });
  it("show one side of a player's prop when two rules disagree", () => {
    const over = prop({ market: "Pass yds", side: "over", stars: 3 });
    const under = prop({ market: "Pass yds", side: "under", stars: 0 });
    const other = prop({ market: "Pass yds", side: "under", player: "B Player" });
    expect(oneSideAProp([under, over, other])).toEqual([over, other]);
  });
});

describe("a league's picks", () => {
  it("lacrosse: every-game calls, ★ rules before they went live as backtests, leans tracked", () => {
    const g = (when: string) => ({
      ref: {
        id: when,
        when,
        away: "Duke",
        home: "Yale",
        status: "final" as const,
        score: [9, 12] as [number, number],
      },
      mlHome: -150,
      mlAway: 130,
      spread: -1.5,
      total: 22.5,
      every: [2.4, "home", 1, "away", 0, "under", 1] as const,
      picks: [
        ["stack", "under", 22.5, -110, 1, "★★"] as const,
        ["lean-total", "over", 22.5, -110, 0, "lean"] as const,
      ],
    });
    const old = laxLines([g("2026-04-01T18:00Z")], "clax");
    expect(old.map((p) => [p.market, p.side, p.result])).toEqual([
      ["moneyline", "home", "win"],
      ["spread", "away", "loss"],
      ["total", "under", "win"],
      ["total", "under", "win"],
      ["total", "over", "loss"],
    ]);
    expect(old[0].units).toBeCloseTo(0.667, 2);
    expect(old[1].line).toBe(1.5);
    expect(old[3]).toMatchObject({ backtest: true, rule: "clax-stack" });
    expect(old[3].stars).toBeGreaterThan(0);
    expect(old[4]).toMatchObject({ stars: 0, tracked: true });
    expect(laxLines([g("2027-03-01T18:00Z")], "clax")[3].backtest).toBe(false);
  });
  it("MLB: a ★ under counts beside the everyday total, not in it", () => {
    const game = {
      id: "7",
      date: "2026-06-01T18:00Z",
      status: "final",
      away: { team: { abbr: "NYM" }, score: 1 },
      home: { team: { abbr: "SD" }, score: 2 },
    };
    const base = {
      game,
      side: "under" as const,
      line: 8.5,
      price: -110,
      chance: 0.6,
      result: "win" as const,
      units: 0.909,
    };
    const [a, b] = mlbLines([
      { ...base, market: "total" },
      { ...base, market: "star" },
    ] as never);
    expect([a.every, a.stars]).toEqual([true, 0]);
    expect([b.every, b.rule, b.backtest]).toEqual([false, "mlb-under", true]);
  });
  it("men's college: says pass once the line is two points past our number", () => {
    const row = (clv: number, status = "scheduled") =>
      ({
        game: {
          id: "4",
          date: "2026-12-30T00:00Z",
          status,
          away: { team: { abbr: "A" }, score: null },
          home: { team: { abbr: "B" }, score: null },
          odds: { mlHome: -200, mlAway: 170 },
        },
        moneyline: { pick: "home", prob: 0.6, result: null, units: null },
        spread: { pick: "home", line: -4.5, edge: 6.2, result: null, stars: 2, clv },
        total: null,
      }) as never;
    const note = (clv: number, league: "cbb" | "wcbb" = "cbb", status?: string) =>
      hoopsLines([row(clv, status)], league).find((p) => p.market === "spread")?.model;
    expect(note(1.5)).toBe("6.2 pts off the line");
    expect(note(2)).toBe("6.2 pts off the line · line moved 2, pass");
    expect(note(3, "wcbb")).toBe("6.2 pts off the line");
    expect(note(3, "cbb", "live")).toBe("6.2 pts off the line");
  });
  it("college basketball: leaves out schools below Division I and winners without a price", () => {
    const row = (o: object, units: number | null) => ({
      game: {
        id: "3",
        date: "2026-12-01T18:00Z",
        status: "final",
        away: { team: { abbr: "A" }, score: 60 },
        home: { team: { abbr: "B" }, score: 70 },
        odds: { mlHome: -200, mlAway: 170 },
        ...o,
      },
      moneyline: { pick: "home", prob: 0.997, result: "win", units },
      spread: null,
      total: null,
    });
    const rows = [
      row({}, 0.5),
      row({ nonDivisionI: true }, 0.5),
      row({ odds: null }, null),
    ] as never;
    expect(hoopsLines(rows, "cbb").map((p) => [p.model, p.units])).toEqual([["99%+ to win", 0.5]]);
    expect(hoopsLines(rows, "nba")).toHaveLength(2);
  });
  it("NHL: a saved pick fills in where the opening price is gone", () => {
    const row = {
      game: {
        id: "9",
        date: "2026-12-23T02:40Z",
        status: "final",
        away: { team: { abbr: "SJ" }, score: 5 },
        home: { team: { abbr: "SEA" }, score: 2 },
      },
      picks: [],
      trackedPick: null,
      trackedMove: null,
    };
    const log = [
      {
        id: "9-ml",
        tag: "star",
        market: "moneyline",
        pick: "SEA ML",
        price: 102,
        result: "loss",
        units: -1,
        clv: -2.2,
      },
    ] as unknown as LivePick[];
    const [p] = nhlLines([row] as never, log);
    expect(p).toMatchObject({
      side: "home",
      price: 102,
      result: "loss",
      tracked: true,
      stars: 0,
      every: false,
    });
    expect(nhlLines([row] as never, [])).toEqual([]);
  });
});

describe("props", () => {
  it("puts every football market in one of the five groups", () => {
    expect(propGroups("football").map((g) => g.name)).toEqual([
      "Passing",
      "Rushing",
      "Receiving",
      "Kicking",
      "Defense",
    ]);
    for (const [m, g] of [
      ["Pass yds", "passing"],
      ["Completions", "passing"],
      ["Carries", "rushing"],
      ["Rush yds", "rushing"],
      ["Rec yds", "receiving"],
      ["Receptions", "receiving"],
      ["FGs made", "kicking"],
      ["Tackles+Ast", "defense"],
    ])
      expect(groupOf("football", m), m).toBe(g);
  });
  it("counts two rules on the same prop as one bet, the posted pick first", () => {
    const t = propTally([
      prop({ backtest: true, result: "loss", units: -1 }),
      prop({ rule: "b" }),
      prop({ result: "void", units: 0, player: "B" }),
    ]);
    expect([t.w, t.l]).toEqual([1, 0]);
  });
  it("keeps the dropped 8% quarterback rule out of the 12% rule's record", () => {
    const row = (proj: number) => [
      "2026-12-20T18:00Z",
      "A @ B",
      "Q " + proj,
      "A",
      200,
      -110,
      proj,
      250,
      "win",
      5,
    ];
    const picks = nflPropPicks({
      qb: { picks: [row(230), row(218)], upcoming: [], rule: { minStarts: 3 } } as never,
    });
    const rows = ruleRows(picks);
    expect(rows.map((r) => [r.id.slice(0, 11), r.live.w])).toEqual([
      ["nfl-qb-over", 1],
      ["QB passing ", 1],
    ]);
  });
});

describe("ModelTabs", () => {
  const soon = new Date(Date.now() + 86_400_000).toISOString();
  const game = { ...line().game, status: "scheduled" as const, when: soon, score: null };
  it("sorts the next picks with ★ first", () => {
    const a = line({ result: null, game });
    const b = line({ result: null, game, stars: 1 });
    expect(splitPicks([a, b], (p) => p.game.when, 2.5).next).toEqual([b, a]);
    expect(tally([a, b]).n).toBe(0);
  });
  it("switches between Lines and Props and their groups; says so when a sport has no props", () => {
    // the pick rows link with the router, so the lines here stay empty
    const lines = {
      league: "nba" as const,
      picks: [],
      to: "/nba/games/$gameId",
      more: <p>how it works</p>,
    };
    const { unmount } = render(
      <ModelTabs
        lines={lines}
        props={{ sport: "football", picks: [prop(), prop({ player: "C Back", backtest: true })] }}
      />,
    );
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Lines",
      "Props",
      "Moneyline",
      "Spread",
      "Total",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "Props" }));
    expect(screen.getByText("Rushing record")).toBeTruthy();
    expect(screen.getByText("Backtest, all rules")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Kicking" }));
    expect(screen.getByText("No kicking picks yet this season.")).toBeTruthy();
    unmount();
    render(
      <ModelTabs
        lines={lines}
        props={{ sport: "basketball", picks: [], none: "No player props yet." }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Props" }));
    expect(screen.getByText("No player props yet.")).toBeTruthy();
  });
});

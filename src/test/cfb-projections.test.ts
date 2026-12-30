import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import * as u from "../../scripts/cfb/prop-unders.mjs";
import { withModel, type ProjectionsFile } from "@/lib/cfb/projection";
import { backing, modelChance } from "@/lib/cfb/prop-unders";
import { cfbPropPicks } from "@/lib/shared/prop-picks";
import { rankBets, topFromProps, type TopBet } from "@/lib/shared/top-bets";

const qs = [10, 50, 90];
const file: ProjectionsFile = {
  season: 2026,
  updated: "",
  qs,
  small: ["Receptions", "Pass TDs"],
  games: [{ id: "9", date: "2026-10-10T20:00Z", name: "OU @ TEX" }],
  players: [
    {
      id: "77",
      n: "Deion Burks Jr.",
      t: "OU",
      pos: "WR",
      g: "9",
      m: {
        "Rec yds": [42, 5, 45, [10, 40, 90]],
        Receptions: [2.4, 5, 3, [0.1, 0.3, 0.6, 0.9, 1]],
      },
    },
  ],
};
const kick = "2026-10-10T20:00Z";
const now = new Date("2026-10-09T12:00Z");
const board = (props: unknown[]) => [{ id: "9", date: kick, name: "OU @ TEX", props }];

describe("chance of going under a line", () => {
  it("reads percentiles between the saved points and stays inside 1 to 99%", () => {
    const at = (line: number) => u.chanceUnder(file, "Rec yds", [10, 40, 90], line);
    expect(at(40)).toBe(0.5);
    expect(at(25)).toBeCloseTo(0.3);
    expect(at(65)).toBeCloseTo(0.7);
    expect(at(5)).toBe(0.01);
    expect(at(120)).toBe(0.99);
  });
  it("adds up small counts and leaves a push out", () => {
    const at = (line: number) => u.chanceUnder(file, "Receptions", [0.1, 0.3, 0.6, 0.9, 1], line);
    expect(at(2.5)).toBeCloseTo(0.6);
    expect(at(2)).toBeCloseTo(0.3 / 0.7);
    expect(at(9.5)).toBe(1);
  });
});

describe("the model's tracked unders", () => {
  const run = (props: unknown[], prev: unknown = null, graded: unknown[] = [], at = now) =>
    u.buildTracked({
      season: "2026",
      graded,
      upcoming: board(props),
      prev,
      projections: file,
      now: at,
    });

  it("takes only its markets, positions, edge and price", () => {
    const f = run([
      ["Deion Burks", "OU", "Rec yds", 70.5, -110, -110],
      ["Deion Burks", "OU", "Receptions", 3.5, -110, -110], // a receiver's catches aren't tracked
      ["Someone Else", "OU", "Rec yds", 70.5, -110, -110],
    ]);
    expect(f.posted).toHaveLength(1);
    expect(f.posted[0]).toMatchObject({
      player: "Deion Burks",
      live: true,
      model: { proj: 40, pos: "WR" },
    });
    expect(run([["Deion Burks", "OU", "Rec yds", 45.5, -110, -110]]).posted).toHaveLength(0);
    expect(run([["Deion Burks", "OU", "Rec yds", 70.5, 130, -170]]).posted).toHaveLength(0);
  });
  it("keeps the first line and view, and grades at them", () => {
    const a = run([["Deion Burks", "OU", "Rec yds", 70.5, -110, -110]]);
    const b = run([["Deion Burks", "OU", "Rec yds", 60.5, -110, -110]], a);
    expect(b.posted[0].first.line).toBe(70.5);
    expect(b.posted[0].model).toEqual(a.posted[0].model);
    const done = [
      { id: "9", date: kick, props: [["Deion Burks", "OU", "Rec yds", 60.5, -110, -110, 65]] },
    ];
    const c = run([], b, done, new Date("2026-10-11T12:00Z"));
    expect(c.posted[0].result).toBe("win");
    expect(c.live).toEqual([1, 0, 0, 0.91]);
  });
  it("lists every projected player for his page, with the line when there is one", () => {
    const f = run([["Deion Burks", "OU", "Rec yds", 65, -110, -110]]);
    expect(f.board["77"].rows).toEqual([
      ["Rec yds", 40, 45, 65, -110, 0.7],
      ["Receptions", 2.4, 3, null, null, null],
    ]);
  });
});

describe("the model's view on a ★ under", () => {
  const model = { proj: 200, under: 0.7, edge: 0.3, pos: "QB" };
  const p = (over: object) => ({ market: "Pass yds", date: "2027-10-09T20:00Z", model, ...over });
  it("backs regular season quarterbacks: 70%+ on top, then a 10% return", () => {
    expect(backing(p({}))).toBe("cfb-prop-sure");
    expect(backing(p({ model: { ...model, under: 0.62 } }))).toBe("cfb-prop-both");
    expect(backing(p({ model: { ...model, under: 0.55, edge: 0.09 } }))).toBeUndefined();
    expect(backing(p({ model: null }))).toBeUndefined();
    expect(backing(p({ market: "Rec yds" }))).toBeUndefined();
    expect(backing(p({ date: "2027-01-01T20:00Z" }))).toBeUndefined(); // the playoff
    expect(backing(p({ date: "2026-12-29T22:30Z" }))).toBeUndefined(); // before it was used
    expect(modelChance(p({ date: "2026-12-29T22:30Z" }))).toBeUndefined();
    expect(modelChance(p({ date: "2027-01-01T20:00Z" }))).toBe(0.7);
  });

  const posted = (player: string, under: number | null, date: string) => ({
    id: player,
    date,
    game: "OU @ TEX",
    player,
    team: "OU",
    market: "Pass yds",
    avg: 200,
    games: 8,
    first: { at: date, line: 260.5, under: -110, book: null },
    line: 260.5,
    under: -110,
    live: true,
    best: null,
    ...(under === null ? {} : { model: { ...model, under, edge: under * 1.909 - 1 } }),
  });
  const rank = (list: ReturnType<typeof posted>[], extra: TopBet[] = []) =>
    rankBets([
      ...topFromProps(
        "cfb",
        cfbPropPicks({ posted: list, picks: [] } as unknown as Parameters<typeof cfbPropPicks>[0]),
      ),
      ...extra,
    ]).map((b) => b.player);

  it("ranks a pick the model backs ahead of one it doesn't, even if that starts first", () => {
    const late = posted("Late Back", 0.62, "2027-10-10T00:00Z");
    expect(rank([posted("Early None", 0.53, "2027-10-09T16:00Z"), late])).toEqual([
      "Late Back",
      "Early None",
    ]);
    expect(rank([late, posted("Sure", 0.71, "2027-10-10T03:00Z")])).toEqual(["Sure", "Late Back"]);
  });
  it("in a bowl it only breaks ties: the better chance first", () => {
    expect(
      rank([
        posted("Raiola", 0.57, "2027-01-01T18:00Z"),
        posted("Vehrs", 0.77, "2027-01-01T23:00Z"),
        posted("No View", null, "2027-01-01T17:00Z"),
      ]),
    ).toEqual(["Vehrs", "Raiola", "No View"]);
  });
  it("shows a tracked model under once, and not next to a ★ on the same bet", () => {
    const star = posted("Deion Burks", 0.7, "2027-10-09T16:00Z");
    const file = { posted: [star], picks: [] } as unknown as Parameters<typeof cfbPropPicks>[0];
    const mine = { posted: [star, { ...star, market: "Rush yds" }] } as unknown as Parameters<
      typeof cfbPropPicks
    >[1];
    const got = cfbPropPicks(file, mine);
    expect(got.map((x) => [x.market, x.stars > 0, !!x.tracked])).toEqual([
      ["Pass yds", true, false],
      ["Rush yds", false, true],
    ]);
  });
});

describe("game page projections", () => {
  it("use the model's number where it has one and keep the rest", () => {
    const own = {
      players: [
        {
          playerId: "77",
          name: "Deion Burks",
          position: "WR",
          teamId: "1",
          games: 5,
          stats: [
            { stat: "recYds" as const, median: 30, low: 5, high: 80 },
            { stat: "rushYds" as const, median: 4 },
          ],
        },
      ],
    };
    const got = withModel(own, file, "espn-9").players[0].stats;
    expect(got).toEqual([
      { stat: "recYds", median: 40, low: 10, high: 90 },
      { stat: "rec", median: 2.4, low: 0, high: 3 },
      { stat: "rushYds", median: 4 },
    ]);
    expect(withModel(own, null, "9")).toBe(own);
    expect(withModel(own, file, "10")).toBe(own);
  });
});

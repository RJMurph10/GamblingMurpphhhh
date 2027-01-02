import { describe, expect, it } from "vitest";
import { leadRecord, LEADS, type LeadPick } from "@/lib/shared/prop-leads";
// @ts-expect-error plain JS module without types
import * as job from "../../scripts/line-history/prop-leads.mjs";

const game = (
  id: string,
  week: number,
  away: string,
  home: string,
  spread = "0",
  gametime = "16:25",
) => ({
  espn: `${id}.0`,
  week: String(week),
  away_team: away,
  home_team: home,
  spread_line: spread,
  gametime,
});
const snap = (week: number, team: string, pfr: string, position: string, off = 0, def = 0) => ({
  week: String(week),
  team,
  pfr_player_id: pfr,
  player: pfr,
  position,
  offense_pct: String(off),
  defense_snaps: String(def),
});
const weeks = [1, 2, 3, 4];
const ctx = job.nflContext({
  games: [
    game("9", 5, "WAS", "NYG", "3.5"),
    game("8", 5, "NYG", "SEA", "-7"),
    game("7", 5, "SEA", "NYG", "0", "13:00"),
  ],
  snaps: [
    ...weeks.map((w) => snap(w, "WAS", "Tackle", "T", 1)),
    ...weeks.map((w) => snap(w, "NYG", "Edge", "DE", 0, 50)),
    ...weeks.slice(0, 3).map((w) => snap(w, "WAS", "Slot", "WR", 0.5)),
  ],
  stats: [
    ...weeks.slice(0, 3).map((w) => ({
      player_id: "slot",
      week: String(w),
      receiving_yards: "20",
      target_share: "0.1",
    })),
    { player_id: "star", week: "4", receiving_yards: "130", target_share: "0.3" },
    { player_id: "qb", week: "2", carries: "4", attempts: "30" },
    { player_id: "qb", week: "3", carries: "6", attempts: "25" },
    // left early: not counted. Week 5 is the game being bet
    { player_id: "qb", week: "4", carries: "0", attempts: "3" },
    { player_id: "qb", week: "5", carries: "20", attempts: "30" },
  ],
  rosters: [
    ["qb", "QB", "Run Passer Jr."],
    ["rb", "RB", "Big Back"],
    ["slot", "WR", "Slot Guy"],
    ["star", "WR", "Star Wideout"],
    ["k", "K", "Any Kicker"],
  ].map(([gsis_id, position, full_name]) => ({
    gsis_id,
    position,
    full_name,
    team: "WAS",
    week: "4",
    status: "ACT",
  })),
  injuries: [{ gsis_id: "ot", week: "5", report_status: "Out" }],
  players: [
    { gsis_id: "ot", pfr_id: "Tackle", weight: "310" },
    { gsis_id: "de", pfr_id: "Edge", weight: "250" },
    { gsis_id: "slot", pfr_id: "Slot", weight: "190" },
    { gsis_id: "rb", pfr_id: "", weight: "230" },
  ],
});
const g = { id: "9", date: "2026-10-04T20:25Z", name: "WSH @ NYG" };
const leads = (row: unknown[]) => job.nflLeads(g, row, ctx).map((l: unknown[]) => l[0]);

describe("NFL prop leads", () => {
  it("finds each rule from earlier weeks only", () => {
    expect(leads(["Run Passer", "WSH", "Carries", 4.5, -110, -110])).toEqual(["qb-carries"]);
    expect(leads(["Run Passer", "WSH", "Carries", 5.5, -110, -110])).toEqual(["qb-carries-other"]);
    expect(leads(["Run Passer", "WSH", "Carries", 3.5, -110, -110])).toEqual([]);
    expect(leads(["Run Passer", "WSH", "Rush yds", 34.5, -110, -110])).toEqual(["running-qb"]);
    expect(leads(["Run Passer", "WSH", "Rush yds", 34.5, -130, 105])).toEqual([]);
    expect(leads(["Big Back", "WSH", "Rush yds", 60.5, -110, -110])).toEqual(["big-back"]);
    expect(leads(["Big Back", "WSH", "Rush+Rec yds", 80.5, -110, -110])).toEqual(["line-out"]);
    expect(leads(["Slot Guy", "WSH", "Receptions", 2.5, -110, -110])).toEqual(["first-back"]);
    // the cuts of December 26, 2026
    expect(leads(["Slot Guy", "WSH", "Receptions", 2.5, 105, -135])).toEqual([]);
    const home = (row: unknown[]) =>
      job
        .nflLeads({ id: "7", date: "2026-10-04T17:00Z", name: "SEA @ NYG" }, row, homeCtx)
        .map((l: unknown[]) => l[0]);
    const homeCtx = {
      ...ctx,
      game: () => ({ ...ctx.game("7"), home_team: "WAS", spread_line: "-4", home_rest: "7" }),
    };
    expect(home(["Run Passer", "WSH", "Rush yds", 34.5, -110, -110])).toEqual(["running-qb-other"]);
    expect(home(["Any Kicker", "WSH", "FGs made", 1.5, -125, 100])).toEqual(["dog-kicker"]);
    expect(home(["Any Kicker", "WSH", "FGs made", 1.5, -140, 110])).toEqual([]);
  });
  it("skips the 100-yard rule for a 3+ point underdog, and takes his kicker's over", () => {
    const row = ["Star Wideout", "WSH", "Receptions", 6.5, -110, -110];
    expect(leads(row)).toEqual([]);
    expect(leads(["Any Kicker", "WSH", "FGs made", 1.5, -105, -125])).toEqual(["dog-kicker"]);
  });
  it("in the playoffs, swaps the quarterback carries unders for a running quarterback's over", () => {
    const at = (week: number, line: number, over = -110) =>
      job
        .nflLeads(g, ["Run Passer", "WSH", "Carries", line, over, -110], {
          ...ctx,
          game: () => ({ ...ctx.game("9"), week: String(week) }),
        })
        .map((l: unknown[]) => [l[0], l[1]]);
    // he averages 10 by then (4, 6 and 20)
    expect(at(18, 4.5)).toEqual([["qb-carries", "under"]]);
    expect(at(19, 4.5)).toEqual([["playoff-qb-carries", "over"]]);
    expect(at(22, 4.5, 120)).toEqual([["playoff-qb-carries", "over"]]);
    expect(at(19, 4.5, -165)).toEqual([]);
    // a pocket passer: neither side
    const pocket = { ...ctx, game: () => ({ ...ctx.game("9"), week: "19" }), qbCarries: () => 2 };
    expect(job.nflLeads(g, ["Run Passer", "WSH", "Carries", 4.5, -110, -110], pocket)).toEqual([]);
  });
  it("in the playoffs, tracks a top receiver's yards over when his team gets 6+", () => {
    const at = (week: number, spread: string, avg: number, over = -110) =>
      job
        .nflLeads(g, ["Star Wideout", "WSH", "Rec yds", 70.5, over, -110], {
          ...ctx,
          game: () => ({ ...ctx.game("9"), week: String(week), spread_line: spread }),
          catches: () => avg,
          topReceiver: () => true,
        })
        .map((l: unknown[]) => [l[0], l[1]]);
    expect(at(19, "7", 6)).toEqual([["playoff-top-wr", "over"]]);
    expect(at(19, "5.5", 6)).toEqual([]);
    expect(at(19, "7", 4.5)).toEqual([]);
    expect(at(19, "7", 6, -140)).toEqual([]);
    expect(at(18, "7", 6)).toEqual([]);
  });
  it("means the top receiver who can play", () => {
    const wr = (id: string, name: string) => ({
      gsis_id: id,
      position: "WR",
      full_name: name,
      team: "WAS",
      week: "18",
      status: "ACT",
    });
    const rows = (id: string, n: number) =>
      [1, 2, 3].map((w) => ({ player_id: id, week: String(w), receptions: String(n) }));
    const make = (out: boolean) =>
      job.nflContext({
        games: [],
        snaps: [],
        stats: [...rows("a", 7), ...rows("b", 5)],
        rosters: [wr("a", "First Guy"), wr("b", "Second Guy")],
        injuries: out ? [{ gsis_id: "a", week: "19", report_status: "Out" }] : [],
        players: [],
      });
    expect(make(false).topReceiver("WAS", "a", 19)).toBe(true);
    expect(make(false).topReceiver("WAS", "b", 19)).toBe(false);
    expect(make(true).topReceiver("WAS", "b", 19)).toBe(true);
  });
  it("week 18 on a resting team: no unders on the backs, and sitting out isn't a missed game", () => {
    const make = (rested: string[]) =>
      job.nflContext({
        games: [game("18", 18, "WAS", "NYG", "3.5")],
        snaps: [16, 17]
          .map((w) => snap(w, "WAS", "Slot", "WR", 0.5))
          .concat(snap(18, "WAS", "Other", "WR", 0.5), snap(16, "WAS", "Back", "RB", 0.5)),
        stats: [{ player_id: "rb", week: "16", receiving_yards: "10", target_share: "0.1" }],
        rosters: [
          {
            gsis_id: "rb",
            position: "RB",
            full_name: "Big Back",
            team: "WAS",
            week: "4",
            status: "ACT",
          },
        ],
        injuries: [],
        players: [
          { gsis_id: "slot", pfr_id: "Slot", weight: "190" },
          { gsis_id: "rb", pfr_id: "Back", weight: "210" },
        ],
        rested: new Set(rested),
      });
    const g = { id: "18", date: "2027-01-10T18:00Z" };
    const row = ["Big Back", "WSH", "Receptions", 2.5, -110, -110];
    expect(job.nflLeads(g, row, make([])).map((l: unknown[]) => l[0])).toEqual(["first-back"]);
    expect(job.nflLeads(g, row, make(["WAS"]))).toEqual([]);
    expect(make([]).missed("WAS", "slot", 19)).toBe(1);
    expect(make(["WAS"]).missed("WAS", "slot", 19)).toBe(0);
    expect(make(["WAS"]).resting("WAS", 18)).toBe(true);
    expect(make(["WAS"]).resting("WAS", 19)).toBe(false);
  });
  it("waits for a price", () => {
    expect(leads(["Run Passer", "WSH", "Carries", 4.5, null, null])).toEqual([]);
  });
});

describe("NBA prop leads", () => {
  const nba = { teamDays: () => ["2026-12-26", "2026-12-27"], lastLine: () => 8.5 };
  const n = {
    id: "1",
    date: "2026-12-27T23:00Z",
    name: "WSH @ CLE",
    away: { abbr: "WSH" },
    home: { abbr: "CLE" },
  };
  const of = (row: unknown[]) => job.nbaLeads(n, row, nba).map((l: unknown[]) => l[0]);
  it("needs a back-to-back, a road game and a playable price", () => {
    expect(of(["Center", "CLE", "Blocks", 1.5, 100, -120])).toEqual(["b2b-blocks"]);
    expect(of(["Center", "CLE", "Blocks", 0.5, 100, -120])).toEqual([]);
    expect(of(["Center", "CLE", "Blocks", 0.5, -140, 110])).toEqual(["b2b-blocks"]);
    expect(of(["Center", "CLE", "Blocks", 1.5, 150, -190])).toEqual([]);
    expect(of(["Wing", "WSH", "Reb+Ast", 9.5, -110, -110])).toEqual(["line-jump"]);
    expect(of(["Wing", "CLE", "Reb+Ast", 9.5, -110, -110])).toEqual([]);
  });
});

describe("NBA players back from a long absence", () => {
  const days = () => ["2026-12-20", "2026-12-24", "2026-12-27"];
  const file = (through: string) => ({
    teams: { WSH: { through, missed: { "Big Man Jr.": 7, Wing: 4 } } },
  });
  const of = (through: string, name: string, away = "WSH") =>
    job
      .nbaLeads(
        { id: "1", date: "2026-12-27T23:00Z", name: "", away: { abbr: away }, home: { abbr: "X" } },
        [name, "WSH", "Rebounds", 6.5, -110, -110],
        { teamDays: days, lastLine: () => null, missed: job.missedOf(file(through), days) },
      )
      .map((l: unknown[]) => l[0]);
  it("takes his rebounds under after 6+ missed games, road and home apart", () => {
    expect(of("2026-12-24", "Big Man")).toEqual(["long-absence"]);
    expect(of("2026-12-24", "Big Man", "CLE")).toEqual(["long-absence-other"]);
    expect(of("2026-12-24", "Wing")).toEqual([]);
  });
  it("waits when the box scores are a game behind: he may already be back", () => {
    expect(of("2026-12-20", "Big Man")).toEqual([]);
  });
});

describe("saving and grading", () => {
  const upcoming = (line: number) => [
    { ...g, props: [["Run Passer", "WSH", "Carries", line, -110, -120]] },
  ];
  const add = (prev: unknown[], line: number, at: string) =>
    job.addPicks({
      prev,
      league: "nfl",
      upcoming: upcoming(line),
      leadsOf: (x: unknown, r: unknown[]) => job.nflLeads(x, r, ctx),
      now: new Date(at),
    });
  it("keeps the first line and price, and adds nothing after kickoff", () => {
    const a = add([], 5.5, "2026-10-03T12:00Z");
    expect(add(a, 4.5, "2026-10-04T12:00Z")).toEqual(a);
    expect(add([], 5.5, "2026-10-04T21:00Z")).toEqual([]);
  });
  it("grades from the finished game and voids a player who didn't play", () => {
    const a = add([], 5.5, "2026-10-03T12:00Z");
    const done = new Map([
      ["9", { props: [["Run Passer", "WSH", "Carries", 5.5, -110, -120, 4]] }],
    ]);
    const [p] = job.gradePicks(a, done, new Date("2026-10-05T12:00Z"));
    expect([p.result, p.actual]).toEqual(["win", 4]);
    expect(job.gradePicks(a, new Map(), new Date("2026-10-05T12:00Z"))[0].result).toBeUndefined();
    const [v] = job.gradePicks(a, new Map(), new Date("2026-10-08T12:00Z"));
    expect(v.result).toBe("void");
    expect(leadRecord([p, v] as LeadPick[])).toMatchObject({ wins: 1, losses: 0 });
  });
  it("reads quoted CSV fields", () => {
    expect(job.parseCsv('a,b\n"x, y",2\n', ["a"])).toEqual([{ a: "x, y" }]);
  });
  it("has one entry per lead", () => {
    expect(new Set(LEADS.map((l) => l.key)).size).toBe(LEADS.length);
  });
});

describe("solo tackles above his usual line", () => {
  const fits = (line: number, posted: number[]) =>
    job
      .nflLeads(g, ["Edge", "NYG", "Tackles", line, 110, -140], ctx, undefined, true, () => posted)
      .map((l: unknown[]) => l[0]);
  it("needs two earlier lines and a line a quarter tackle above their average", () => {
    expect(fits(4.5, [3.5, 3.5])).toEqual(["solo-tackles"]);
    expect(fits(4.5, [3.5])).toEqual([]);
    expect(fits(3.5, [3.5, 3.5, 3.5])).toEqual([]);
    expect(fits(2.5, [3.5, 3.5])).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import {
  claxPulse,
  claxSeasonOf,
  claxStatusText,
  withSavedLines,
  type ClaxGame,
} from "@/lib/clax/clax";

const t = (id: string) => ({
  id,
  abbr: id,
  name: id,
  short: id,
  nickname: "",
  color: "#000000",
  logo: "",
  confId: "",
});
const game = (over: Partial<ClaxGame>): ClaxGame => ({
  id: "1",
  date: "2026-02-14T17:00Z",
  status: "final",
  statusDetail: "Final",
  period: 4,
  clock: "",
  part: "reg",
  neutral: false,
  conference: false,
  home: { team: t("150"), score: 14, periods: [] },
  away: { team: t("118"), score: 11, periods: [] },
  ...over,
});

describe("college lacrosse", () => {
  it("names the season by its spring", () => {
    expect(claxSeasonOf(new Date("2026-12-19T00:00Z"))).toBe(2027);
    expect(claxSeasonOf(new Date("2026-04-01T00:00Z"))).toBe(2026);
    expect(claxSeasonOf(new Date("2026-06-10T00:00Z"))).toBe(2027);
  });
  it("shows quarters and overtimes", () => {
    expect(claxStatusText(game({ status: "live", period: 3, clock: "8:12" }))).toBe("Q3 8:12");
    expect(claxStatusText(game({ period: 5 }))).toBe("Final/OT");
  });
  it("fills the owner's saved line only where ESPN has none", () => {
    const [g] = withSavedLines([game({})], {
      book: "DraftKings",
      games: { "1": [-2.5, 23.5, -150, 125] },
    });
    expect(g.odds?.spread).toBe(-2.5);
    expect(g.odds?.mlAway).toBe(125);
    const espn = game({ odds: { spread: -1.5, total: 22.5, mlHome: -130, mlAway: 110 } });
    expect(
      withSavedLines([espn], { games: { "1": [-2.5, 23.5, -150, 125] } })[0].odds?.spread,
    ).toBe(-1.5);
  });
  it("tallies favorites and totals", () => {
    const p = claxPulse([game({ odds: { spread: -2.5, total: 23.5, mlHome: -150, mlAway: 125 } })]);
    expect(p.favWin).toEqual({ n: 1, w: 1 });
    expect(p.favAts).toEqual({ n: 1, w: 1 });
    expect(p.overs).toEqual({ n: 1, w: 1 });
  });
});

describe("NCAA season file rows", () => {
  it("turns a saved row into a game with the NCAA's teams and ranks and ESPN's logos", async () => {
    const { gameFromRow } = await import("@/lib/clax/clax.server");
    const g = gameFromRow(
      [
        "6305432",
        "2026-04-25T16:00Z",
        "final",
        "duke",
        15,
        "6",
        "syracuse",
        9,
        "",
        "Final/OT",
        "/game/6305432",
      ],
      {
        duke: ["Duke", "Duke Blue Devils", "ACC"],
        syracuse: ["Syracuse", "Syracuse Orange", "ACC"],
      },
    );
    expect(g.status).toBe("final");
    expect(g.home.team.id).toBe("duke");
    expect(g.home.rank).toBe(6);
    expect(g.away.rank).toBeUndefined();
    // ESPN's logo, the same as college football and basketball
    expect(g.home.team.logo).toBe("https://a.espncdn.com/i/teamlogos/ncaa/500/150.png");
    expect(g.period).toBe(5);
  });
});

describe("placeholder faceoff times", () => {
  it("treats an early-morning Eastern time as no time", async () => {
    const { gameFromRow } = await import("@/lib/clax/clax.server");
    const row = (start: string) =>
      [String(start), start, "final", "duke", 15, "", "syracuse", 9, "", "FINAL", ""] as [
        string,
        string,
        string,
        string,
        number,
        string,
        string,
        number,
        string,
        string,
        string,
      ];
    const placeholder = gameFromRow(row("2026-02-14T06:00Z"), {});
    expect(placeholder.noTime).toBe(true);
    expect(placeholder.date).toBe("2026-02-14T17:00:00Z");
    expect(gameFromRow(row("2026-02-14T18:00Z"), {}).noTime).toBeUndefined();
    expect(gameFromRow(row("2026-02-14"), {}).noTime).toBe(true);
  });
});

describe("lacrosse game places", () => {
  it("uses the sheets' place, else the home town, and the NCAA's own sites for its last rounds", async () => {
    const { gameFromRow, withPlaces } = await import("@/lib/clax/clax.server");
    const row = (id: string, day: string, home: string, away: string) =>
      [id, `${day}T18:00Z`, "final", home, 10, "", away, 8, "", "FINAL", ""] as [
        string,
        string,
        string,
        string,
        number,
        string,
        string,
        number,
        string,
        string,
        string,
      ];
    const games = [
      gameFromRow(row("1", "2026-03-01", "duke", "syracuse"), {}),
      gameFromRow(row("2", "2026-03-14", "providence", "duke"), {}),
      gameFromRow(row("3", "2026-05-23", "princeton", "duke"), {}),
      gameFromRow(row("4", "2026-05-25", "princeton", "notre-dame"), {}),
    ];
    const out = withPlaces(games, { "2": "Farmingdale, NY" });
    expect(out[0].location).toBe("Durham, NC");
    expect(out[1].location).toBe("Farmingdale, NY");
    // the 2026 semifinals and final at Scott Stadium
    expect(out[2].location).toBe("Charlottesville, VA");
    expect(out[3].venue).toBe("Scott Stadium");
  });
});

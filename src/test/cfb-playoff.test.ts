import { describe, expect, it } from "vitest";
import { fillPlayoff } from "@/lib/cfb/playoff";
import { rekeyCollegeTeams } from "@/lib/cfb/cfb";
import { isFarOff, upcomingDays } from "@/components/shared/UpcomingByDay";
import type { Game } from "@/data/shared/games";

const TBD = ["cfb--2", "cfb--1"];
const team = (id: string) => ({ id, city: id, name: "", abbr: id }) as never;
const g = (id: string, note: string, away: string, home: string, o: object = {}): Game =>
  ({
    id,
    note: `College Football Playoff ${note}`,
    awayTeamId: away,
    homeTeamId: home,
    status: "scheduled",
    quarters: { away: [], home: [] },
    teamRefs: [team(away), team(home)],
    fcs: [away, home].some((t) => TBD.includes(t)),
    ...o,
  }) as unknown as Game;
const won = (away: number, home: number) => ({
  status: "final",
  quarters: { away: [away], home: [home] },
});
const quarters = (rose: object = {}) => [
  g("fiesta", "Quarterfinal at the Fiesta Bowl", "mia", "utah", {
    awayRank: 7,
    homeRank: 2,
    ...won(20, 30),
  }),
  g("cotton", "Quarterfinal at the Cotton Bowl", "iowa", "nd", {
    awayRank: 11,
    homeRank: 3,
    ...won(10, 24),
  }),
  g("peach", "Quarterfinal at the Peach Bowl", "byu", "uga", {
    awayRank: 8,
    homeRank: 1,
    ...won(7, 31),
  }),
  g("rose", "Quarterfinal at the Rose Bowl", "tex", "wake", {
    awayRank: 5,
    homeRank: 4,
    kickoffIso: "2027-01-02T21:00Z",
    ...rose,
  }),
];
const orange = (o = {}) => g("orange", "Semifinal at the Orange Bowl", "cfb--2", "uga", o);
const sugar = (o = {}) => g("sugar", "Semifinal at the Sugar Bowl", "nd", "utah", o);
const title = g("title", "National Championship", "cfb--2", "cfb--1");
const by = (games: Game[]) => new Map(fillPlayoff(games).map((x) => [x.id, x]));

describe("college football playoff as it fills in", () => {
  it("says whose winner an open side gets, and hides the title game before the first semifinal", () => {
    const out = by([...quarters(), orange(), sugar(), title]);
    expect(out.get("orange")?.from).toEqual({
      away: { teams: ["tex", "wake"], when: "2027-01-02T21:00Z" },
    });
    expect(out.get("orange")?.teamRefs?.map((t) => t.id)).toEqual(["cfb--2", "uga", "tex", "wake"]);
    expect(out.get("sugar")).toMatchObject({ awayTeamId: "nd", homeTeamId: "utah" });
    expect(out.has("title")).toBe(false);
  });

  it("puts the winner in as soon as the quarterfinal is final, before ESPN does", () => {
    const o = by([...quarters(won(28, 21)), orange(), sugar(), title]).get("orange")!;
    expect(o).toMatchObject({ awayTeamId: "tex", homeTeamId: "uga", awayRank: 5, fcs: false });
    expect(o.from).toBeUndefined();
  });

  it("shows the title game once one semifinal is over, then fills both sides", () => {
    const semi = { awayTeamId: "tex", teamRefs: [team("tex"), team("uga")] };
    const q = quarters(won(28, 21));
    const one = by([...q, orange({ ...semi, ...won(10, 20) }), sugar(), title]).get("title")!;
    expect([one.awayTeamId, one.homeTeamId]).toEqual(["cfb--2", "uga"]);
    expect(one.from?.away?.teams).toEqual(["nd", "utah"]);
    const both = by([...q, orange({ ...semi, ...won(10, 20) }), sugar(won(3, 0)), title]);
    expect(both.get("title")).toMatchObject({ awayTeamId: "nd", homeTeamId: "uga", fcs: false });
  });

  it("leaves a season with no playoff games alone", () => {
    const games = [g("x", "", "a", "b", { note: "Ethos Citrus Bowl" })];
    expect(fillPlayoff(games)).toBe(games);
  });
});

describe("days further out than a week", () => {
  const now = Date.parse("2027-01-02T02:00Z"); // Friday, January 1, Eastern
  it("shows the date until the day is inside the week, then the weekday", () => {
    const games = [
      { at: "2027-01-02T21:00Z" },
      { at: "2027-01-15T00:30Z", later: true },
      { at: "2027-01-20T00:30Z" },
    ];
    const labels = (t: number) =>
      upcomingDays(
        games,
        (x) => x.at,
        (x) => Boolean(x.later),
        t,
      ).map((d) => d.label);
    expect(labels(now)).toEqual(["Sat", "Jan 14"]);
    expect(labels(Date.parse("2027-01-08T15:00Z"))).toEqual(["Sat", "Thu"]);
    expect(isFarOff("2027-01-15T00:30Z", Date.parse("2027-01-07T15:00Z"))).toBe(true);
  });
});

it("keeps the school's name when the odds list the team without it", () => {
  const nd = { id: "87", abbreviation: "ND", name: "Fighting Irish" };
  const [t] = rekeyCollegeTeams({
    team: { ...nd, location: "Notre Dame", displayName: "Notre Dame Fighting Irish" },
    odds: { team: { ...nd, displayName: "Notre Dame Fighting Irish" } },
  });
  expect(t.city).toBe("Notre Dame");
});

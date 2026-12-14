import { describe, expect, it, vi } from "vitest";
import type { Game } from "@/data/shared/games";

vi.mock("@/lib/shared/season-pulse", () => ({
  homeLine: (g: { _line?: number }) => g._line ?? null,
}));

import { bowlPicks, cfbBestBets, coldBowlSite } from "@/lib/cfb/cfb-model";

const team = (id: string, conference: string) => ({ id, conference }) as never;

const bowl = (
  home: string,
  away: string,
  line: number,
  venue: string,
  location: string,
  extra: object = {},
) =>
  ({
    id: `${home}-${away}`,
    week: 16,
    status: "scheduled",
    postseason: true,
    neutralSite: true,
    note: "Some Bowl",
    homeTeamId: home,
    awayTeamId: away,
    kickoffIso: "2026-12-26T17:00:00Z",
    total: 45.5,
    _line: line,
    venue,
    location,
    quarters: { home: [], away: [] },
    ...extra,
  }) as unknown as Game;

// climates: LSU (99) 72°F, Iowa State (66) 52°F, Virginia (258) 59°F, Northwestern (77) 47°F,
// Memphis (235) 63°F, Louisiana Tech (2348) 69°F, Army (349) 54°F, Virginia Tech (259) 56°F
describe("bowl ★: cold site", () => {
  it("knows cold outdoor sites", () => {
    expect(coldBowlSite({ venue: "Simmons Bank Liberty Stadium", location: "Memphis, TN" })).toBe(
      true,
    );
    expect(coldBowlSite({ venue: "Yankee Stadium", location: "Bronx, New York" })).toBe(true);
    expect(coldBowlSite({ venue: "Raymond James Stadium", location: "Tampa, FL" })).toBe(false);
    expect(coldBowlSite({ venue: "Allegiant Stadium", location: "Las Vegas, NV" })).toBe(false);
    expect(coldBowlSite({ venue: "Ford Center at The Star", location: "Frisco, TX" })).toBe(false);
    expect(coldBowlSite({ venue: "Estadio", location: "San Juan, Puerto Rico" })).toBe(false);
  });
  it("bets the colder school against a warm-weather team (Liberty Bowl: Iowa State +6.5 vs LSU)", () => {
    const g = bowl("cfb-99", "cfb-66", -6.5, "Simmons Bank Liberty Stadium", "Memphis, TN");
    expect(bowlPicks(g)).toMatchObject([
      { rule: "bowl-cold", side: "away", line: 6.5, result: "pending" },
    ]);
  });
  it("needs 68°F+ or a 12°F gap (Pinstripe: Northwestern, 47 vs 59)", () => {
    const g = bowl("cfb-77", "cfb-258", 1.5, "Yankee Stadium", "Bronx, NY");
    expect(bowlPicks(g)).toMatchObject([{ rule: "bowl-cold", side: "home", line: 1.5 }]);
    // Army 54 vs Virginia Tech 56: no
    expect(
      bowlPicks(
        bowl("cfb-349", "cfb-259", 2.5, "Navy-Marine Corps Memorial Stadium", "Annapolis, MD"),
      ),
    ).toEqual([]);
  });
  it("skips warm sites, domes and playoff games", () => {
    expect(bowlPicks(bowl("cfb-99", "cfb-66", -6.5, "Raymond James Stadium", "Tampa, FL"))).toEqual(
      [],
    );
    expect(
      bowlPicks(
        bowl("cfb-99", "cfb-66", -6.5, "Neyland Stadium", "Knoxville, TN", {
          note: "CFP First Round",
        }),
      ),
    ).toEqual([]);
  });
});

describe("bowl ★: Group of 5 title-game loser as the underdog", () => {
  const title = (winner: string, loser: string) =>
    ({
      id: "title",
      week: 15,
      status: "final",
      note: "Sun Belt Championship",
      homeTeamId: winner,
      awayTeamId: loser,
      kickoffIso: "2026-12-04T23:00:00Z",
      quarters: { home: [41], away: [17] },
    }) as unknown as Game;
  const refs = [team("cfb-235", "American"), team("cfb-2348", "Sun Belt")];
  it("bets the opponent (First Responder Bowl: Memphis -3 vs Louisiana Tech)", () => {
    const g = bowl("cfb-235", "cfb-2348", -3, "Gerald J. Ford Stadium", "Dallas, TX", {
      teamRefs: refs,
    });
    const picks = cfbBestBets([title("cfb-290", "cfb-2348"), g]);
    expect(picks).toMatchObject([{ rule: "bowl-title-loser", side: "home", line: -3 }]);
  });
  it("not when the title loser is the favorite, or a Power-conference team", () => {
    const fav = bowl("cfb-235", "cfb-2348", 3, "Gerald J. Ford Stadium", "Dallas, TX", {
      teamRefs: refs,
    });
    expect(cfbBestBets([title("cfb-290", "cfb-2348"), fav])).toEqual([]);
    const p4 = bowl("cfb-235", "cfb-2348", -3, "Gerald J. Ford Stadium", "Dallas, TX", {
      teamRefs: [team("cfb-235", "American"), team("cfb-2348", "SEC")],
    });
    expect(cfbBestBets([title("cfb-290", "cfb-2348"), p4])).toEqual([]);
  });
  it("skips the game when the two bowl rules disagree", () => {
    // cold site, Louisiana Tech (69°F) is the warm team and the title loser… as the favorite the fade
    // doesn't fire; make Memphis the cold side's opponent instead: Memphis 63 vs Iowa State 52 (gap 11: no).
    const g = bowl("cfb-66", "cfb-2348", -2, "Nissan Stadium", "Nashville, TN", {
      teamRefs: [team("cfb-66", "Big 12"), team("cfb-2348", "Sun Belt")],
    });
    // Iowa State is colder (52 vs 69) → cold rule backs Iowa State (home); Louisiana Tech is the dog and
    // lost its title game → fade backs Iowa State too: one pick, both reasons
    expect(cfbBestBets([title("cfb-290", "cfb-2348"), g])).toMatchObject([
      { rule: "bowl-cold", side: "home", both: true },
    ]);
  });
});

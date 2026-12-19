import { describe, expect, it } from "vitest";
import { spreadFavorite } from "@/lib/shared/spread-favorite";
import type { Team } from "@/data/shared/teams";

const team = (id: string, abbr: string, city: string): Team =>
  ({
    id,
    abbr,
    city,
    name: "",
    conference: "",
    division: "",
    color: "",
    record: { w: 0, l: 0, t: 0 },
    pointsFor: 0,
    pointsAgainst: 0,
  }) as Team;

describe("spread favorite", () => {
  const utsa = team("cfb-2636", "UTSA", "UTSA");
  const af = team("cfb-2005", "AFA", "Air Force");
  it("matches the abbreviation exactly first", () => {
    expect(spreadFavorite("UTSA", utsa, af)).toBe(utsa);
  });
  it("matches a shorter book abbreviation (AF for Air Force's AFA)", () => {
    expect(spreadFavorite("AF", utsa, af)).toBe(af);
  });
  it("leaves it unmatched when both teams fit", () => {
    const a = team("1", "MIA", "Miami");
    const b = team("2", "MIAOH", "Miami OH");
    expect(spreadFavorite("MI", a, b)).toBeUndefined();
  });
});

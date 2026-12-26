import { describe, expect, it } from "vitest";
import { parseSpread, spreadFavorite } from "@/lib/shared/spread-favorite";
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
  it("reads codes with punctuation (TA&M for Texas A&M's TAMU)", () => {
    const uk = team("cfb-96", "UK", "Kentucky");
    const tamu = team("cfb-245", "TAMU", "Texas A&M");
    const parsed = parseSpread("TA&M -16.5");
    expect(parsed).toEqual(["TA&M", "-16.5"]);
    expect(spreadFavorite(parsed![0], uk, tamu)).toBe(tamu);
  });
});

describe("codes with a hyphen", () => {
  it("reads Miami (Ohio), M-OH", () => {
    expect(parseSpread("M-OH -2.5")).toEqual(["M-OH", "-2.5"]);
    expect(parseSpread("LAC -3")).toEqual(["LAC", "-3"]);
    expect(parseSpread("BUF-3")).toEqual(["BUF", "-3"]);
  });
});

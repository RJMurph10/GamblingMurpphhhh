import { describe, expect, it } from "vitest";
import { tooEarly } from "@/lib/nba/nba-model";

describe("NBA totals sit out the season's first ten days", () => {
  it("from 2027-28, and not after that", () => {
    const opening = "2027-10-19T23:30Z";
    expect(tooEarly("2027-10-19T23:30Z", opening)).toBe(true);
    expect(tooEarly("2027-10-28T23:00Z", opening)).toBe(true);
    expect(tooEarly("2027-10-30T00:00Z", opening)).toBe(false);
  });
  it("leaves this season as it was shown", () => {
    expect(tooEarly("2026-10-22T23:30Z", "2026-10-20T23:30Z")).toBe(false);
    expect(tooEarly("2027-10-22T23:30Z", undefined)).toBe(false);
  });
});

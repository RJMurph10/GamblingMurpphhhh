import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { CfbBigFavorites } from "@/components/cfb/CfbBigFavorites";
import { bigFavoriteBet, bigFavoriteTeam, type BigFavoritesFile } from "@/lib/cfb/big-favorites";
import { starsOf, TIER_RULES } from "@/lib/shared/star-tiers";

const file = JSON.parse(
  readFileSync("scripts/cfb/big-favorites-backtest.json", "utf8"),
) as BigFavoritesFile;
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: file }) }));

describe("college football favorites of 35+", () => {
  it("has stars that match the saved record, one star at most", () => {
    for (const [kind, rule] of [
      ["half", "cfb-big-half"],
      ["team", "cfb-big-team"],
    ] as const) {
      const r = Object.values(file.record[kind]!);
      const t = TIER_RULES[rule];
      expect([t.won, t.lost]).toEqual([
        r.reduce((n, x) => n + x[0], 0),
        r.reduce((n, x) => n + x[1], 0),
      ]);
      expect(Math.abs(r.reduce((n, x) => n + x[3], 0) - t.units)).toBeLessThan(0.2);
      expect(starsOf(rule)).toBe(1);
    }
  });

  it("finds the school and words the bet", () => {
    const teams = [
      { city: "Miami", name: "Hurricanes" },
      { city: "Miami OH", name: "RedHawks" },
      { city: "Penn State", name: "Nittany Lions" },
    ];
    expect(bigFavoriteTeam("Miami (FL) Hurricanes", teams)?.city).toBe("Miami");
    expect(bigFavoriteTeam("Penn State Nittany Lions", teams)?.city).toBe("Penn State");
    expect(bigFavoriteBet({ kind: "half", line: -24.5 })).toBe("−24.5 1st half");
    expect(bigFavoriteBet({ kind: "team", line: 52.5 })).toBe("Over 52.5 points");
  });

  it("shows the record by season", () => {
    render(<CfbBigFavorites />);
    expect(screen.getByText("122-70")).toBeTruthy();
    expect(screen.getByText("101-64")).toBeTruthy();
  });
});

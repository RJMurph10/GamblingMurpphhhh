import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CollegeFutures } from "@/components/shared/CollegeFutures";
import { MARKETS, newerFutures, readFutures, savedFutures } from "@/lib/shared/college-futures";
import raw from "@/data/shared/brackets.json";
import { BracketView } from "@/components/shared/Bracket";
import {
  finalFour,
  pairOf,
  pointsOf,
  roundStart,
  VERSIONS,
  yearsOf,
  type BracketData,
} from "@/lib/shared/bracket";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined }) }));

const data = raw as unknown as BracketData;
const ORDER = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];

describe("March Madness brackets", () => {
  it("every saved bracket is complete, and each winner played in the game it won", () => {
    for (const [key, e] of Object.entries(data.past)) {
      expect(
        e.teams.map((t) => t[2]),
        key,
      ).toEqual([...ORDER, ...ORDER, ...ORDER, ...ORDER]);
      for (const b of [...VERSIONS.map((v) => e.picks[v]), ...(e.results ? [e.results] : [])]) {
        expect(b).toHaveLength(63);
        for (let r = 0; r < 6; r++)
          for (let i = 0; i < 32 >> r; i++) expect(pairOf(b, r, i)).toContain(b[roundStart(r) + i]);
      }
      expect(e.picks.upsets[62], key).not.toBe(e.picks.safe[62]);
    }
  });

  it("scores 10-20-40-80-160-320", () => {
    const e = data.past["m2026"]!;
    expect(pointsOf(e.results!, e.results!)).toBe(1920);
    const missed = [...e.results!];
    missed[62] = -1;
    missed[0] = -1;
    expect(pointsOf(missed, e.results!)).toBe(1920 - 330);
    expect(finalFour(e.results!)).toHaveLength(4);
  });

  it("knows who really won", () => {
    const champ = (k: string) => data.past[k]!.teams[data.past[k]!.results![62]!]![1];
    expect([champ("m2024"), champ("m2025"), champ("w2023"), champ("w2025")]).toEqual([
      "UConn",
      "Florida",
      "LSU",
      "UConn",
    ]);
    expect(yearsOf(data, "cbb")).not.toContain(2020);
  });

  it("opens on the coming tournament and shows a past year graded", () => {
    render(<BracketView league="cbb" />);
    if (yearsOf(data, "cbb").includes(2027)) expect(screen.getByText("Our champion")).toBeTruthy();
    else expect(screen.getByText(/Selection Sunday, March 14/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2024" } });
    expect(screen.getByText("Our champion")).toBeTruthy();
    expect(screen.getAllByText("Backtest").length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("tab", { name: "Final Four" }));
    expect(screen.getByText("Championship")).toBeTruthy();
  });
});

describe("college basketball futures", () => {
  it("chances add up and never grow from one stage to the next", () => {
    for (const league of ["cbb", "wcbb"] as const) {
      const teams = readFutures(savedFutures(league));
      const total = (k: (typeof MARKETS)[number]["key"]) =>
        teams.reduce((s, t) => s + t.chance[k], 0);
      expect(total("champion")).toBeCloseTo(1, 1);
      expect(total("final")).toBeCloseTo(2, 1);
      expect(total("finalFour")).toBeCloseTo(4, 1);
      expect(total("field")).toBeGreaterThan(63);
      expect(total("field")).toBeLessThanOrEqual(76.01);
      for (const t of teams)
        for (let i = 1; i < MARKETS.length; i++)
          expect(t.chance[MARKETS[i]!.key]).toBeLessThanOrEqual(t.chance[MARKETS[i - 1]!.key]);
    }
  });

  it("uses the newer copy, and the real field over a simulated one", () => {
    const a = savedFutures("cbb");
    const later = { ...a, through: "2099-01-01" };
    expect(newerFutures(a, undefined)).toBe(a);
    expect(newerFutures(a, later)).toBe(later);
    const real = { ...a, fieldSet: true };
    expect(newerFutures(real, { ...later, fieldSet: false })).toBe(real);
  });

  it("opens on the odds and switches to the bracket", () => {
    render(<CollegeFutures league="wcbb" />);
    expect(screen.getByText("How it works")).toBeTruthy();
    fireEvent.click(screen.getByText("Fair odds"));
    expect(screen.getByText(/no house cut/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Bracket" }));
    expect(screen.getByLabelText("Year")).toBeTruthy();
  });
});

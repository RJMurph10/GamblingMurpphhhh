import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import raw from "@/data/shared/brackets.json";
import { BracketPage } from "@/components/shared/Bracket";
import {
  finalFour,
  pairOf,
  pointsOf,
  roundStart,
  VERSIONS,
  yearsOf,
  type BracketData,
} from "@/lib/shared/bracket";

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
    render(<BracketPage league="cbb" />);
    if (yearsOf(data, "cbb").includes(2027)) expect(screen.getByText("Our champion")).toBeTruthy();
    else expect(screen.getByText(/Selection Sunday, March 14/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2024" } });
    expect(screen.getByText("Our champion")).toBeTruthy();
    expect(screen.getAllByText("Backtest").length).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole("tab", { name: "Final Four" }));
    expect(screen.getByText("Championship")).toBeTruthy();
  });
});

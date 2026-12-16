import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { UpcomingByDay, upcomingDays } from "@/components/shared/UpcomingByDay";

interface G {
  id: string;
  at: string;
}
const games: G[] = [
  { id: "c", at: "2026-12-17T00:30:00Z" }, // Wed Dec 16, 7:30 PM ET
  { id: "a", at: "2026-12-16T23:00:00Z" }, // Wed Dec 16, 6 PM ET
  { id: "d", at: "2026-12-18T01:00:00Z" }, // Thu Dec 17, 8 PM ET
  { id: "far", at: "2026-12-30T01:00:00Z" }, // past the 7 days
];

describe("upcoming games panel (every league)", () => {
  it("groups by Eastern day, at most 7 days out", () => {
    const days = upcomingDays(games, (g) => g.at);
    expect(days.map((d) => [d.weekday, d.date, d.games.map((g) => g.id)])).toEqual([
      ["Wed", "Dec 16", ["a", "c"]],
      ["Thu", "Dec 17", ["d"]],
    ]);
  });

  it("shows Dec 16 · N games, day tabs, and only Time / Matchup / Spread / Total", () => {
    render(
      <UpcomingByDay
        games={games}
        startOf={(g) => g.at}
        idOf={(g) => g.id}
        cells={(g) => ({ matchup: `M-${g.id}`, spread: "-3.5", total: "220.5" })}
      />,
    );
    expect(screen.getByText("Dec 16 · 2 games")).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Time",
      "Matchup",
      "Spread",
      "Total",
    ]);
    expect(screen.getByText("M-a")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thu" }));
    expect(screen.getByText("Dec 17 · 1 game")).toBeTruthy();
    expect(screen.queryByText("M-a")).toBeNull();
  });
});

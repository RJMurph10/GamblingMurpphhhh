import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className }: { children: ReactNode; className?: string }) => (
    <a className={className}>{children}</a>
  ),
}));

const bulls = { id: "4", abbr: "CHI", name: "Chicago Bulls", color: "#ce1141" };
const heat = { id: "14", abbr: "MIA", name: "Miami Heat", color: "#98002e" };
const game = (id: string, hs: number, as: number, spread: number, total: number) => ({
  id,
  date: `2026-11-0${id}T00:00:00Z`,
  status: "final",
  statusDetail: "Final",
  period: 4,
  clock: "0:00",
  part: "regular",
  home: { team: bulls, score: hs },
  away: { team: heat, score: as },
  odds: { spread, total },
});
const games = [
  { ...game("0", 120, 90, -9.5, 215.5), part: "pre" },
  game("1", 110, 100, -4.5, 220.5),
  game("2", 101, 104, -2.5, 210.5),
];

vi.mock("@/lib/nba/use-nba", () => ({
  useNbaSchedule: () => ({ games, isLoading: false }),
  useNbaStandings: () => ({ rows: [], isLoading: false }),
  useNbaPrior: () => [],
  useNbaRoster: () => ({ data: [], isLoading: false }),
  useNbaPlayerIndex: () => ({ data: undefined, isLoading: false }),
  useNbaTeams: () => ({ teams: [bulls, heat] }),
}));

import { NbaTeamDetail, nbaLineRecord } from "@/components/nba/NbaTeamDetail";

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NbaTeamDetail team={bulls as never} />
    </QueryClientProvider>,
  );

describe("NBA team page, NFL layout", () => {
  it("counts the tiles from the team's side", () => {
    const r = nbaLineRecord(games as never, { id: "4", abbr: "CHI" });
    expect(r.su).toEqual({ w: 1, l: 1, t: 0 });
    expect(r.ats).toEqual({ w: 1, l: 1, p: 0 }); // won by 10 laying 4.5; lost by 3 laying 2.5
    expect(r.ou).toEqual({ o: 0, u: 2, p: 0 });
    expect(r.avgVsSpread).toBeCloseTo((5.5 + -5.5) / 2);
  });
  it("shows the name, the NFL record tiles and the tabs", () => {
    renderPage();
    expect(screen.getByText("Chicago Bulls")).toBeTruthy();
    expect(screen.getByText("Moneyline")).toBeTruthy();
    expect(screen.getAllByText("Spread").some((e) => e.className.includes("label-mono"))).toBe(
      true,
    );
    expect(screen.getByRole("tab", { name: "Stats" })).toBeTruthy();
    // the team's own spread, colored by the cover (NFL schedule colors)
    expect(screen.getByText("-4.5").closest("td")!.className).toContain("text-green-500");
    expect(screen.getByText("-2.5").closest("td")!.className).toContain("text-red-500");
    expect(screen.getByText("220.5").className).toContain("text-red-500");
    // preseason games are left off
    expect(screen.queryByText("-9.5")).toBeNull();
  });
  it("loads a past season from the picker", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("Season"), { target: { value: "2025-26" } });
    await waitFor(() => expect(screen.getByText("2025-26 · closing lines")).toBeTruthy());
    await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(80));
    for (const name of ["Schedule", "Stats", "Roster"])
      expect(screen.getByRole("tab", { name })).toBeTruthy();
  });
});

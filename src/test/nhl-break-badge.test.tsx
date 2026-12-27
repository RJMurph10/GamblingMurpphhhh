import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
import { NhlLiveScoreboard } from "@/components/nhl/NhlLiveRink";

const side = (id: string, score: number) => ({
  team: { id, abbr: id, name: id, short: id, color: "#123456", logo: "" },
  score,
  periods: [],
});
const game = (statusDetail: string, clock: string) =>
  ({
    id: "1",
    date: "2026-12-26T22:00Z",
    status: "live",
    statusDetail,
    period: 1,
    clock,
    away: side("TB", 0),
    home: side("FLA", 1),
  }) as never;

it("says the period is over once during a break, and shows the clock during play", () => {
  const { unmount } = render(
    <NhlLiveScoreboard game={game("End of 1st Period", "0:00")} plays={[]} />,
  );
  expect(screen.getAllByText(/End of 1st/i)).toHaveLength(1);
  unmount();
  render(<NhlLiveScoreboard game={game("12:34 - 1st", "12:34")} plays={[]} />);
  expect(screen.getByText(/1st 12:34/)).toBeTruthy();
});

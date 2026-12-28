import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { CbbModelRow } from "@/lib/cbb/cbb-model";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...(p as object)}>{children}</a>,
}));
vi.mock("@/components/cbb/CbbBits", () => ({ CbbLogo: () => <span data-testid="logo" /> }));

import { openBets } from "./open-bets";
import { CbbBestBetBanner, cbbBestBets } from "@/components/cbb/CbbBestBetBanner";

const team = (abbr: string, confId = "1") =>
  ({ id: abbr, abbr, short: abbr, name: abbr, confId }) as never;
function row(over: Partial<CbbModelRow>): CbbModelRow {
  return {
    game: { id: "1", home: { team: team("LA") }, away: { team: team("ULM") } } as never,
    pred: { total: 141.2, margin: 4 } as never,
    moneyline: { pick: "home", prob: 0.6, result: null, units: null },
    spread: null,
    total: null,
    best: null,
    ...over,
  };
}

describe("college basketball best bet on the game page", () => {
  it("lists the total ★ with the model total", () => {
    const b = cbbBestBets(
      row({
        best: { pick: "over", line: 134.5, edge: 6.7, result: null, rule: "edge", clv: null, stars: 1 },
      }),
    );
    expect(b).toHaveLength(1);
    expect(b[0].bet.text).toBe("Over 134.5");
    expect(b[0].why).toContain("Model total 141.2");
  });

  it("gives the spread ★ from the picked side, and a conference under", () => {
    const b = cbbBestBets(
      row({
        spread: { pick: "away", line: -8.5, edge: 6.2, result: "win", clv: null, stars: 1 },
        best: { pick: "under", line: 130, edge: 0, result: null, rule: "conf", clv: null, stars: 1 },
      }),
    );
    expect(b.map((x) => x.bet.text)).toEqual(["Under 130", "ULM +8.5"]);
    expect(b[1].result).toBe("win");
  });

  it("renders nothing without a ★", () => {
    const { container } = render(<CbbBestBetBanner row={row({})} />);
    expect(container.innerHTML).toBe("");
    render(
      <CbbBestBetBanner
        row={row({
          best: { pick: "over", line: 134.5, edge: 7, result: null, rule: "edge", clv: null, stars: 1 },
        })}
      />,
    );
    openBets();
    expect(screen.getByText("★ Best bet")).toBeTruthy();
    expect(screen.getByText("Over 134.5")).toBeTruthy();
  });
});

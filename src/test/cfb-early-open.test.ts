import { describe, expect, it, vi } from "vitest";
import type { Game } from "@/data/shared/games";

// the spread isn't needed: only the early-unders total pick is checked
vi.mock("@/lib/shared/season-pulse", () => ({ homeLine: () => null }));

import { cfbBestBets } from "@/lib/cfb/cfb-model";

const game = (open: number | undefined, total: number, pts: [number, number]) =>
  ({
    id: "e",
    week: 1,
    status: "final",
    homeTeamId: "cfb-1",
    awayTeamId: "cfb-2",
    kickoffIso: "2026-08-29T17:00:00Z",
    total,
    odds: open === undefined ? {} : { totalOpen: open },
    quarters: { home: [pts[0]], away: [pts[1]] },
  }) as unknown as Game;

describe("early-season unders at the opening total", () => {
  it("bets and grades the under at the opener", () => {
    // opened 52.5, closed 48.5, 50 points: a win at the opener (a loss at the close)
    const [p] = cfbBestBets([game(52.5, 48.5, [30, 20])]);
    expect(p).toMatchObject({ rule: "early", side: "under", line: 52.5, result: "win" });
  });

  it("uses the current total when there's no opener", () => {
    const [p] = cfbBestBets([game(undefined, 48.5, [30, 20])]);
    expect(p).toMatchObject({ rule: "early", line: 48.5, result: "loss" });
  });
});

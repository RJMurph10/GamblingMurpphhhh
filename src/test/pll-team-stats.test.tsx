import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import fixture from "./fixtures/pll-2026.json";
import ts2026 from "@/data/pll-team-stats-2026.json";
import pbp2026 from "@/data/pll-pbp-2026.json";
import ts2025 from "@/data/pll-team-stats-2025.json";
import pbp2025 from "@/data/pll-pbp-2025.json";
import ts2021 from "@/data/pll-team-stats-2021.json";
import pbp2021 from "@/data/pll-pbp-2021.json";
import ts2022 from "@/data/pll-team-stats-2022.json";
import pbp2022 from "@/data/pll-pbp-2022.json";
import ts2023 from "@/data/pll-team-stats-2023.json";
import pbp2023 from "@/data/pll-pbp-2023.json";
import ts2024 from "@/data/pll-team-stats-2024.json";
import pbp2024 from "@/data/pll-pbp-2024.json";
import { fetchPllSeason } from "@/lib/pll/pll.server";
import { teamStatsForGame, type PllTeamStatsFile } from "@/lib/pll/team-stats";
import { PllTeamStats } from "@/components/pll/PllTeamStats";

afterEach(() => vi.unstubAllGlobals());

const file = ts2026 as unknown as PllTeamStatsFile;

/** Games with a team sheet but no play-by-play sheet. */
const NO_PBP = new Set(["6_27 Chrome vs Whipsnakes.xlsx"]);

async function season2026() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (String(url).includes("/teams") ? fixture.teams : fixture.scoreboard),
    })),
  );
  return fetchPllSeason(2026);
}

const val = (rows: ReturnType<typeof teamStatsForGame>, key: string) =>
  rows!.find((r) => r.key === key)!;

describe("PLL team stats (2026)", () => {
  it("covers every finished summer game, with ESPN's final score", async () => {
    const s = await season2026();
    const summer = s.games.filter(
      (g) => g.status === "final" && (g.phase === "regular" || g.phase === "playoffs"),
    );
    expect(summer.length).toBe(53);
    expect(file.games.length).toBe(53);
    for (const g of summer) {
      const rows = teamStatsForGame(file, g);
      expect(rows, `${g.date} ${g.home.teamId}-${g.away.teamId}`).not.toBeNull();
      const score = val(rows, "score");
      expect([score.away, score.home], g.date).toEqual([g.away.score, g.home.score]);
    }
  });

  it.each([
    [2021, ts2021, pbp2021, 42],
    [2022, ts2022, pbp2022, 46],
    [2023, ts2023, pbp2023, 46],
    [2024, ts2024, pbp2024, 45],
    [2025, ts2025, pbp2025, 45],
    [2026, ts2026, pbp2026, 53],
  ])(
    "%i adds up: 1-point + 2 × 2-point goals = score, the play-by-play's final, the same file names",
    (_, tsFile, pbpFile, games) => {
      const f = tsFile as unknown as PllTeamStatsFile;
      expect(f.games.length).toBe(games);
      const keys = f.fields.map((x) => x[0]);
      const at = (k: string) => keys.indexOf(k);
      const pbp = new Map(
        (pbpFile as { games: { file: string; final: number[] }[] }).games.map((g) => [g.file, g]),
      );
      for (const g of f.games) {
        for (const side of [0, 1]) {
          const n = (k: string) => g.stats[at(k)][side] as number | null;
          // 2021 didn't track 1-point goals: the score still leaves room for the 2-pointers
          if (n("g1") === null)
            expect(n("score")! - 2 * n("g2")!, g.file).toBeGreaterThanOrEqual(0);
          else expect(n("g1")! + 2 * n("g2")!, g.file).toBe(n("score"));
        }
        if (NO_PBP.has(g.file)) continue;
        expect(pbp.has(g.file), g.file).toBe(true);
        expect(g.stats[at("score")], g.file).toEqual(pbp.get(g.file)!.final);
      }
    },
  );

  it("renders a game's team stats", async () => {
    const s = await season2026();
    const g = s.games.find((x) => x.status === "final" && x.phase === "playoffs")!;
    const rows = teamStatsForGame(file, g)!;
    render(<PllTeamStats rows={rows} />);
    expect(screen.getByText("Team stats")).toBeTruthy();
    expect(screen.getByText("Faceoffs Won")).toBeTruthy();
    expect(screen.getAllByText("Power Play").length).toBe(2); // the section and its row
  });
});

/** MLB's ★ unders on totals (totals model, new home starter, wind in at Wrigley): posted picks, and this season's backtests before them. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BackfillPick } from "@/lib/shared/backfill";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { mlbSpotLines, type GameRef, type LinePick } from "@/lib/shared/model-tabs";
import { backfillLinePicks, gameFinder } from "@/lib/shared/prop-picks";

const RULES = ["mlb-under", "mlb-new-starter", "mlb-wrigley"];

/** `lines` (the season's graded calls) with these picks added. */
export function useWithMlbSpots(
  lines: LinePick[],
  refs: GameRef[],
  season: Record<string, BackfillPick[]>,
): { picks: LinePick[]; spots: LinePick[]; loading: boolean } {
  const q = useQuery({
    queryKey: ["live-picks", "mlb"],
    queryFn: () => getLivePicks({ data: { league: "mlb" } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return useMemo(() => {
    const find = gameFinder(refs);
    const posted = mlbSpotLines(q.data ?? [], (id) => find({ gameId: id }));
    const had = new Set(posted.map((p) => p.game.id));
    const spots = [
      ...posted,
      ...backfillLinePicks(season, find, RULES).filter((p) => !had.has(p.game.id)),
    ];
    return { picks: spots.length ? [...lines, ...spots] : lines, spots, loading: q.isLoading };
  }, [lines, refs, season, q.data, q.isLoading]);
}

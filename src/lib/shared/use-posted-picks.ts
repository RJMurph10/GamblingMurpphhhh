import { useQuery } from "@tanstack/react-query";
import type { LivePick } from "./live-results";
import { getLivePicks } from "./live-results.functions";

/** This season's picks as they were logged, for grading at the number posted (posted-lines.ts). */
export function usePostedPicks(league: "nba" | "cbb" | "wnba"): LivePick[] | null {
  const q = useQuery({
    queryKey: ["live-picks", league],
    queryFn: () => getLivePicks({ data: { league } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return Array.isArray(q.data) ? q.data : null;
}

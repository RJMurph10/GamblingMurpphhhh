import { useQuery } from "@tanstack/react-query";
import { getLineGame } from "@/lib/shared/all-lines.functions";
import type { LineLeague } from "@/lib/shared/all-lines";

/** One game's saved lines for the Markets tab's "All lines" (any league). */
export const useLineGame = (
  league: LineLeague,
  home: string,
  away: string,
  when: string,
  eventId?: string,
) =>
  useQuery({
    queryKey: ["line-game", league, home, away, when, eventId],
    queryFn: () => getLineGame({ data: { league, home, away, when, eventId } }),
    enabled: Boolean(home && away && when),
    // nothing saved yet: look again in a minute instead of keeping "none"
    staleTime: (q) => (q.state.data ? 10 * 60_000 : 60_000),
    refetchInterval: (q) => (q.state.data ? false : 60_000),
    retry: 1,
  });

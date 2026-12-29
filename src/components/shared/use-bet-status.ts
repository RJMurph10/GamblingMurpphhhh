/** Live status for a day's top bets, and results as soon as each game is final. */
import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { betStatus, finishBet, gameOf, type BetStatus } from "@/lib/shared/bet-status";
import { getDayGames, type TodayGame } from "@/lib/shared/live-leagues.functions";
import type { LivePropLeague } from "@/lib/shared/live-props.server";
import { getLiveProps } from "@/lib/shared/prop-history.functions";
import type { TopBet } from "@/lib/shared/top-bets";

const PROP_LEAGUES = ["nfl", "nba", "nhl", "mlb", "wnba", "cfb"];
const DAY = 86_400_000;

export function useBetStatus(list: TopBet[], day: string | null, now: number | null) {
  // only while a bet from the last day has started and has no result
  const open = list.filter((b) => {
    const age = (now ?? 0) - Date.parse(b.when);
    return !b.result && age > -5 * 60_000 && age < DAY;
  });
  const on = Boolean(day && now && open.length);
  const q = useQuery({
    queryKey: ["day-games", day],
    queryFn: () => getDayGames({ data: { day: day! } }) as Promise<TodayGame[]>,
    enabled: on,
    refetchInterval: 20_000,
    staleTime: 15_000,
  });
  const games = q.data;
  const props = new Map<string, { league: LivePropLeague; id: string; final: boolean }>();
  if (on && games)
    for (const b of open) {
      const g = b.player && PROP_LEAGUES.includes(b.league) ? gameOf(b, games) : undefined;
      if (g && g.state !== "pre")
        props.set(`${b.league}|${g.id}`, {
          league: b.league as LivePropLeague,
          id: g.id,
          final: g.state === "post",
        });
    }
  const want = [...props];
  const boxes = useQueries({
    queries: want.map(([, w]) => ({
      queryKey: ["live-props", w.league, w.id],
      queryFn: () => getLiveProps({ data: { league: w.league, id: w.id } }),
      refetchInterval: 20_000,
      staleTime: 10_000,
    })),
    combine: (all) => all.map((x) => x.data ?? null),
  });
  const keys = want.map(([k]) => k).join();
  return useMemo(() => {
    const ids = keys.split(",");
    const status = new Map<string, BetStatus>();
    const bets = list.map((b) => {
      if (b.result || !games) return b;
      const g = gameOf(b, games);
      if (!g) return b;
      const box = b.player ? boxes[ids.indexOf(`${b.league}|${g.id}`)] : null;
      // the scoreboard can say final a moment before the box score does: grade on the finished one only
      const done = finishBet(b, g, !b.player || box?.state === "post" ? box?.stats : undefined);
      if (!done.result) {
        const s = betStatus(b, g, box?.stats);
        if (s) status.set(b.key, s);
      }
      return done;
    });
    return { bets, status };
  }, [list, games, boxes, keys]);
}

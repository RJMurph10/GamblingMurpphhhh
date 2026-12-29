import { createServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  fetchLiveLeagues,
  fetchTodayGames,
  fetchWeekLeagues,
  type TodayGame,
} from "./live-leagues.server";

/** The ids of the leagues with a game in progress (nfl, cfb…). */
export const getLiveLeagues = createServerFn({ method: "GET" }).handler(() => fetchLiveLeagues());

/** Live league ids, checked every minute (an empty set until the first answer). */
export function useLiveLeagues(): Set<string> {
  const q = useQuery({
    queryKey: ["live-leagues"],
    queryFn: () => getLiveLeagues(),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
  return new Set(q.data ?? []);
}

/** Every league's games today (Eastern date): live, upcoming and final. */
export const getTodayGames = createServerFn({ method: "GET" }).handler(() => fetchTodayGames());

/** The same for one Eastern day: today, or yesterday while its late games finish. */
export const getDayGames = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ day: z.string().regex(/^\d{4}-\d\d-\d\d$/) }).parse(d))
  .handler(({ data }) => fetchTodayGames(data.day));

/** Today's games, re-checked every 30 seconds (every 15 while one is live). */
export function useTodayGames() {
  return useQuery({
    queryKey: ["today-games"],
    queryFn: () => getTodayGames() as Promise<TodayGame[]>,
    refetchInterval: (q) =>
      (q.state.data as TodayGame[] | undefined)?.some((g) => g.state === "in") ? 15_000 : 60_000,
    staleTime: 15_000,
  });
}

/** The leagues with a game in the next six days (not counting today). */
export const getWeekLeagues = createServerFn({ method: "GET" }).handler(() => fetchWeekLeagues());

export function useWeekLeagues() {
  return useQuery({
    queryKey: ["week-leagues"],
    queryFn: () => getWeekLeagues(),
    staleTime: 30 * 60_000,
    retry: 1,
  });
}
export type { TodayGame };

/**
 * One year of ★ bets, past seasons and this one, and each day's top ten. The calendar's tabs and the Top Bets
 * page both read it, so their numbers always agree.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { easternDayOf } from "@/lib/shared/home-dates";
import {
  joinBets,
  notLive,
  readPastBets,
  readPreseason,
  type PastBets,
} from "@/lib/shared/past-bets";
import { topDays, type TopBet } from "@/lib/shared/top-bets";
import { getTopFile } from "@/lib/shared/top-bets.functions";

/**
 * Bets that add to a league's live season instead of giving way to it: every year's preseason, spring training and Summer
 * League bets, and this season's games from before a new rule went live (this-season.json, a backtest).
 */
export function usePreseasonBets() {
  return useQuery({
    queryKey: ["past-bets", "preseason"],
    queryFn: async (): Promise<TopBet[]> => {
      const read = async (name: string) => {
        const res = await fetch(`/data/past-bets/${name}.json`);
        if (!res.ok) throw new Error(`${name} bets: ${res.status}`);
        return (await res.json()) as PastBets;
      };
      const [pre, now] = await Promise.all([read("preseason"), read("this-season")]);
      return [...readPreseason(pre), ...readPastBets(now)];
    },
    staleTime: Infinity,
    retry: 2,
  });
}

export function useYearBets(year: string, live: TopBet[], now: number | null) {
  const on = Boolean(year);
  const pre = usePreseasonBets();
  const past = useQuery({
    queryKey: ["past-bets", year],
    queryFn: async (): Promise<TopBet[]> => {
      const res = await fetch(`/data/past-bets/${year}.json`);
      // no file: a year with nothing finished yet
      if (res.status === 404 || !/json/.test(res.headers.get("content-type") ?? "")) return [];
      if (!res.ok) throw new Error(`past bets ${year}: ${res.status}`);
      return readPastBets((await res.json()) as PastBets);
    },
    staleTime: Infinity,
    enabled: on,
    retry: 2,
  });
  const file = useQuery({
    queryKey: ["top-bets", year],
    queryFn: () => getTopFile({ data: { year } }),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled: on,
  });
  const bets = useMemo(
    () =>
      [...joinBets(past.data ?? [], live), ...notLive(pre.data ?? [], live)].filter(
        (b) => b.when && easternDayOf(b.when).startsWith(year),
      ),
    [past.data, live, year, pre.data],
  );
  const days = useMemo(
    () => (now && on ? topDays(bets, file.data, now) : new Map<string, never>()),
    [bets, file.data, now, on],
  );
  return {
    bets,
    days,
    loading: past.isLoading || file.isLoading || pre.isLoading,
    failed: past.isError || pre.isError,
  };
}

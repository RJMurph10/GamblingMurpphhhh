import { createServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { fetchLiveLeagues } from "./live-leagues.server";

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

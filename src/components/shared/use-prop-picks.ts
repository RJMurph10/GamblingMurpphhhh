/** Every prop pick a league has this season, for its model page. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCfbPropUnders } from "@/lib/cfb/cfb.functions";
import { getNbaRebSlate, getNbaRebStars } from "@/lib/nba/nba.functions";
import { getNextManUp } from "@/lib/nfl/next-man-up.functions";
import { nflSeasonOf } from "@/lib/nfl/prop-seasons";
import { getQbStars } from "@/lib/nfl/qb-stars.functions";
import { getRushUnders } from "@/lib/nfl/rush-unders.functions";
import { getWeatherUnders } from "@/lib/nfl/weather-unders.functions";
import type { BackfillLeague } from "@/lib/shared/backfill";
import { getBackfillSeason } from "@/lib/shared/backfill.functions";
import { getModelProps } from "@/lib/shared/model-props.functions";
import type { GameRef } from "@/lib/shared/model-tabs";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";
import {
  backfillPropPicks,
  cfbPropPicks,
  gameFinder,
  leadPropPicks,
  modelPropPicks,
  nflPropPicks,
  reboundPicks,
  type PropPick,
} from "@/lib/shared/prop-picks";

const FRESH = { staleTime: 15 * 60_000, retry: 1 } as const;

/** The season's backfilled picks by game id ({} until they load). */
export function useBackfillSeason(league: BackfillLeague) {
  const q = useQuery({
    queryKey: ["backfill-season", league],
    queryFn: () => getBackfillSeason({ data: { league } }),
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });
  return { games: q.data ?? {}, loading: q.isLoading };
}

const useLeads = () =>
  useQuery({ ...FRESH, queryKey: ["prop-leads"], queryFn: () => getPropLeads() });
const useModelProps = (league: "nba" | "nhl") =>
  useQuery({
    ...FRESH,
    queryKey: ["model-props", league],
    queryFn: () => getModelProps({ data: { league } }),
  });

export function useNflPropPicks(games: GameRef[]): { picks: PropPick[]; loading: boolean } {
  const season = nflSeasonOf();
  const arg = { data: { season } };
  const qb = useQuery({
    ...FRESH,
    queryKey: ["nfl-qb-stars", season],
    queryFn: () => getQbStars(arg),
  });
  const weather = useQuery({
    ...FRESH,
    queryKey: ["nfl-weather-unders", season],
    queryFn: () => getWeatherUnders(arg),
  });
  const rush = useQuery({
    ...FRESH,
    queryKey: ["nfl-rush-unders", season],
    queryFn: () => getRushUnders(arg),
  });
  const next = useQuery({
    ...FRESH,
    queryKey: ["nfl-next-man-up", season],
    queryFn: () => getNextManUp(arg),
  });
  const leads = useLeads();
  const back = useBackfillSeason("nfl");
  const picks = useMemo(() => {
    const posted = [
      ...nflPropPicks({ qb: qb.data, weather: weather.data, rush: rush.data, next: next.data }),
      ...leadPropPicks(leads.data?.picks ?? [], "nfl"),
    ];
    // a lead's own posted picks replace its backtests; another rule on the same prop keeps its own row
    return [
      ...posted,
      ...backfillPropPicks(
        back.games,
        gameFinder(games),
        posted.filter((p) => p.rule?.startsWith("lead-")),
      ),
    ];
  }, [qb.data, weather.data, rush.data, next.data, leads.data, back.games, games]);
  return { picks, loading: qb.isLoading || leads.isLoading || back.loading };
}

export function useNbaPropPicks(games: GameRef[]): { picks: PropPick[]; loading: boolean } {
  const model = useModelProps("nba");
  const leads = useLeads();
  const reb = useQuery({
    ...FRESH,
    queryKey: ["nba-reb-stars"],
    queryFn: () => getNbaRebStars(),
  });
  const slate = useQuery({
    ...FRESH,
    queryKey: ["nba-reb-slate"],
    queryFn: () => getNbaRebSlate(),
  });
  const back = useBackfillSeason("nba");
  const picks = useMemo(() => {
    const posted = [
      ...modelPropPicks(model.data?.picks ?? [], "nba"),
      ...leadPropPicks(leads.data?.picks ?? [], "nba"),
    ];
    return [
      ...posted,
      ...reboundPicks(
        reb.data?.picks ?? [],
        slate.data?.picks ?? [],
        new Set(model.data?.against ?? []),
      ),
      ...backfillPropPicks(back.games, gameFinder(games), posted),
    ];
  }, [model.data, leads.data, reb.data, slate.data, back.games, games]);
  return { picks, loading: model.isLoading || reb.isLoading || back.loading };
}

export function useNhlPropPicks(games: GameRef[]): { picks: PropPick[]; loading: boolean } {
  const model = useModelProps("nhl");
  const back = useBackfillSeason("nhl");
  const picks = useMemo(() => {
    const posted = modelPropPicks(model.data?.picks ?? [], "nhl");
    return [...posted, ...backfillPropPicks(back.games, gameFinder(games), posted)];
  }, [model.data, back.games, games]);
  return { picks, loading: model.isLoading || back.loading };
}

export function useCfbPropPicks(): { picks: PropPick[]; loading: boolean } {
  const q = useQuery({
    ...FRESH,
    queryKey: ["cfb-prop-unders"],
    queryFn: () => getCfbPropUnders(),
  });
  const picks = useMemo(() => (q.data ? cfbPropPicks(q.data) : []), [q.data]);
  return { picks, loading: q.isLoading };
}

/** WNBA and MLB: the season's backtests, until their jobs start posting. */
export function useBackfillPropPicks(league: "wnba" | "mlb", games: GameRef[]) {
  const back = useBackfillSeason(league);
  const picks = useMemo(
    () => backfillPropPicks(back.games, gameFinder(games), []),
    [back.games, games],
  );
  return { picks, loading: back.loading, season: back.games };
}

/** Every prop pick a league has this season, for its model page. */
import { useEffect, useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { getCbbModelUnders } from "@/lib/cbb/cbb-props.functions";
import { teamById } from "@/data/shared/teams";
import { useCfbSchedule } from "@/lib/cfb/use-cfb";
import { getCfbModelUnders, getCfbPropUnders } from "@/lib/cfb/cfb.functions";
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
import { getLiveProps } from "@/lib/shared/prop-history.functions";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";
import {
  backfillPropPicks,
  cbbPropPicks,
  cfbPropPicks,
  gameFinder,
  leadPropPicks,
  modelPropPicks,
  nflPropPicks,
  reboundPicks,
  retime,
  settlePicks,
  unsettledGames,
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

/** Picks on games that just ended, graded from the final box score until the grading job's own result is in. */
function useSettled(
  league: "nfl" | "nba" | "nhl" | "cfb" | "mlb" | "cbb",
  posted: PropPick[],
  games: GameRef[],
) {
  // a rescheduled game's bets follow it to the new time
  const picks = useMemo(
    () => retime(posted, games, league === "nfl" || league === "cfb"),
    [posted, games, league],
  );
  // read after the first render: the server's clock would give another answer
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  const find = useMemo(() => gameFinder(games), [games]);
  const ids = useMemo(() => (now ? unsettledGames(picks, find, now) : []), [picks, find, now]);
  const boxes = useQueries({
    queries: ids.map((id) => ({
      ...FRESH,
      queryKey: ["final-box", league, id],
      queryFn: () => getLiveProps({ data: { league, id } }),
    })),
    combine: (list) => list.map((q) => q.data ?? null),
  });
  return useMemo(() => {
    const got = new Map(ids.flatMap((id, i) => (boxes[i] ? [[id, boxes[i]] as const] : [])));
    return settlePicks(picks, find, got, now ?? 0, league === "nfl" || league === "cfb");
  }, [picks, find, ids, boxes, now, league]);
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
  const settled = useSettled("nfl", picks, games);
  return { picks: settled, loading: qb.isLoading || leads.isLoading || back.loading };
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
  const settled = useSettled("nba", picks, games);
  return { picks: settled, loading: model.isLoading || reb.isLoading || back.loading };
}

export function useNhlPropPicks(games: GameRef[]): { picks: PropPick[]; loading: boolean } {
  const model = useModelProps("nhl");
  const back = useBackfillSeason("nhl");
  const picks = useMemo(() => {
    const posted = modelPropPicks(model.data?.picks ?? [], "nhl");
    return [...posted, ...backfillPropPicks(back.games, gameFinder(games), posted)];
  }, [model.data, back.games, games]);
  const settled = useSettled("nhl", picks, games);
  return { picks: settled, loading: model.isLoading || back.loading };
}

export function useCfbPropPicks(): { picks: PropPick[]; loading: boolean } {
  const q = useQuery({
    ...FRESH,
    queryKey: ["cfb-prop-unders"],
    queryFn: () => getCfbPropUnders(),
  });
  const m = useQuery({
    ...FRESH,
    queryKey: ["cfb-model-unders"],
    queryFn: () => getCfbModelUnders(),
  });
  const picks = useMemo(() => (q.data ? cfbPropPicks(q.data, m.data) : []), [q.data, m.data]);
  const { games } = useCfbSchedule(5 * 60_000);
  const refs = useMemo(
    () =>
      games.map((g): GameRef => ({
        id: g.id.replace(/^cfb-/, ""),
        when: g.kickoffIso ?? g.date,
        away: teamById(g.awayTeamId)?.abbr ?? "",
        home: teamById(g.homeTeamId)?.abbr ?? "",
        status: g.status,
      })),
    [games],
  );
  const settled = useSettled("cfb", picks, refs);
  return { picks: settled, loading: q.isLoading || m.isLoading };
}

/** Men's college basketball: the projection model's unders, tracked. */
export function useCbbPropPicks(games: GameRef[]): { picks: PropPick[]; loading: boolean } {
  const q = useQuery({
    ...FRESH,
    queryKey: ["cbb-model-unders"],
    queryFn: () => getCbbModelUnders(),
  });
  const picks = useMemo(() => (q.data ? cbbPropPicks(q.data) : []), [q.data]);
  return { picks: useSettled("cbb", picks, games), loading: q.isLoading };
}

/** MLB: the starters' earned runs unders, posted from Opening Day, and the season's backtests before them. */
export function useMlbPropPicks(games: GameRef[]) {
  const leads = useLeads();
  const back = useBackfillSeason("mlb");
  const picks = useMemo(() => {
    const find = gameFinder(games);
    // last season's posted picks stay out of this season's record
    const posted = leadPropPicks(leads.data?.picks ?? [], "mlb").filter((p) => find(p));
    return [...posted, ...backfillPropPicks(back.games, find, posted)];
  }, [leads.data, back.games, games]);
  const settled = useSettled("mlb", picks, games);
  return { picks: settled, loading: leads.isLoading || back.loading, season: back.games };
}

/** WNBA: the season's backtests, until its job starts posting. */
export function useBackfillPropPicks(league: "wnba", games: GameRef[]) {
  const back = useBackfillSeason(league);
  const picks = useMemo(
    () => backfillPropPicks(back.games, gameFinder(games), []),
    [back.games, games],
  );
  return { picks, loading: back.loading, season: back.games };
}

/**
 * The lacrosse models' ★ bets for the day's top bets. Their season records come from the saved model files
 * (home-models.ts), which have no teams, so these load the schedules. Only mounted in season.
 */
import { useEffect, useMemo } from "react";
import { useClaxModel } from "@/lib/clax/clax-model";
import { useClaxSeason } from "@/lib/clax/use-clax";
import { linesFor } from "@/lib/pll/lines";
import { teamOf } from "@/lib/pll/pll";
import { usePllModel } from "@/lib/pll/pll-model";
import { currentPllSeason, usePllLines, usePllSeason } from "@/lib/pll/use-pll";
import { hoopsRef, laxLines } from "@/lib/shared/model-tabs";
import { rememberLogos } from "@/lib/shared/team-logos";
import { topFromLines, type TopBet } from "@/lib/shared/top-bets";

type Report = (bets: TopBet[]) => void;

export function ClaxBets({ report }: { report: Report }) {
  const model = useClaxModel();
  const { data, isLoading } = useClaxSeason();
  const bets = useMemo(() => {
    rememberLogos("clax", data.games);
    return topFromLines(
      "clax",
      laxLines(
        data.games.map((g) => ({
          ref: hoopsRef(g),
          mlHome: g.odds?.mlHome ?? null,
          mlAway: g.odds?.mlAway ?? null,
          spread: g.odds?.spread ?? null,
          total: g.odds?.total ?? null,
          every: null,
          picks: model.data?.games[g.id]?.[2] ?? [],
        })),
        "clax",
      ),
    );
  }, [data, model.data]);
  const ready = !model.isLoading && !isLoading;
  useEffect(() => {
    if (ready) report(bets);
  }, [ready, bets, report]);
  return null;
}

export function PllBets({ report }: { report: Report }) {
  const model = usePllModel();
  const seasonQ = usePllSeason(currentPllSeason());
  const lines = usePllLines();
  const season = seasonQ.data;
  const bets = useMemo(() => {
    const club = (id: string) => teamOf(season, id);
    const games = season?.games ?? [];
    rememberLogos(
      "pll",
      games.flatMap((g) => {
        const away = club(g.away.teamId);
        const home = club(g.home.teamId);
        return away && home ? [{ away: { team: away }, home: { team: home } }] : [];
      }),
    );
    return topFromLines(
      "pll",
      laxLines(
        games.map((g) => {
          const saved = linesFor(g, season, lines.data)?.latest;
          return {
            ref: {
              id: g.id,
              when: g.date,
              away: club(g.away.teamId)?.abbr ?? g.away.teamId,
              home: club(g.home.teamId)?.abbr ?? g.home.teamId,
              status: g.status,
            },
            mlHome: saved?.mlHome ?? null,
            mlAway: saved?.mlAway ?? null,
            spread: saved?.spread ?? null,
            total: saved?.total ?? null,
            every: null,
            picks: model.data?.games[g.id]?.[2] ?? [],
          };
        }),
        "pll",
      ),
    );
  }, [season, lines.data, model.data]);
  const ready = !model.isLoading && !seasonQ.isLoading && !lines.isLoading;
  useEffect(() => {
    if (ready) report(bets);
  }, [ready, bets, report]);
  return null;
}

/** College plays February to May, the PLL May to September. */
export const LAX_PROBES: [string, (p: { report: Report }) => null, months: number[]][] = [
  ["clax", ClaxBets, [2, 3, 4, 5]],
  ["pll", PllBets, [5, 6, 7, 8, 9]],
];

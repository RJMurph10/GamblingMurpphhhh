/**
 * The NFL ★ best bets on one game: picks from the live log (at the line first posted), plus any rule that fires
 * now but hasn't been logged yet. The ★ rules read the line, the forecast and last week's scores, not the
 * ratings, so this skips the past-season replays the model page runs.
 */
import { starsOf, type TierRuleId } from "@/lib/shared/star-tiers";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useKickoffForecasts } from "@/components/nfl/WatchList";
import { useLoggedBets } from "@/components/shared/GameBestBets";
import { teamById } from "@/data/shared/teams";
import type { Game } from "@/data/shared/games";
import { runModel, type ModelPick } from "@/lib/shared/game-model";
import { getLiveSchedule } from "@/lib/shared/espn.functions";
import type { GameBet } from "@/lib/shared/game-bets";
import { nflPropBets } from "@/lib/nfl/prop-bets";
import { isStrongWind } from "@/lib/nfl/wind-stars";
import { nflSeasonOf } from "@/lib/nfl/prop-seasons";
import { getQbStars } from "@/lib/nfl/qb-stars.functions";
import { getWeatherUnders } from "@/lib/nfl/weather-unders.functions";
import { getRushUnders } from "@/lib/nfl/rush-unders.functions";
import { getNextManUp } from "@/lib/nfl/next-man-up.functions";

const WHY: Partial<Record<NonNullable<ModelPick["reason"]>, string>> = {
  underdog: "Home underdog getting 7+",
  bounce: "Road team off a 29+ point loss",
  wind: "Under in 10+ mph wind",
  linc: "Calm night at the Linc: the over",
  rest: "Week 18: a playoff team rests its quarterback",
};

/** A model row's ★ picks as bets. */
export function nflRuleBets(game: Game, picks: ModelPick[]): GameBet[] {
  return picks
    .filter((p) => p.best && p.line !== undefined)
    .map((p) => {
      const team =
        p.market === "total"
          ? undefined
          : teamById(p.side === "home" ? game.homeTeamId : game.awayTeamId)?.abbr;
      const line = p.line!;
      return {
        key: p.market,
        stars: isStrongWind(p.reason === "wind" ? p.wind : null, game.kickoffIso)
          ? starsOf("nfl-wind-strong")
          : p.reason
            ? starsOf(`nfl-${p.reason}` as TierRuleId)
            : 1,
        label: "Best bet",
        text:
          p.market === "total"
            ? `${p.side === "over" ? "Over" : "Under"} ${line}`
            : `${team ?? ""} ${line === 0 ? "PK" : line > 0 ? `+${line}` : line}`,
        team,
        why: [p.reason && WHY[p.reason], p.wind ? `${Math.round(p.wind)} mph forecast` : ""]
          .filter(Boolean)
          .join(" · "),
        to: "/model",
        result: p.result === "pending" ? null : p.result,
      };
    });
}

export function useNflBets(gameId: string, scheduled: boolean, enabled: boolean): GameBet[] {
  const id = gameId.replace(/^espn-/, "");
  const logged = useLoggedBets("nfl", id, enabled);
  const schedule = useQuery({
    queryKey: ["live-schedule"],
    queryFn: () => getLiveSchedule(),
    staleTime: 60_000,
    retry: 1,
    enabled: enabled && scheduled,
  });
  const games = useMemo<Game[]>(
    () => (enabled && scheduled ? (schedule.data ?? []) : []),
    [enabled, scheduled, schedule.data],
  );
  const mine = games.find((g) => g.id.replace(/^espn-/, "") === id);
  const { forecasts } = useKickoffForecasts(games, mine?.week ?? null);
  const now = useMemo(() => {
    if (!mine) return [];
    // only this week's rows are needed; earlier weeks give the last game's margin
    const rows = runModel(games, [], [], undefined, (g) => forecasts[g.id] ?? undefined);
    const row = rows.find((r) => r.game.id === mine.id);
    return row ? nflRuleBets(mine, row.picks) : [];
  }, [games, mine, forecasts]);
  return useMemo(() => {
    const have = new Set(logged.map((b) => b.key));
    return [...logged, ...now.filter((b) => !have.has(b.key))];
  }, [logged, now]);
}

/** The NFL player-prop rules on one game, ★ and tracked (the same files the model page's panels show). */
export function useNflPropBets(game: Game | null | undefined, enabled: boolean): GameBet[] {
  const kickoff = game?.kickoffIso ?? "";
  const season = nflSeasonOf(kickoff ? new Date(kickoff) : undefined);
  const on = { staleTime: 15 * 60_000, retry: 1, enabled: enabled && Boolean(kickoff) };
  const arg = { data: { season } };
  const qb = useQuery({
    ...on,
    queryKey: ["nfl-qb-stars", season],
    queryFn: () => getQbStars(arg),
  }).data;
  const weather = useQuery({
    ...on,
    queryKey: ["nfl-weather-unders", season],
    queryFn: () => getWeatherUnders(arg),
  }).data;
  const rush = useQuery({
    ...on,
    queryKey: ["nfl-rush-unders", season],
    queryFn: () => getRushUnders(arg),
  }).data;
  const next = useQuery({
    ...on,
    queryKey: ["nfl-next-man-up", season],
    queryFn: () => getNextManUp(arg),
  }).data;
  const name = game
    ? `${teamById(game.awayTeamId)?.abbr} @ ${teamById(game.homeTeamId)?.abbr}`
    : "";
  return useMemo(
    () => (enabled && kickoff ? nflPropBets({ qb, weather, rush, next }, name, kickoff) : []),
    [enabled, kickoff, name, qb, weather, rush, next],
  );
}

import { AbbrLogo } from "@/components/shared/TeamText";
import { GradePill } from "@/components/shared/PlayerRanks";
import { rankRows, useRanks, useRankSeasons } from "@/lib/shared/player-ranks";
import { useMemo, useEffect, useState } from "react";
import { showUpcoming } from "@/lib/shared/season-window";
import { scheduleBusy } from "@/lib/shared/schedule-busy";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LiveGamesPanel, RecentGamesPanel, UpcomingGames } from "@/components/shared/GameTables";
import { QbNewsPanel } from "@/components/nfl/QbNewsPanel";
import { useKickoffForecasts } from "@/components/nfl/WatchList";
import { PageTitle, Panel, PanelHeader, StatCard, TeamLogo } from "@/components/shared/booth";
import { weekName, type Game } from "@/data/shared/games";
import { teams } from "@/data/shared/teams";
import { getLiveSchedule, getPriorSeasonResults } from "@/lib/shared/espn.functions";
import { summarizeModel, unitsText } from "@/lib/shared/game-model";
import { getNflHistory } from "@/lib/shared/history.functions";
import { readHistory, runModelWithHistory, pastRunsReady } from "@/lib/nfl/model-history";
import { buildSeasonPulse, changeTone, weekChangeText } from "@/lib/shared/season-pulse";
import { BestBetsCard, BestBetsNote } from "@/components/shared/BestBetsCard";
import { useNflPropPicks } from "@/components/shared/use-prop-picks";
import { footballRef } from "@/lib/shared/model-tabs";
import { seasonBest } from "@/lib/shared/season-best";

export const Route = createFileRoute("/nfl")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingNFL dashboard" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "description",
        content:
          "GamblingNFL home dashboard: season pulse metrics, recent games, the 32-team grid, and player leaders.",
      },
      { property: "og:title", content: "Season Pulse — GamblingNFL dashboard" },
      {
        property: "og:description",
        content:
          "Season metrics, live and upcoming games, recent results, team grid, and player leaders in one view.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const {
    data: liveGames,
    isLoading: scheduleLoading,
    isError: scheduleError,
  } = useQuery({
    queryKey: ["live-schedule"],
    queryFn: () => getLiveSchedule(),
    // while a game is on (or about to start): refresh score and scoring transition together; otherwise
    // once a minute (nothing changes between games, and the server reuses its copy anyway)
    refetchInterval: (q) => (scheduleBusy(q.state.data ?? []) ? 1_500 : 60_000),
    staleTime: 30_000,
    retry: 1,
  });

  // Never substitute the hardcoded sample schedule when ESPN is unavailable.
  const source: Game[] = liveGames ?? [];
  const isLive = source.length > 0;
  const toTimestamp = (g: (typeof source)[number]) => {
    if (g.kickoffIso) return new Date(g.kickoffIso).getTime();
    const d = g.date?.replace(/^[A-Za-z]+,\s*/, "") || "";
    const t = g.time?.replace(/\s*ET$/, "") || "";
    return new Date(`${d} 2026 ${t}`).getTime() || 0;
  };

  const recent = source
    .filter((g) => g.status === "final")
    .sort((a, b) => b.week - a.week || toTimestamp(b) - toTimestamp(a))
    .slice(0, 5);
  const live = source.filter((g) => g.status === "live");

  // Season Pulse: the model's record and units (flat 1u), plus the league's average total.
  const pulse = useMemo(() => buildSeasonPulse(source), [source]);
  // Last season's scores give the model a head start in the first weeks.
  const priorQuery = useQuery({
    queryKey: ["prior-season-results"],
    queryFn: () => getPriorSeasonResults(),
    staleTime: 12 * 60 * 60_000,
    retry: 1,
  });
  const priorSeason = useMemo(() => priorQuery.data ?? [], [priorQuery.data]);
  const historyQuery = useQuery({
    queryKey: ["nfl-history-v2"],
    queryFn: () => getNflHistory(),
    staleTime: 60 * 60_000,
    retry: 1,
  });
  // next week's kickoff forecasts: 10+ mph wind makes the under a ★ best bet (counted in the cards)
  const slateWeek = useMemo(() => {
    const open = source.filter((g) => g.status !== "final").map((g) => g.week);
    return open.length ? Math.min(...open) : null;
  }, [source]);
  const { forecasts } = useKickoffForecasts(source, slateWeek);
  const { history, current, runOptions } = useMemo(() => {
    const { games, currentSeason, upcoming, qbRows } = readHistory(historyQuery.data);
    return {
      runOptions: { qbRows },
      history: games.filter((h) => h.season < currentSeason),
      current: {
        season: currentSeason,
        games: games.filter((h) => h.season === currentSeason),
        upcoming,
        forecasts,
      },
    };
  }, [historyQuery.data, forecasts]);
  // wait (a moment, once) for this browser's saved past-season replays, so the model isn't rerun from scratch
  const [runsReady, setRunsReady] = useState(false);
  useEffect(() => {
    void pastRunsReady().then(() => setRunsReady(true));
  }, []);
  const modelRows = useMemo(
    () => (runsReady ? runModelWithHistory(source, priorSeason, history, current, runOptions) : []),
    [runsReady, source, priorSeason, history, current, runOptions],
  );
  // Accuracy cards grade every game; the units card follows the best bets (what it would bet).
  const model = useMemo(() => summarizeModel(modelRows, "predictions"), [modelRows]);
  const bets = useMemo(() => summarizeModel(modelRows, "bets"), [modelRows]);
  const refs = useMemo(() => source.map(footballRef), [source]);
  const props = useNflPropPicks(refs);
  const best = useMemo(
    () =>
      seasonBest(
        bets.overall,
        props.picks,
        bets.previous && {
          lines: bets.previous.overall,
          at: new Date(Date.now() - 7 * 86_400_000),
        },
      ),
    [bets, props.picks],
  );
  const prev = model.previous;
  const pctChange = (now: number | null, before: number | null | undefined) =>
    now !== null && before !== null && before !== undefined
      ? Math.round((now - before) * 10) / 10
      : null;
  const winner = model.byMarket.moneyline;
  const winChange = pctChange(winner.winPct, prev?.byMarket.moneyline.winPct);
  const coverChange = pctChange(model.byMarket.spread.winPct, prev?.byMarket.spread.winPct);
  const totalChange = pctChange(model.byMarket.total.winPct, prev?.byMarket.total.winPct);
  const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(1));
  const rec = (r: { wins: number; losses: number; pushes: number }) =>
    `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""}`;
  const note = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");

  return (
    <>
      <section className="mb-6">
        <PageTitle
          eyebrow={isLive ? "Home dashboard · 2026 live schedule" : "Home dashboard"}
          title="Season Pulse"
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Win rate · model"
            value={fmt(winner.winPct)}
            unit={winner.winPct === null ? undefined : "%"}
            note={
              scheduleLoading
                ? "Loading…"
                : note(weekChangeText(winChange), `${rec(winner)} picking winners`)
            }
            tone={changeTone(winChange)}
          />
          <StatCard
            label="Totals · model"
            value={fmt(model.byMarket.total.winPct)}
            unit={model.byMarket.total.winPct === null ? undefined : "%"}
            note={
              scheduleLoading
                ? "Loading…"
                : note(
                    weekChangeText(totalChange),
                    `${rec(model.byMarket.total)} O/U`,
                    pulse.avgTotal.value !== null && pulse.avgTotalLine !== null
                      ? `games avg ${pulse.avgTotal.value.toFixed(1)} vs line ${pulse.avgTotalLine.toFixed(1)}`
                      : undefined,
                  )
            }
            tone={changeTone(totalChange)}
          />
          <StatCard
            label="Cover % · model"
            value={fmt(model.byMarket.spread.winPct)}
            unit={model.byMarket.spread.winPct === null ? undefined : "%"}
            note={
              scheduleLoading
                ? "Loading…"
                : note(weekChangeText(coverChange), `${rec(model.byMarket.spread)} ATS`)
            }
            tone={changeTone(coverChange)}
          />
          <BestBetsCard
            best={best}
            every={model.overall.units}
            loading={scheduleLoading || props.loading}
          />
        </div>
        <BestBetsNote best={best} loading={scheduleLoading || props.loading} />
        {pulse.throughWeek !== null ? (
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
            Through {weekName(pulse.throughWeek).replace("Week", "week")} · flat 1u per pick at
            closing ESPN odds ·{" "}
            <Link to="/model" className="text-acc">
              Model picks →
            </Link>
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 lg:col-span-8 space-y-6">
          <LiveGamesPanel games={live} />

          {showUpcoming(source.map((g) => ({ when: g.kickoffIso, status: g.status }))) ? (
            <UpcomingGames games={source} />
          ) : null}

          <RecentGamesPanel
            games={recent}
            allGamesTo="/games"
            emptyText={
              scheduleLoading
                ? "Loading games from ESPN…"
                : scheduleError
                  ? "Could not load games from ESPN. Try refreshing shortly."
                  : "No completed NFL games are currently available from ESPN."
            }
          />
        </section>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <QbNewsPanel />
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Team grid</h2>
            <p className="label-mono mb-3">32 clubs · tap to open</p>
            <div className="grid grid-cols-4 gap-2">
              {teams.slice(0, 12).map((team) => (
                <Link
                  key={team.id}
                  to="/teams/$teamId"
                  params={{ teamId: team.id }}
                  className="glass grid aspect-square place-items-center rounded-xl hover:glow"
                  style={{ boxShadow: `inset 0 0 0 1px ${team.color}44` }}
                >
                  <TeamLogo team={team} className="size-9" />
                </Link>
              ))}
            </div>
            <Link
              to="/teams"
              className="mt-3 block text-center font-mono text-[10px] uppercase tracking-wider text-acc"
            >
              + all 32 teams
            </Link>
          </Panel>
        </aside>
      </div>

      <TopPlayers />
    </>
  );
}

/** This season's five best grades, from the Players page. */
function TopPlayers() {
  const season = useRankSeasons("nfl").data?.[0]?.[0];
  const file = useRanks("nfl", season).data;
  const top = useMemo(() => (file ? rankRows(file, "ALL").slice(0, 5) : []), [file]);
  if (!file || !top.length) return null;
  return (
    <section className="mt-6">
      <Panel padded={false}>
        <PanelHeader
          title="Top players"
          aside={
            <Link to="/players" className="font-mono text-[11px] text-acc">
              View all →
            </Link>
          }
        />
        <ul className="divide-y divide-line/5">
          {top.map((p) => (
            <li key={p.id || p.name} className="flex items-center gap-3 px-4 py-2.5">
              <AbbrLogo league="nfl" abbr={p.team} className="size-6" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {p.id ? (
                    <Link
                      to="/players/$playerId"
                      params={{ playerId: p.id }}
                      className="hover:text-acc"
                    >
                      {p.name}
                    </Link>
                  ) : (
                    p.name
                  )}
                </span>
                <span className="block text-[11px] text-mute">
                  {p.pos} ·{" "}
                  {(file.cols[p.pos] ?? [])
                    .slice(0, 3)
                    .map((c, i) => `${p.stats[i]} ${c}`)
                    .join(" · ")}
                </span>
              </span>
              <GradePill grade={p.grade} />
            </li>
          ))}
        </ul>
      </Panel>
    </section>
  );
}

import { useMemo } from "react";
import { PllModelPulse, PllModelRecord } from "@/components/pll/PllModel";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { PllLinesNote, PllLogo, PllSourceNote } from "@/components/pll/PllBits";
import { PllChampionships, PllTotals } from "@/components/pll/PllHistory";
import { PllDashGames, PllUpcomingGames } from "@/components/pll/PllDashGames";
import { PllAwards, PllLeaders } from "@/components/pll/PllPlayers";
import { linesSummary } from "@/lib/pll/lines";
import {
  isPllClubId,
  conferenceOf,
  PLL_CONFERENCES_FROM,
  standings,
  type PllConference,
  type PllStanding,
} from "@/lib/pll/pll";
import { currentPllSeason, usePllLines, usePllSeason } from "@/lib/pll/use-pll";

export const Route = createFileRoute("/pll/")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingPLL dashboard" },
      {
        name: "description",
        content:
          "PLL dashboard: games with spreads, moneylines and totals, results against the lines, standings, leaders and league history.",
      },
    ],
  }),
  component: PllDashboard,
});

function StandingsPanel({ title, rows }: { title: string; rows: PllStanding[] }) {
  return (
    <Panel padded={false}>
      <PanelHeader title={title} aside={<span className="label-mono">W-L · diff</span>} />
      {rows.length ? (
        <div className="divide-y divide-line/5">
          {rows.map((r, i) => {
            const diff = r.gf - r.ga;
            return (
              <Link
                key={r.team.id}
                to="/pll/teams/$teamId"
                params={{ teamId: r.team.id }}
                className="flex items-center gap-3 px-4 py-2 hover:bg-line/5"
              >
                <span className="w-4 font-mono text-[10px] text-faint">{i + 1}</span>
                <PllLogo team={r.team} className="size-5" />
                <span className="min-w-0 flex-1 truncate text-sm">{r.team.short}</span>
                <span className="font-mono text-xs tabular-nums text-mute">
                  {r.w}-{r.l}
                </span>
                <span
                  className={`w-8 text-right font-mono text-[11px] tabular-nums ${diff > 0 ? "text-win" : diff < 0 ? "text-loss" : "text-mute"}`}
                >
                  {diff > 0 ? "+" : ""}
                  {diff}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">
          No regular-season games yet.
        </p>
      )}
    </Panel>
  );
}

function PllDashboard() {
  const season = currentPllSeason();
  const q = usePllSeason(season);
  const linesQ = usePllLines();
  const s = q.data;
  const lines = linesQ.data ?? null;
  const table = useMemo(() => (s ? standings(s) : []), [s]);
  const ls = useMemo(() => linesSummary(s, lines), [s, lines]);
  // national-team and all-star games share ESPN's PLL feed; the dashboard lists club games only
  const clubGames = useMemo(
    () => (s?.games ?? []).filter((g) => isPllClubId(g.home.teamId) && isPllClubId(g.away.teamId)),
    [s],
  );
  const live = useMemo(() => clubGames.filter((g) => g.status === "live"), [clubGames]);
  const upcoming = useMemo(
    () => clubGames.filter((g) => g.status === "scheduled").slice(0, 6),
    [clubGames],
  );
  const recent = useMemo(
    () =>
      [...clubGames]
        .filter((g) => g.status === "final")
        .reverse()
        .slice(0, 6),
    [clubGames],
  );
  const conferences = season >= PLL_CONFERENCES_FROM;
  const byConf = (c: PllConference) => table.filter((r) => conferenceOf(r.team.id, season) === c);
  const clubs = (s?.teams ?? []).filter((t) => isPllClubId(t.id));
  const hasLines = ls.games > 0;

  return (
    <>
      <section className="mb-6">
        <PageTitle eyebrow={`Home dashboard · PLL ${season}`} title="Season Pulse" />
        <PllModelPulse season={season} />
        <p className="-mt-3 font-mono text-[10px] uppercase tracking-wider text-faint">
          Model picks every game with a saved line · flat 1u a pick at DraftKings&apos; price ·{" "}
          <Link to="/pll/games" className="text-acc">
            All games →
          </Link>
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 space-y-6 lg:col-span-8">
          {live.length ? (
            <PllDashGames
              title="Live"
              games={live}
              season={s}
              lines={lines}
              emptyText=""
              aside={<span className="label-mono text-acc">now</span>}
            />
          ) : null}
          {upcoming.length ? <PllUpcomingGames games={upcoming} season={s} lines={lines} /> : null}
          <PllDashGames
            title="Recent games"
            stacked
            games={recent}
            season={s}
            lines={lines}
            emptyText={q.isLoading ? "Loading games from ESPN…" : "No games yet."}
            aside={
              <Link to="/pll/games" className="font-mono text-[11px] text-acc">
                View all →
              </Link>
            }
          />
          <div className="space-y-1 px-1">
            <PllLinesNote hasLines={hasLines} />
            <PllSourceNote season={season} />
          </div>
          <PllTotals games={s?.games ?? []} />
          <PllModelRecord />
        </section>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Team grid</h2>
            <p className="label-mono mb-3">{clubs.length} clubs · tap to open</p>
            <div className="grid grid-cols-4 gap-2">
              {clubs.map((team) => (
                <Link
                  key={team.id}
                  to="/pll/teams/$teamId"
                  params={{ teamId: team.id }}
                  className="glass grid aspect-square place-items-center rounded-xl hover:glow"
                  title={team.name}
                >
                  <PllLogo team={team} className="size-9" />
                </Link>
              ))}
            </div>
            <Link
              to="/pll/teams"
              className="mt-3 block text-center font-mono text-[10px] uppercase tracking-wider text-acc"
            >
              + all teams
            </Link>
          </Panel>
          {conferences ? (
            <>
              <StandingsPanel title="Eastern Conference" rows={byConf("East")} />
              <StandingsPanel title="Western Conference" rows={byConf("West")} />
            </>
          ) : (
            <StandingsPanel title="Standings" rows={table} />
          )}
        </aside>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <PllLeaders season={season} data={s} limit={5} perStat={3} />
        </div>
        <div className="min-w-0 space-y-6">
          <PllAwards season={season} data={s} limit={6} />
          <PllChampionships season={season} limit={4} />
        </div>
      </div>
    </>
  );
}

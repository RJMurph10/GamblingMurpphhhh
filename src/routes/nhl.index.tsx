import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { liveRecord } from "@/lib/shared/live-results";
import { showUpcoming } from "@/lib/shared/season-window";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { NhlLogo } from "@/components/nhl/NhlBits";
import { NhlLivePanel, NhlRecentGames, NhlUpcomingGames } from "@/components/nhl/NhlTables";
import { buildStandings, hasScore, teamsFromGames } from "@/lib/nhl/nhl";
import { gradeNhlSeason, type NhlBetRecord } from "@/lib/nhl/nhl-model-v2";
import { useNhlModelInputs, useNhlSchedule } from "@/lib/nhl/use-nhl";
import { addTallies, EveryGame, propRuleCard, tallyOf, UnitCards } from "@/components/shared/UnitCards";
import { useNhlPropPicks } from "@/components/shared/use-prop-picks";
import { hoopsRef } from "@/lib/shared/model-tabs";

export const Route = createFileRoute("/nhl/")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingNHL dashboard" },
      {
        name: "description",
        content:
          "NHL dashboard: how the model is doing against the posted lines, live and upcoming games, recent results and the standings.",
      },
    ],
  }),
  component: NhlDashboard,
});

const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(1));
const change = (now: number | null, before: number | null | undefined) =>
  now !== null && before !== null && before !== undefined ? Math.round((now - before) * 10) / 10 : null;
const changeText = (c: number | null) =>
  c === null ? undefined : `${c > 0 ? "▲" : c < 0 ? "▼" : "—"} ${Math.abs(c).toFixed(1)} pts wk/wk`;

function NhlDashboard() {
  const { games, isLoading, isError, error } = useNhlSchedule(60_000);

  const live = useMemo(() => games.filter((g) => g.status === "live"), [games]);
  // Display only needs a finished game with a real score: odds and model grades never hide a game here.
  const recent = useMemo(() => {
    const tipoff = (g: (typeof games)[number]) => {
      const t = new Date(g.date).getTime();
      return Number.isNaN(t) ? 0 : t;
    };
    return games
      .filter((g) => g.status === "final" && hasScore(g) && g.part !== "pre")
      .sort((a, b) => tipoff(b) - tipoff(a) || b.id.localeCompare(a.id))
      .slice(0, 5);
  }, [games]);

  const { inputs } = useNhlModelInputs();
  const weekAgo = useMemo(() => new Date(Date.now() - 7 * 24 * 3_600_000), []);
  const grade = useMemo(() => gradeNhlSeason(games, inputs), [games, inputs]);
  const gradePrev = useMemo(() => gradeNhlSeason(games, inputs, weekAgo), [games, inputs, weekAgo]);
  const pct = (r: NhlBetRecord) => (r.wins + r.losses ? (100 * r.wins) / (r.wins + r.losses) : null);
  const hasPrev = gradePrev.games > 0 && gradePrev.games !== grade.games;
  const week = (m: "moneyline" | "puckLine" | "total") =>
    hasPrev ? changeText(change(pct(grade[m]), pct(gradePrev[m]))) : undefined;
  // the logged moneyline picks (model vs the no-vig opening price), graded at the logged price
  const liveQ = useQuery({
    queryKey: ["live-picks", "nhl"],
    queryFn: () => getLivePicks({ data: { league: "nhl" } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const star = useMemo(
    () => liveRecord((liveQ.data ?? []).filter((p) => p.market === "moneyline" && p.best)),
    [liveQ.data],
  );
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useNhlPropPicks(refs);

  const standings = useMemo(() => buildStandings(games), [games]);
  const teams = useMemo(() => teamsFromGames(games), [games]);
  const east = standings.filter((r) => r.conference === "East").slice(0, 8);
  const west = standings.filter((r) => r.conference === "West").slice(0, 8);

  return (
    <>
      <section className="mb-6">
        <PageTitle
          eyebrow={games.length ? "Home dashboard · live NHL schedule" : "Home dashboard"}
          title="Season Pulse"
        />
        <UnitCards
          loading={isLoading || props.loading || liveQ.isLoading}
          cards={[
            propRuleCard("Blocked shots unders", "nhl-blocks", props.picks),
            propRuleCard("Shots on goal unders", "nhl-shots", props.picks),
            { name: "Moneyline vs the opener", posted: tallyOf(star), extra: "posted since Dec 17" },
            {
              name: "Every game · not bets",
              posted: [grade.moneyline, grade.puckLine, grade.total].map(tallyOf).reduce(addTallies),
            },
          ]}
        />
        <EveryGame
          loading={isLoading}
          rows={[
            { name: "Winners", rec: grade.moneyline, week: week("moneyline") },
            { name: "Puck line", rec: grade.puckLine, week: week("puckLine") },
            { name: "Total", rec: grade.total, week: week("total") },
          ]}
          note={`${grade.games} games, 1 unit each at ESPN's closing odds, projected from earlier games only.${
            grade.avgGoals !== null && grade.avgLine !== null
              ? ` Games average ${fmt(grade.avgGoals)} goals against a line of ${fmt(grade.avgLine)}.`
              : ""
          }`}
        />
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
          Flat 1u a pick · backtest = what the rule would have picked this season before it went live Dec 26, at the
          prices saved then ·{" "}
          <Link to="/nhl/model" className="text-acc">
            Model →
          </Link>
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 space-y-6 lg:col-span-8">
          <NhlLivePanel games={live} />
          {showUpcoming(games.map((g) => ({ when: g.date, status: g.status, preseason: g.part === "pre" }))) ? (
            <NhlUpcomingGames games={games} />
          ) : null}
          <NhlRecentGames
            games={recent}
            emptyText={
              isLoading
                ? "Loading games from ESPN…"
                : isError
                  ? `Could not load games from ESPN. Try refreshing shortly.${error instanceof Error && error.message ? ` (${error.message})` : ""}`
                  : "No completed NHL games are currently available from ESPN."
            }
          />
        </section>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Team grid</h2>
            <p className="label-mono mb-3">{teams.length || 32} clubs · tap to open</p>
            <div className="grid grid-cols-4 gap-2">
              {teams.slice(0, 12).map((team) => (
                <Link
                  key={team.id}
                  to="/nhl/teams/$teamId"
                  params={{ teamId: team.id }}
                  className="glass grid aspect-square place-items-center rounded-xl hover:glow"
                  style={{ boxShadow: `inset 0 0 0 1px ${team.color}44` }}
                  title={team.name}
                >
                  <NhlLogo team={team} className="size-9" />
                </Link>
              ))}
            </div>
            <Link to="/nhl/teams" className="mt-3 block text-center font-mono text-[10px] uppercase tracking-wider text-acc">
              + all {teams.length || 32} teams
            </Link>
          </Panel>
          {[
            { label: "Eastern Conference", list: east },
            { label: "Western Conference", list: west },
          ].map(({ label, list }) => (
            <Panel key={label} padded={false}>
              <PanelHeader title={label} aside={<span className="label-mono">W-L-OT · PTS</span>} />
              {list.length ? (
                <div className="divide-y divide-line/5">
                  {list.map((r, i) => (
                    <Link
                      key={r.teamId}
                      to="/nhl/teams/$teamId"
                      params={{ teamId: r.teamId }}
                      className="flex items-center gap-3 px-4 py-2 hover:bg-line/5"
                    >
                      <span className="w-4 font-mono text-[10px] text-faint">{i + 1}</span>
                      <NhlLogo team={r.team} className="size-5" />
                      <span className="min-w-0 flex-1 truncate text-sm">{r.team.name}</span>
                      <span className="font-mono text-xs tabular-nums text-mute">
                        {r.wins}-{r.losses}-{r.otLosses}
                      </span>
                      <span className="w-7 text-right font-mono text-xs font-semibold tabular-nums">{r.points}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="px-4 py-6 text-center font-mono text-xs text-mute">
                  {isLoading ? "Loading standings…" : "Standings unavailable."}
                </p>
              )}
            </Panel>
          ))}
        </aside>
      </div>
    </>
  );
}

import { useMemo } from "react";
import { showUpcoming } from "@/lib/shared/season-window";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { MlbLogo } from "@/components/mlb/MlbBits";
import { MlbGamesTable, MlbRecentGames, MlbUpcomingGames } from "@/components/mlb/MlbGamesTable";
import { buildMlbStandings, etDayKey, hasScore, isWrigleyBestBet, localTip } from "@/lib/mlb/mlb";
import { gradeMlbSeason, mlbTotalStars, winPct } from "@/lib/mlb/mlb-model";
import {
  useMlbPastWeather,
  useMlbSchedule,
  useMlbWeather,
  useWrigleyWind,
} from "@/lib/mlb/use-mlb";
import { addTallies, EveryGame, propRuleCard, tallyOf, UnitCards } from "@/components/shared/UnitCards";
import { useBackfillPropPicks } from "@/components/shared/use-prop-picks";
import { hoopsRef } from "@/lib/shared/model-tabs";
import { starsOf } from "@/lib/shared/star-tiers";

export const Route = createFileRoute("/mlb/")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingMLB dashboard" },
      {
        name: "description",
        content:
          "MLB dashboard: how the model's picks did against the closing lines, live and upcoming games, recent results and standings.",
      },
    ],
  }),
  component: MlbDashboard,
});

const NONE = { wins: 0, losses: 0, pushes: 0, units: 0 };
const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(1));
const change = (now: number | null, before: number | null) =>
  now !== null && before !== null ? Math.round((now - before) * 10) / 10 : null;
const changeText = (c: number | null) =>
  c === null ? undefined : `${c > 0 ? "▲" : c < 0 ? "▼" : "—"} ${Math.abs(c).toFixed(1)} wk/wk`;

function MlbDashboard() {
  const { games, isLoading, isError, error, linesLoading } = useMlbSchedule(60_000);
  const weekAgo = useMemo(() => new Date(Date.now() - 7 * 24 * 3_600_000), []);
  // grade once the past games' weather is in, so the cards don't change under you
  const past = useMlbPastWeather(games);
  const grade = useMemo(
    () => gradeMlbSeason(past.ready ? games : [], undefined, past.weather),
    [games, past.ready, past.weather],
  );
  const prev = useMemo(
    () => gradeMlbSeason(past.ready ? games : [], weekAgo, past.weather),
    [games, weekAgo, past.ready, past.weather],
  );
  const hasPrev = prev.games > 0 && prev.games !== grade.games;

  const live = useMemo(() => games.filter((g) => g.status === "live"), [games]);
  const upcoming = useMemo(() => {
    const next = games
      .filter((g) => g.status === "scheduled")
      .sort((a, b) => a.date.localeCompare(b.date));
    const day = next[0] ? etDayKey(next[0].date) : null;
    return day ? next.filter((g) => etDayKey(g.date) === day) : [];
  }, [games]);
  const recent = useMemo(
    () =>
      games
        .filter((g) => g.status === "final" && hasScore(g))
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
        .slice(0, 8),
    [games],
  );
  const standings = useMemo(() => buildMlbStandings(games), [games]);
  const wrigley = useWrigleyWind(games);
  const forecast = useMlbWeather(games);
  const unders = useMemo(() => mlbTotalStars(games, forecast.weather), [games, forecast.weather]);
  const bestBets = useMemo(
    () =>
      new Set([
        ...wrigley.games.filter((g) => isWrigleyBestBet(wrigley.wind[g.id])).map((g) => g.id),
        ...unders.map((u) => u.game.id),
      ]),
    [wrigley.games, wrigley.wind, unders],
  );
  const teams = useMemo(
    () => [...standings.map((s) => s.team)].sort((a, b) => a.name.localeCompare(b.name)),
    [standings],
  );

  const loading = isLoading || !past.ready ? "Loading…" : undefined;
  const week = (m: "moneyline" | "runLine" | "total") =>
    hasPrev ? changeText(change(winPct(grade[m]), winPct(prev[m]))) : undefined;
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useBackfillPropPicks("mlb", refs);
  // the under rule went live after the 2026 season, so that season is a backtest
  const backtest = !games.some((g) => g.status === "final" && g.date >= "2027");
  const underRec = tallyOf(grade.stars);
  const hits = propRuleCard("Starter hits allowed unders", "mlb-hits", props.picks);
  const seasonOver = !live.length && !upcoming.length && recent.length > 0;
  // offseason: no Upcoming panel until a week before Opening Day
  const inSeason = showUpcoming(games.map((g) => ({ when: g.date, status: g.status })));

  return (
    <>
      <section className="mb-6">
        <PageTitle
          eyebrow={games.length ? "Home dashboard · live MLB schedule" : "Home dashboard"}
          title="Season Pulse"
        />
        <UnitCards
          loading={!!loading || props.loading}
          cards={[
            {
              name: "Unders at the opener",
              stars: starsOf("mlb-under"),
              [backtest ? "backtest" : "posted"]: underRec,
              extra: unders.length ? `${unders.length} upcoming` : undefined,
            },
            hits,
            {
              name: "Both rules",
              backtest: addTallies(backtest ? underRec : tallyOf(NONE), hits.backtest!),
              posted: addTallies(backtest ? tallyOf(NONE) : underRec, hits.posted!),
            },
            {
              name: "Every game · not bets",
              posted: [grade.moneyline, grade.runLine, grade.total].map(tallyOf).reduce(addTallies),
            },
          ]}
        />
        <EveryGame
          loading={!!loading}
          rows={[
            { name: "Winners", rec: grade.moneyline, week: week("moneyline") },
            { name: "Run line", rec: grade.runLine, week: week("runLine") },
            { name: "Total", rec: grade.total, week: week("total") },
          ]}
          note={`${grade.games} games, 1 unit each at ESPN's closing odds, projected from earlier games only. The closing line already prices pitchers, parks and weather.${
            grade.avgRuns !== null && grade.avgLine !== null
              ? ` Games average ${fmt(grade.avgRuns)} runs against a line of ${fmt(grade.avgLine)}.`
              : ""
          }`}
        />
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
          {linesLoading ? (
            <span className="text-acc">Loading closing lines · {linesLoading} games left · </span>
          ) : null}
          Flat 1u a pick · {backtest ? "both rules went live after the season, so their records are backtests · " : ""}
          unders: the projection with first-pitch weather is 8%+ under the opening total, graded at the opener (−110)
          · hits allowed: starters on the road who use a lot of pitches ·{" "}
          <Link to="/mlb/model" className="text-acc">
            Model →
          </Link>
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 space-y-6 lg:col-span-8">
          {live.length ? (
            <MlbGamesTable title="Live now" games={live} live starred={bestBets} />
          ) : null}
          {upcoming.length && inSeason ? (
            <MlbUpcomingGames games={upcoming} starred={bestBets} />
          ) : isLoading || (isError && !games.length) || inSeason ? (
            <Panel>
              <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
                Upcoming games
              </h2>
              <p className="mt-3 font-mono text-xs text-mute">
                {isLoading
                  ? "Loading the schedule from ESPN…"
                  : isError && !games.length
                    ? `Could not load games from ESPN. Try refreshing shortly.${error instanceof Error && error.message ? ` (${error.message})` : ""}`
                    : seasonOver
                      ? "The season is over. Opening Day is in late March."
                      : "No games scheduled in the next two weeks."}
              </p>
            </Panel>
          ) : null}
          <MlbRecentGames
            games={recent}
            emptyText={
              isLoading ? "Loading games from ESPN…" : "No finished MLB games available from ESPN."
            }
          />
        </section>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Team grid</h2>
            <p className="label-mono mb-3">{teams.length || 30} clubs</p>
            <div className="grid grid-cols-5 gap-2">
              {teams.map((team) => (
                <Link
                  key={team.id}
                  to="/mlb/teams/$teamId"
                  params={{ teamId: team.id }}
                  className="glass grid aspect-square place-items-center rounded-xl transition-transform hover:scale-105"
                  style={{ boxShadow: `inset 0 0 0 1px ${team.color}44` }}
                  title={team.name}
                >
                  <MlbLogo team={team} className="size-8" />
                </Link>
              ))}
            </div>
          </Panel>
          <Panel padded={false}>
            <PanelHeader title="Best records" aside={<span className="label-mono">W-L</span>} />
            {standings.length ? (
              <div className="divide-y divide-line/5">
                {standings.slice(0, 10).map((r, i) => (
                  <Link
                    key={r.team.id}
                    to="/mlb/teams/$teamId"
                    params={{ teamId: r.teamId }}
                    className="flex items-center gap-3 px-4 py-2 hover:bg-line/5"
                  >
                    <span className="w-4 font-mono text-[10px] text-faint">{i + 1}</span>
                    <MlbLogo team={r.team} className="size-5" />
                    <span className="min-w-0 flex-1 truncate text-sm">{r.team.name}</span>
                    <span className="font-mono text-xs tabular-nums text-mute">
                      {r.wins}-{r.losses}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="px-4 py-6 text-center font-mono text-xs text-mute">
                {isLoading ? "Loading…" : "Standings unavailable."}
              </p>
            )}
          </Panel>
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
              <span className="text-acc">★</span> Best bets
            </h2>
            <p className="mt-2 text-sm text-mute">
              <span className="font-semibold text-foreground">
                Wrigley Field, wind blowing out 10+ mph → over.
              </span>{" "}
              59.2% over in 125 games, profitable in both 2012–18 and 2019–25. The only MLB angle
              that held up out of 49 tested.
            </p>
            <div className="mt-3 divide-y divide-line/5 rounded-lg border border-line/10">
              {wrigley.games.length ? (
                wrigley.games.map((g) => {
                  const w = wrigley.wind[g.id];
                  const bet = isWrigleyBestBet(w);
                  return (
                    <Link
                      key={g.id}
                      to="/mlb/games/$gameId"
                      params={{ gameId: g.id }}
                      className="flex items-center gap-2 px-3 py-2 font-mono text-[11px] hover:bg-line/5"
                    >
                      <span className={`w-3 ${bet ? "text-acc" : "text-transparent"}`}>★</span>
                      <span className="min-w-0 flex-1 truncate" suppressHydrationWarning>
                        {g.away.team.abbr} @ CHC · {localTip(g.date)}
                      </span>
                      <span className={bet ? "font-semibold text-acc" : "text-mute"}>
                        {w
                          ? `${w.mph != null ? Math.round(w.mph) : "?"} mph ${w.out ? "out" : `from ${w.from ?? "?"}`}`
                          : wrigley.isLoading
                            ? "…"
                            : "no forecast yet"}
                      </span>
                      {bet ? (
                        <span className="font-semibold text-foreground">
                          o{g.odds?.total ?? "—"}
                        </span>
                      ) : null}
                    </Link>
                  );
                })
              ) : (
                <p className="px-3 py-3 font-mono text-[11px] text-mute">
                  No Cubs home games in the next 7 days. Forecasts appear about a week out.
                </p>
              )}
            </div>
            <p className="mt-2 font-mono text-[10px] text-faint">
              Wind is the National Weather Service forecast for first pitch; check it again before
              betting. Everything else the model sees, the market already prices in.
            </p>
            <Link
              to="/mlb/model"
              className="mt-3 block font-mono text-[10px] uppercase tracking-wider text-acc"
            >
              Full research →
            </Link>
          </Panel>
        </aside>
      </div>
    </>
  );
}

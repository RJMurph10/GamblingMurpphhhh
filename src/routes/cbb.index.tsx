import { TeamIcon } from "@/components/shared/TeamText";
import { useMemo } from "react";
import { showUpcoming } from "@/lib/shared/season-window";
import { BetTiming } from "@/components/shared/BetTiming";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, StatCard } from "@/components/shared/booth";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { CbbLiveGames, CbbRecentGames, CbbUpcomingGames } from "@/components/cbb/CbbDashTables";
import { buildCbbStandings, hasScore, recordText } from "@/lib/cbb/cbb";
import {
  BEST_TOTAL_EDGE,
  CLOSE_SPREAD,
  CLOSE_SPREAD_PICK_MIN,
  SPREAD_PICK_MIN,
  TOP_TOTAL_EDGE,
  spreadPickText,
  gradeCbbSeason,
  unitsText,
  winPct,
  type CbbRecord,
} from "@/lib/cbb/cbb-model";
import { changeTone, weekChangeText } from "@/lib/shared/season-pulse";
import { useCbbDashSchedule, useCbbModel } from "@/lib/cbb/use-cbb";

export const Route = createFileRoute("/cbb/")({
  head: () => ({
    meta: [
      { title: "Season Pulse — GamblingCBB dashboard" },
      {
        name: "description",
        content:
          "Men's college basketball dashboard: how the model's picks did against the closing lines, live and upcoming games, recent results and the AP Top 25.",
      },
    ],
  }),
  component: CbbDashboard,
});

const rec = (r: CbbRecord) => `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""}`;
const fmt = (v: number | null) => (v === null ? "—" : v.toFixed(1));
const note = (...parts: (string | undefined | false | null)[]) => parts.filter(Boolean).join(" · ");
const pctChange = (now: number | null, before: number | null) =>
  now !== null && before !== null ? Math.round((now - before) * 10) / 10 : null;

function CbbDashboard() {
  const { games, teams, conferences, rankings, season, isLoading, isError } =
    useCbbDashSchedule(60_000);
  const rows = useCbbModel(games);
  const model = useMemo(() => new Map(rows.map((r) => [r.game.id, r])), [rows]);
  // upcoming and live ★ best bets, soonest first
  const bets = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            (r.best || r.spread) &&
            (r.game.status === "scheduled" || r.game.status === "live") &&
            !r.game.nonDivisionI,
        )
        .sort((a, b) => a.game.date.localeCompare(b.game.date))
        .slice(0, 12),
    [rows],
  );
  const betLines = bets.flatMap((r) => [
    ...(r.best
      ? [
          {
            r,
            key: `${r.game.id}-t`,
            stars: r.best.stars,
            pick: `${r.best.pick === "over" ? "Over" : "Under"} ${r.best.line}`,
            early: r.best.rule === "edge",
            side: r.best.rule === "conf" ? "MAAC" : r.pred.total.toFixed(1),
          },
        ]
      : []),
    ...(r.spread
      ? [
          {
            r,
            key: `${r.game.id}-s`,
            stars: r.spread.stars,
            pick: spreadPickText(r),
            early: true,
            side: `${r.spread.edge.toFixed(1)} pts`,
          },
        ]
      : []),
  ]);
  const weekAgo = useMemo(() => new Date(Date.now() - 7 * 24 * 3_600_000), []);
  const grade = useMemo(() => gradeCbbSeason(rows), [rows]);
  const prev = useMemo(() => gradeCbbSeason(rows, weekAgo), [rows, weekAgo]);
  const hasPrev = prev.moneyline.wins + prev.moneyline.losses > 0;

  // games against non-Division I schools stay off the dashboard (they're on the Games page)
  const d1Games = useMemo(() => games.filter((g) => !g.nonDivisionI), [games]);
  const nonD1 = games.filter((g) => g.nonDivisionI && g.status === "final").length;
  const live = useMemo(() => d1Games.filter((g) => g.status === "live"), [d1Games]);
  const finals = useMemo(
    () =>
      d1Games
        .filter((g) => g.status === "final" && hasScore(g))
        .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    [d1Games],
  );
  // the dashboard's recent games: ones that had a line (so every row shows the result vs the spread and
  // total in red / green); games without a line are on the Games page
  const recent = useMemo(() => {
    const lined = finals.filter((g) => g.odds?.spread != null || g.odds?.total != null);
    return (lined.length ? lined : finals).slice(0, 5);
  }, [finals]);
  const standings = useMemo(() => buildCbbStandings(games, [...teams.values()]), [games, teams]);
  const top25 = useMemo(
    () =>
      Object.entries(rankings)
        .sort((a, b) => a[1] - b[1])
        .map(([id, rank]) => ({ rank, team: teams.get(id), row: standings.get(id) }))
        .filter((x): x is { rank: number; team: NonNullable<typeof x.team>; row: typeof x.row } =>
          Boolean(x.team),
        ),
    [rankings, teams, standings],
  );

  const winChange = hasPrev ? pctChange(winPct(grade.moneyline), winPct(prev.moneyline)) : null;
  const totalChange = hasPrev ? pctChange(winPct(grade.total), winPct(prev.total)) : null;
  const coverChange = hasPrev ? pctChange(winPct(grade.spread), winPct(prev.spread)) : null;
  const every = grade.moneyline.units + grade.spread.units + grade.total.units;
  const bestStakes = grade.best.wins + grade.best.losses + grade.best.pushes;
  const bestRoi = bestStakes ? (grade.best.units / bestStakes) * 100 : null;
  const bestChange = hasPrev ? Math.round((grade.best.units - prev.best.units) * 100) / 100 : null;
  const loading = isLoading ? "Loading…" : undefined;
  const through = finals[0]
    ? new Date(finals[0].date).toLocaleDateString([], { month: "short", day: "numeric" })
    : null;

  return (
    <>
      <section className="mb-6">
        <PageTitle
          eyebrow={
            games.length
              ? `Home dashboard · ${season || "2026-27"} live schedule`
              : "Home dashboard"
          }
          title="Season Pulse"
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Win rate · model"
            value={fmt(winPct(grade.moneyline))}
            unit={winPct(grade.moneyline) === null ? undefined : "%"}
            note={
              loading ??
              note(
                weekChangeText(winChange, " pts"),
                grade.games ? `${rec(grade.moneyline)} picking winners` : "No games graded yet",
              )
            }
            tone={changeTone(winChange)}
          />
          <StatCard
            label="Totals · model"
            value={fmt(winPct(grade.total))}
            unit={winPct(grade.total) === null ? undefined : "%"}
            note={
              loading ??
              note(
                weekChangeText(totalChange, " pts"),
                grade.games ? `${rec(grade.total)} O/U at the opener` : "No games graded yet",
                grade.avgPoints !== null &&
                  grade.avgLine !== null &&
                  `games avg ${grade.avgPoints.toFixed(1)} vs line ${grade.avgLine.toFixed(1)}`,
              )
            }
            tone={changeTone(totalChange)}
          />
          <StatCard
            label="Cover % · model"
            value={fmt(winPct(grade.spread))}
            unit={winPct(grade.spread) === null ? undefined : "%"}
            note={
              loading ??
              note(
                weekChangeText(coverChange, " pts"),
                grade.games
                  ? `${rec(grade.spread)} ATS at the opener · ${CLOSE_SPREAD_PICK_MIN}-${SPREAD_PICK_MIN}+ pts off, home-court games`
                  : "No games graded yet",
              )
            }
            tone={changeTone(coverChange)}
          />
          {/* "Totals · line moved our way" (grade.clv) is still computed and tracked, just not shown here. */}
          <StatCard
            label="Model edge · ★ best bets"
            value={unitsText(grade.best.units)}
            note={
              loading ??
              note(
                hasPrev && bestChange !== null
                  ? `${bestChange > 0 ? "▲" : bestChange < 0 ? "▼" : "—"} ${Math.abs(bestChange).toFixed(2)}u wk/wk`
                  : undefined,
                grade.best.wins + grade.best.losses
                  ? `${rec(grade.best)} · ROI ${bestRoi! > 0 ? "+" : ""}${bestRoi!.toFixed(1)}%`
                  : "No best bets graded yet",
                grade.games ? `every pick ${unitsText(every)}` : undefined,
              )
            }
            tone={grade.best.units > 0 ? "win" : grade.best.units < 0 ? "loss" : "mute"}
          />
        </div>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
          {grade.games} games graded{through ? ` through ${through}` : ""} · flat 1u per pick at
          -110, totals, spreads and ★ at the opening line (★ = home-court totals 6+ off the opening total and the spread pick) · picks made before tip-off from earlier games
          only ·{" "}
          {nonD1 ? (
            <>
              <Link to="/cbb/games" className="text-acc">
                {nonD1} games vs non-D-I schools
              </Link>{" "}
              not shown or graded ·{" "}
            </>
          ) : null}
          <Link to="/cbb/model" className="text-acc">
            Model picks →
          </Link>
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 space-y-6 lg:col-span-8">
          <CbbLiveGames games={live} model={model} />
          {showUpcoming(d1Games.map((g) => ({ when: g.date, status: g.status }))) ? (
            <CbbUpcomingGames games={d1Games} model={model} />
          ) : null}
          <CbbRecentGames
            model={model}
            games={recent}
            emptyText={
              isLoading
                ? "Loading games from ESPN…"
                : isError
                  ? "Could not load games from ESPN. Try refreshing shortly."
                  : "No completed games yet."
            }
          />
        </section>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
              <span className="text-acc">★</span> Best bets
            </h2>
            <p className="mt-2 text-sm text-mute">
              <span className="font-semibold text-foreground">
                Totals where the model is {BEST_TOTAL_EDGE}+ points off the opening total.
              </span>{" "}
              Home-court games with an opening spread of {CLOSE_SPREAD} or less, once both teams have 3+ games: any conference
              game, or {TOP_TOTAL_EDGE}+ points off, or an opening spread of 10.5 to {CLOSE_SPREAD}. All ★★★: 410-237
              in backtests since 2023-24. Other non-conference totals (133-124) stopped counting Dec 27, 2026. Bet them early.
            </p>
            <p className="mt-2 text-sm text-mute">
              <span className="font-semibold text-foreground">
                Spreads {CLOSE_SPREAD_PICK_MIN}+ points off the opener
              </span>{" "}
              ({SPREAD_PICK_MIN}+ when the opening spread is over {CLOSE_SPREAD}). ★★★ at {SPREAD_PICK_MIN}+ on
              spreads of {CLOSE_SPREAD} or less: 90-37 in backtests. The rest are ★★.
            </p>
            <p className="mt-2 text-sm text-mute">
              <span className="font-semibold text-foreground">MAAC conference unders.</span> 56.0%
              at the closing total over five seasons, each picked from earlier seasons only. Bet
              near tip-off. Conference play starts in December.
            </p>
            <div className="mt-3 divide-y divide-line/5 rounded-lg border border-line/10">
              {betLines.length ? (
                betLines.map(({ r, key, stars, pick, early, side }) => (
                  <Link
                    key={key}
                    to="/cbb/games/$gameId"
                    params={{ gameId: r.game.id }}
                    className="flex items-center gap-2 px-3 py-2 font-mono text-[11px] hover:bg-line/5"
                  >
                    <span className="text-acc">{"★".repeat(stars)}</span>
                    <span className="min-w-0 flex-1 truncate" suppressHydrationWarning>
                      <TeamIcon team={r.game.away.team} /> @ <TeamIcon team={r.game.home.team} /> ·{" "}
                      {r.game.status === "live"
                        ? "live"
                        : new Date(r.game.date).toLocaleString([], {
                            weekday: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                    </span>
                    <span className="font-semibold text-foreground">
                      {pick}
                    </span>
                    {early && r.game.status === "scheduled" ? (
                      <BetTiming kind="now" />
                    ) : null}
                    <span className="w-12 text-right text-mute">
                      {side}
                    </span>
                  </Link>
                ))
              ) : (
                <p className="px-3 py-3 font-mono text-[11px] text-mute">
                  {isLoading
                    ? "Loading…"
                    : "No best bets on the board right now. They show up once a game's opening total is posted."}
                </p>
              )}
            </div>
            <p className="mt-2 font-mono text-[10px] text-faint">
              Model picks show the opening total and, on the right, the model's total: if the line
              has already moved toward the model, most of the edge is gone. MAAC unders show the
              current total.
            </p>
            <Link
              to="/cbb/model"
              className="mt-3 block font-mono text-[10px] uppercase tracking-wider text-acc"
            >
              Full research →
            </Link>
          </Panel>
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">AP Poll</h2>
            <p className="label-mono mb-3">This week · tap to open</p>
            {top25.length ? (
              <div className="grid grid-cols-5 gap-2">
                {top25.map(({ rank, team, row }) => (
                  <Link
                    key={team.id}
                    to="/cbb/teams/$teamId"
                    params={{ teamId: team.id }}
                    title={`#${rank} ${team.short}${row ? ` (${recordText(row.overall)})` : ""}`}
                    className="glass relative grid aspect-square place-items-center rounded-xl hover:glow"
                    style={{ boxShadow: `inset 0 0 0 1px ${team.color}44` }}
                  >
                    <span className="absolute left-1 top-0.5 font-mono text-[9px] font-bold text-acc">
                      {rank}
                    </span>
                    <CbbLogo team={team} className="size-8" />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center font-mono text-xs text-mute">
                {isLoading ? "Loading rankings…" : "Rankings unavailable."}
              </p>
            )}
            <Link
              to="/cbb/teams"
              className="mt-3 block text-center font-mono text-[10px] uppercase tracking-wider text-acc"
            >
              + all D-I teams
            </Link>
          </Panel>
        </aside>
      </div>
    </>
  );
}

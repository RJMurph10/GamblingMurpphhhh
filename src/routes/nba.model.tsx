import { starsOf } from "@/lib/shared/star-tiers";
import { useMemo } from "react";
import { LiveResults } from "@/components/shared/LiveResults";
import type { LivePick } from "@/lib/shared/live-results";
import { BetTiming } from "@/components/shared/BetTiming";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { EmptyPanel, NbaLogo } from "@/components/nba/NbaBits";
import { etDayKey, etDayLabel, hasScore, pct, spreadText, type NbaTeamRef } from "@/lib/nba/nba";
import {
  buildRatings,
  ratingRows,
  type NbaModelRow,
  TOTAL_BEST_MIN,
  TOTAL_PICK_MIN,
} from "@/lib/nba/nba-model";
import { useNbaModelRows, useNbaPrior, useNbaSchedule, useNbaStandings } from "@/lib/nba/use-nba";

/** Live results rows: ★ totals first (the "Latest graded" list follows the first row). */
const NBA_GROUPS = [
  { label: "★ Totals (8+ off)", test: (p: LivePick) => p.market === "total" && p.best },
  { label: "All totals (5+ off)", test: (p: LivePick) => p.market === "total" && p.tag !== "news" },
  { label: "Watch: line steam (book 1+ off, game day)", test: (p: LivePick) => p.tag === "steam" },
  { label: "Watch only: 20+ point scorer ruled out", test: (p: LivePick) => p.tag === "news" },
  {
    label: "Model spreads (no proven edge)",
    test: (p: LivePick) => p.market === "spread" && p.tag !== "steam" && p.tag !== "news",
  },
];

import { ModelBoxes, ModelDetails, ModelTabs, sideLogos } from "@/components/shared/ModelTabs";
import { PropTeam } from "@/components/shared/PropTeam";
import { TargetNumbers } from "@/components/shared/TargetNumbers";
import { targetRows } from "@/lib/shared/target-numbers";
import { useNbaPropPicks } from "@/components/shared/use-prop-picks";
import { hoopsLines, hoopsRef } from "@/lib/shared/model-tabs";

export const Route = createFileRoute("/nba/model")({
  head: () => ({
    meta: [
      { title: "Model — GamblingNBA" },
      {
        name: "description",
        content: "The NBA model: power ratings, today's picks against the lines, and a graded record of every pick.",
      },
    ],
  }),
  component: NbaModelPage,
});

const resultClass = (r: string | null | undefined) => (r === "win" ? "text-win" : r === "loss" ? "text-loss" : "text-mute");

/** Line move toward the pick since the opener: green when the market agreed, red when it moved away. */
function Clv({ clv }: { clv: number | null }) {
  if (clv == null || clv === 0) return null;
  return (
    <span
      className={`ml-1 text-[10px] ${clv > 0 ? "text-win" : "text-loss"}`}
      title={`The line moved ${Math.abs(clv)} pts ${clv > 0 ? "toward" : "away from"} this pick since it opened`}
    >
      {clv > 0 ? "▲" : "▼"}
      {Math.abs(clv)}
    </span>
  );
}

function PickCells({ row }: { row: NbaModelRow }) {
  const { game } = row;
  const side = (p: "home" | "away") => (p === "home" ? game.home.team.abbr : game.away.team.abbr);
  return (
    <>
      <td className={`px-2 py-2.5 font-mono text-[12px] ${resultClass(row.moneyline.result)}`}>
        {side(row.moneyline.pick)} <span className="text-faint">{pct(row.moneyline.prob, 0)}</span>
      </td>
      <td className={`px-2 py-2.5 font-mono text-[12px] ${resultClass(row.spread?.result)}`}>
        {row.spread ? (
          <>
            {row.spread.best ? "★ " : ""}
            {side(row.spread.pick)} {spreadText(game, row.spread.line)}
            <span className="ml-1 text-faint">+{row.spread.edge.toFixed(1)}</span>
            <Clv clv={row.spread.clv} />
          </>
        ) : (
          <span className="text-faint">{game.odds?.spread != null ? "pass" : "no line"}</span>
        )}
      </td>
      <td className={`px-2 py-2.5 font-mono text-[12px] ${resultClass(row.total?.result)}`}>
        {row.total ? (
          <>
            {row.total.best ? "★ " : ""}
            {row.total.pick} {row.total.line}
            <span className="ml-1 text-faint">+{row.total.edge.toFixed(1)}</span>
            {game.odds?.totalOpen != null && game.odds.total != null && game.odds.total !== row.total.line ? (
              <span className="ml-1 text-faint">· now {game.odds.total}</span>
            ) : null}
            <Clv clv={row.total.clv} />
            {row.total.best && game.status === "scheduled" ? <BetTiming kind="now" className="ml-1" /> : null}
          </>
        ) : (
          <span className="text-faint">{game.odds?.total ? "pass" : "no line"}</span>
        )}
      </td>
    </>
  );
}

function PicksTable({ rows, empty, graded }: { rows: NbaModelRow[]; empty: string; graded?: boolean }) {
  if (!rows.length) return <p className="px-4 py-8 text-center font-mono text-xs text-mute">{empty}</p>;
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">Game</th>
            <th className="px-2 py-2 font-normal">Proj</th>
            <th className="px-2 py-2 font-normal">Winner</th>
            <th className="px-2 py-2 font-normal">Spread</th>
            <th className="px-2 py-2 font-normal">Total</th>
            {graded ? <th className="px-4 py-2 text-right font-normal">Final</th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map((row) => (
            <tr key={row.game.id} className="hover:bg-line/5">
              <td className="px-4 py-2.5">
                <Link to="/nba/games/$gameId" params={{ gameId: row.game.id }} className="inline-flex items-center gap-2 hover:text-acc">
                  <NbaLogo team={row.game.away.team} className="size-5" />
                  <span className="text-faint">@</span>
                  <NbaLogo team={row.game.home.team} className="size-5" />
                </Link>
              </td>
              <td className="px-2 py-2.5 font-mono text-[12px] tabular-nums text-mute">
                {row.pred.away.toFixed(0)}–{row.pred.home.toFixed(0)}
              </td>
              <PickCells row={row} />
              {graded ? (
                <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums text-mute">
                  {hasScore(row.game) ? `${row.game.away.score}–${row.game.home.score}` : ""}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NbaModelPage() {
  const { games, isLoading } = useNbaSchedule(60_000);
  const prior = useNbaPrior();
  const standings = useNbaStandings();
  const rows = useNbaModelRows(games);
  const picks = useMemo(() => hoopsLines(rows, "nba"), [rows]);
  const refs = useMemo(() => games.map(hoopsRef), [games]);
  const props = useNbaPropPicks(refs);
  const logo = useMemo(() => sideLogos(games, (t) => <NbaLogo team={t} className="size-5" />), [games]);
  const upcoming = useMemo(() => rows.filter((r) => r.game.status !== "final").filter((r) => etDayKey(r.game.date) >= etDayKey(new Date()) || r.game.status === "live"), [rows]);
  const upcomingDays = useMemo(() => {
    const map = new Map<string, NbaModelRow[]>();
    for (const r of upcoming) {
      const k = etDayKey(r.game.date);
      map.set(k, [...(map.get(k) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(0, 4);
  }, [upcoming]);
  const power = useMemo(() => {
    const finals = games.filter((g) => g.status === "final" && g.part !== "pre" && hasScore(g));
    const teamsById = new Map<string, NbaTeamRef>();
    for (const g of games) {
      teamsById.set(g.home.team.id, g.home.team);
      teamsById.set(g.away.team.id, g.away.team);
    }
    for (const s of standings.rows) teamsById.set(s.teamId, s.team);
    return ratingRows(buildRatings(finals, prior))
      .map((r) => ({ ...r, team: teamsById.get(r.teamId) }))
      .filter((r): r is typeof r & { team: NbaTeamRef } => Boolean(r.team));
  }, [games, prior, standings.rows]);

  return (
    <>
      <PageTitle
        eyebrow="Model · spreads vs. closing lines · totals vs. opening totals"
        title="Model"
      />
      <ModelBoxes picks={picks} />
      <TargetNumbers
        league="nba"
        build={(now) => targetRows(rows, (r) => (r.early ? null : TOTAL_BEST_MIN), now)}
        note={`${TOTAL_BEST_MIN}+ points off our total, the ★ rule. Our number drops when a 20+ point scorer is ruled out. NBA lines usually go up between 8 and 10 PM Central the night before.`}
      />
      <ModelTabs
        props={{
          sport: "basketball",
          picks: props.picks,
          loading: props.loading,
          team: (abbr) => <PropTeam league="nba" abbr={abbr} />,
        }}
        lines={{
          league: "nba",
          picks,
          loading: isLoading,
          posted: true,
          to: "/nba/games/$gameId",
          logo,
          bestBets: {
            league: "nba",
            items: rows
          .filter((r) => r.game.status === "scheduled" && r.total?.best)
          .map((r) => ({
            id: r.game.id,
            matchup: `${r.game.away.team.abbr} @ ${r.game.home.team.abbr}`,
            when: r.game.date,
            pick: r.total!.pick === "over" ? "Over" : "Under",
            open: r.game.odds?.totalOpen ?? r.total!.line,
            now: r.game.odds?.total ?? null,
            model: Math.round(r.pred.total * 10) / 10,
            dir: r.total!.pick === "over" ? (1 as const) : (-1 as const),
            shop: {
              home: r.game.home.team.name,
              away: r.game.away.team.name,
              market: "total" as const,
              side: r.total!.pick === "over" ? ("over" as const) : ("under" as const),
            },
            bestEdge: TOTAL_BEST_MIN,
            stars: starsOf("nba-total"),
            minEdge: TOTAL_PICK_MIN,
            timing: "now" as const,
            note: r.adjust?.why.length
              ? `${r.adjust.why.join(", ")}: ${r.adjust.points > 0 ? "+" : ""}${r.adjust.points} pts`
              : undefined,
          })),
            footnote: `Stars: when a 20+ ppg scorer is listed Out on ESPN's injury report, the projected total drops about 0.09 per point he scores (a 25 ppg star ≈ −2.3); in 2023-26 the opener missed most of that and the line closed only half of it, so bet as soon as the news posts. Status compares the model with the line now: Still good = still ${TOTAL_BEST_MIN}+ points of edge, Partly gone = ${TOTAL_PICK_MIN}-${TOTAL_BEST_MIN}, Gone = less (the line has moved toward the model). The bet shows the total available now. The site grades each pick at the number that was there when it was posted.`,
          },
          more: (
            <>
      <LiveResults
        league="nba"
        groups={NBA_GROUPS}
        footnote="Recorded by the picks job (4 times a day) the first time a pick appears, at that line; flat 1u at −110. Beat the close: share of picks posted at a better number than ESPN's closing line, and the average points. ▲/▼ on a pick = points better / worse than the close."
      />
      <ModelDetails title="The model's numbers, power ratings and how it works">
      <p className="mb-6 font-mono text-[10px] uppercase tracking-wider text-faint">
        Line moved our way (closing-line value): how often the line moved toward the pick between the opener and tip-off. Beating the close is the quickest sign a model has a real edge, long before the win-loss record can tell · ▲/▼ on a pick = points moved toward / away from it · Totals: a pick when the model is {`≥`}5 pts off the opening total (★ {`≥`}8), picked off the opener and graded at the number still there when it was posted: in 2023-26 the ★ ones made 13.7% at the opener, 2.7% at a number 3 points worse and 1.3% at the close, so they only pay if you bet early · spreads: a pick at 1+ pt off, never a ★ (they lost money in 4 of the last 5 seasons at every edge size) · flat 1u at -110 · every finished game is predicted using only games before its day · preseason excluded
      </p>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          {upcomingDays.length ? (
            upcomingDays.map(([day, list]) => (
              <Panel key={day} padded={false}>
                <PanelHeader title={etDayLabel(day)} aside={<span className="label-mono">{list.length} {list.length === 1 ? "game" : "games"}</span>} />
                <PicksTable rows={list} empty="" />
              </Panel>
            ))
          ) : (
            <EmptyPanel>{isLoading ? "Loading games from ESPN…" : "No upcoming games to pick yet."}</EmptyPanel>
          )}
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <Panel padded={false}>
            <PanelHeader title="Power ratings" aside={<span className="label-mono">pts / game</span>} />
            {power.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                      <th className="px-4 py-2 font-normal">#</th>
                      <th className="px-2 py-2 font-normal">Team</th>
                      <th className="px-2 py-2 text-right font-normal" title="Points scored vs. an average defense">OFF</th>
                      <th className="px-2 py-2 text-right font-normal" title="Points allowed vs. an average offense">DEF</th>
                      <th className="px-4 py-2 text-right font-normal">NET</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/5">
                    {power.map((r) => (
                      <tr key={r.teamId} className="hover:bg-line/5">
                        <td className="px-4 py-2 font-mono text-[11px] text-faint">{r.rank}</td>
                        <td className="px-2 py-2">
                          <Link to="/nba/teams/$teamId" params={{ teamId: r.teamId }} className="inline-flex items-center gap-2 hover:text-acc">
                            <NbaLogo team={r.team} className="size-5" />
                          </Link>
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-mute">{r.offense.toFixed(1)}</td>
                        <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-mute">{r.defense.toFixed(1)}</td>
                        <td className={`px-4 py-2 text-right font-mono text-[12px] tabular-nums ${r.net > 0 ? "text-win" : r.net < 0 ? "text-loss" : ""}`}>
                          {r.net > 0 ? "+" : ""}{r.net.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-4 py-8 text-center font-mono text-xs text-mute">{isLoading ? "Loading…" : "Ratings appear once ESPN's data loads."}</p>
            )}
            <p className="border-t border-line/10 px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-faint">
              Starts from last season&apos;s scoring, then moves toward this season&apos;s results as games are played. Net = OFF − DEF.
            </p>
          </Panel>
        </aside>
      </div>
      </ModelDetails>
            </>
          ),
        }}
      />
    </>
  );
}

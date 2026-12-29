/** Player prop projections for one NBA game, plus DraftKings lines (when posted) with model edges. */
import { AbbrLogo, MatchupText } from "@/components/shared/TeamText";
import { reboundStars } from "@/lib/shared/star-tiers";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { Chip, NbaLogo } from "@/components/nba/NbaBits";
import {
  STAT_LABEL,
  STAT_SHORT,
  pct,
  statValue,
  type NbaGame,
  type NbaLogRow,
  type NbaGameRosterStat,
  type NbaPropOffer,
  type NbaStatKey,
} from "@/lib/nba/nba";
import {
  NBA_RANGE_TARGET,
  buildRatings,
  evaluateProp,
  predictGame,
  projectStat,
  ratingRows,
  type StatProjection,
} from "@/lib/nba/nba-model";
import { propKey } from "@/lib/shared/model-props";
import { getModelProps } from "@/lib/shared/model-props.functions";
import { isRebStar, isRebStrong, rebProjection, type RebSlatePick } from "@/lib/nba/nba-reb-stars";
import {
  useNbaGameProps,
  useNbaGameRosterStats,
  useNbaPrior,
  useNbaRebSlate,
  useNbaRebStars,
  useNbaSchedule,
} from "@/lib/nba/use-nba";

const BOARD_STATS: NbaStatKey[] = ["pts", "reb", "ast", "fg3m", "pra"];
const MORE_STATS: NbaStatKey[] = ["stl", "blk", "tov", "pr", "pa", "ra"];

interface Projected {
  entry: NbaGameRosterStat;
  home: boolean;
  proj: Partial<Record<NbaStatKey, StatProjection>>;
  minutes: number | null;
  /** The player's line in this game, once it's played (null if he didn't play or it hasn't happened). */
  actual: NbaLogRow | null;
}

function useProjections(game: NbaGame, entries: NbaGameRosterStat[] | undefined): Projected[] {
  const { games } = useNbaSchedule(false);
  const prior = useNbaPrior();
  return useMemo(() => {
    if (!entries) return [];
    // Only games before this one count, so a finished game shows what the model said beforehand.
    const tip = Date.parse(game.date);
    const before = (d: string) => !(Date.parse(d) >= tip);
    const finals = games.filter(
      (g) =>
        g.status === "final" &&
        g.part !== "pre" &&
        g.home.score !== null &&
        g.id !== game.id &&
        before(g.date),
    );
    const table = buildRatings(finals, prior);
    const pred = predictGame(table, game.home.team.id, game.away.team.id);
    const rows = ratingRows(table);
    const offense = (id: string) => rows.find((r) => r.teamId === id)?.offense ?? table.avg;
    const factorFor = (home: boolean) =>
      home ? pred.home / offense(game.home.team.id) : pred.away / offense(game.away.team.id);
    return entries
      .map((entry) => {
        const home = entry.player.teamId === game.home.team.id;
        const factor = factorFor(home);
        const log = entry.log.filter((r) => r.gameId !== game.id && before(r.date));
        const played = entry.log.find((r) => r.gameId === game.id && r.min > 0) ?? null;
        const proj: Partial<Record<NbaStatKey, StatProjection>> = {};
        for (const k of [...BOARD_STATS, ...MORE_STATS, "min"] as NbaStatKey[]) {
          const p = projectStat(log, entry.priorLog, k, k === "min" ? 1 : factor);
          if (p) proj[k] = p;
        }
        return { entry, home, proj, minutes: proj.min?.mean ?? null, actual: played };
      })
      .filter((x) => Object.keys(x.proj).length > 0)
      .sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0));
  }, [entries, games, prior, game]);
}

const range = (p?: StatProjection) => (p ? `${p.lo}–${p.hi}` : "");

/** How many finished stat lines landed inside the projected range. */
export function rangeHits(
  rows: { proj: Partial<Record<NbaStatKey, StatProjection>>; actual: NbaLogRow | null }[],
  stats: NbaStatKey[],
) {
  let inside = 0;
  let total = 0;
  for (const r of rows) {
    if (!r.actual) continue;
    for (const k of stats) {
      const p = r.proj[k];
      if (!p) continue;
      const v = statValue(r.actual, k);
      total += 1;
      if (v >= p.lo && v <= p.hi) inside += 1;
    }
  }
  return { inside, total };
}

export function NbaPropsBoard({
  game,
  hideLines = false,
}: {
  game: NbaGame;
  /** Leave out the "DraftKings lines vs. model" panel (the game page shows the saved prop board above). */
  hideLines?: boolean;
}) {
  const stats = useNbaGameRosterStats(game);
  const props = useNbaGameProps(game);
  const stars = useNbaRebStars();
  const against = useAgainst();
  const projected = useProjections(game, stats.data);
  const [more, setMore] = useState(false);
  const [market, setMarket] = useState<NbaStatKey | "all">("all");
  const columns = more ? [...BOARD_STATS, ...MORE_STATS] : BOARD_STATS;

  const byPlayer = useMemo(
    () => new Map(projected.map((p) => [p.entry.player.id, p])),
    [projected],
  );

  const offers = useMemo(() => {
    const list = props.data?.offers ?? [];
    return list
      .map((o: NbaPropOffer) => {
        const p = byPlayer.get(o.playerId)?.proj[o.stat];
        const x = o.stat === "reb" ? stars.data?.inputs?.[o.playerId] : undefined;
        const star =
          o.stat === "reb" &&
          isRebStar(x, o.line, o.underOdds) &&
          !against.has(propKey(game.id, o.playerName)) &&
          rebStars(o.line, rebProjection(x!), game.date)
            ? rebProjection(x!)
            : null;
        return { o, p, e: p ? evaluateProp(o.line, p, o.overOdds, o.underOdds) : null, star };
      })
      .filter((x) => market === "all" || x.o.stat === market)
      .sort(
        (a, b) =>
          Number(b.star != null) - Number(a.star != null) ||
          (b.e?.edge ?? -1) - (a.e?.edge ?? -1) ||
          (b.e?.prob ?? 0) - (a.e?.prob ?? 0),
      );
  }, [props.data, byPlayer, market, stars.data, against, game.id]);
  const starCount = offers.filter((x) => x.star != null).length;

  const loading = stats.isLoading;
  const teams = [game.away.team, game.home.team];
  const finished = game.status === "final";
  const hits = useMemo(() => rangeHits(projected, [...BOARD_STATS, ...MORE_STATS]), [projected]);

  return (
    <div className="space-y-6">
      {finished && hits.total ? (
        <Panel>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="label-mono">How the ranges did</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {Math.round((100 * hits.inside) / hits.total)}%
                <span className="ml-2 text-sm font-normal text-mute">
                  of {hits.total} stat lines landed inside the range
                </span>
              </p>
            </div>
            <p className="max-w-md font-mono text-[10px] uppercase tracking-wider text-faint">
              Projections use only games before this one. Ranges are built to hold about{" "}
              {Math.round(NBA_RANGE_TARGET * 100)}% of results; one game swings a lot, the long-run
              rate is what counts.
            </p>
          </div>
        </Panel>
      ) : null}
      {hideLines ? null : (
        <Panel padded={false}>
          <PanelHeader
            title="DraftKings lines vs. model"
            aside={
              <span className="label-mono">
                {props.isLoading
                  ? "Loading lines…"
                  : props.data?.available
                    ? `${offers.length} props${starCount ? ` · ${starCount} ★ rebound under${starCount === 1 ? "" : "s"}` : ""}`
                    : "None posted yet"}
              </span>
            }
          />
          {props.data?.available ? (
            <>
              <div className="flex flex-wrap gap-2 border-b border-line/10 px-4 py-3">
                <Chip active={market === "all"} onClick={() => setMarket("all")}>
                  All
                </Chip>
                {BOARD_STATS.concat(MORE_STATS).map((s) => (
                  <Chip
                    key={s}
                    active={market === s}
                    onClick={() => setMarket(s)}
                    title={STAT_LABEL[s]}
                  >
                    {STAT_SHORT[s]}
                  </Chip>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                      <th className="px-4 py-2 font-normal">Player</th>
                      <th className="px-2 py-2 font-normal">Market</th>
                      <th className="px-2 py-2 text-right font-normal">Line</th>
                      <th className="px-2 py-2 text-right font-normal">Over</th>
                      <th className="px-2 py-2 text-right font-normal">Under</th>
                      <th className="px-2 py-2 text-right font-normal">Proj</th>
                      <th className="px-2 py-2 font-normal">Lean</th>
                      <th className="px-4 py-2 text-right font-normal">Edge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/5">
                    {offers.slice(0, 120).map(({ o, p, e, star }) => (
                      <tr
                        key={`${o.playerId}-${o.stat}-${o.line}`}
                        className={
                          star != null ? "bg-acc/[0.06] hover:bg-acc/10" : "hover:bg-line/5"
                        }
                      >
                        <td className="px-4 py-2">
                          <Link
                            to="/nba/players/$playerId"
                            params={{ playerId: o.playerId }}
                            className="font-medium hover:text-acc"
                          >
                            {o.playerName}
                          </Link>
                          <span className="ml-2 font-mono text-[10px] text-faint">
                            {o.teamAbbr}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-mute">
                          {star != null ? (
                            <span
                              className="mr-1 font-mono text-acc"
                              title={`★ Rebound under: projection ${star.toFixed(1)} is 10%+ below the line (season + last-10 rebounds per minute × recent minutes)`}
                            >
                              {rebStars(o.line, star, game.date)} Under
                            </span>
                          ) : null}
                          {o.market}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{o.line}</td>
                        <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-mute">
                          {o.overOdds ?? "—"}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-mute">
                          {o.underOdds ?? "—"}
                        </td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">
                          {p ? p.mean.toFixed(1) : "—"}
                        </td>
                        <td
                          className={`px-2 py-2 font-mono text-[11px] uppercase ${e ? (e.pick === "over" ? "text-win" : "text-loss") : "text-faint"}`}
                        >
                          {e ? `${e.pick} · ${pct(e.prob, 0)}` : "no data"}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-mono text-[12px] tabular-nums ${e?.edge == null ? "text-faint" : e.edge > 0.03 ? "text-win" : e.edge < 0 ? "text-loss" : "text-mute"}`}
                        >
                          {e?.edge == null
                            ? "—"
                            : `${e.edge > 0 ? "+" : ""}${(e.edge * 100).toFixed(1)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-faint">
                Edge = model chance of the lean minus the price&apos;s implied chance (vig not
                removed). ★ = rebound under: research projection 10%+ below the line, 8+ games,
                under priced −160 or better (★★★ = line 4.5 or 5.5, or 30%+ below). A research tool,
                not betting advice.
              </p>
            </>
          ) : (
            <p className="px-4 py-6 text-center font-mono text-xs text-mute">
              {props.isLoading
                ? "Loading lines…"
                : "ESPN hasn't posted DraftKings props for this game yet — projections below still work."}
            </p>
          )}
        </Panel>
      )}

      {teams.map((team) => {
        const list = projected.filter((p) => p.entry.player.teamId === team.id);
        return (
          <Panel key={team.id} padded={false}>
            <PanelHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <NbaLogo team={team} className="size-6" />
                  {team.name}
                </span>
              }
              aside={
                team === teams[0] ? (
                  <button
                    type="button"
                    onClick={() => setMore((v) => !v)}
                    className="font-mono text-[10px] uppercase tracking-wider text-acc"
                  >
                    {more ? "Fewer stats" : "More stats"}
                  </button>
                ) : null
              }
            />
            {!list.length ? (
              <p className="px-4 py-6 text-center font-mono text-xs text-mute">
                {loading
                  ? "Loading rotation and game logs…"
                  : "No game logs available for this team yet."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                      <th className="px-4 py-2 font-normal">Player</th>
                      <th className="px-2 py-2 text-right font-normal" title="Projected minutes">
                        MIN
                      </th>
                      {columns.map((k) => (
                        <th
                          key={k}
                          className="px-2 py-2 text-right font-normal"
                          title={STAT_LABEL[k]}
                        >
                          {STAT_SHORT[k]}
                        </th>
                      ))}
                      <th className="px-4 py-2 text-right font-normal">GP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/5">
                    {list.map(({ entry, proj, minutes, actual }) => {
                      const out = /out/i.test(entry.player.status ?? "");
                      return (
                        <tr
                          key={entry.player.id}
                          className={`hover:bg-line/5 ${out ? "opacity-50" : ""}`}
                        >
                          <td className="px-4 py-2.5">
                            <Link
                              to="/nba/players/$playerId"
                              params={{ playerId: entry.player.id }}
                              className="font-medium hover:text-acc"
                            >
                              {entry.player.name}
                            </Link>
                            <span className="ml-2 font-mono text-[10px] text-faint">
                              {entry.player.position}
                            </span>
                            {entry.player.status ? (
                              <span
                                className={`ml-2 font-mono text-[9px] uppercase ${out ? "text-loss" : "text-mute"}`}
                              >
                                {entry.player.status}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums text-mute">
                            {minutes ? minutes.toFixed(0) : "—"}
                          </td>
                          {columns.map((k) => (
                            <td key={k} className="px-2 py-2.5 text-right font-mono tabular-nums">
                              {proj[k] ? (
                                <>
                                  <span>{proj[k]!.mean.toFixed(1)}</span>
                                  <span className="ml-1 text-[10px] text-faint">
                                    {range(proj[k])}
                                  </span>
                                  {finished && actual
                                    ? (() => {
                                        const v = statValue(actual, k);
                                        const inside = v >= proj[k]!.lo && v <= proj[k]!.hi;
                                        return (
                                          <span
                                            className={`block text-[11px] ${inside ? "text-win" : "text-loss"}`}
                                            title={
                                              inside ? "Inside the range" : "Outside the range"
                                            }
                                          >
                                            {inside ? "✓" : "✗"} {v}
                                          </span>
                                        );
                                      })()
                                    : null}
                                </>
                              ) : (
                                "—"
                              )}
                            </td>
                          ))}
                          <td className="px-4 py-2.5 text-right font-mono text-[11px] text-faint">
                            {proj.pts?.games ?? 0}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        );
      })}
      <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
        Projection = recent games weighted most, last season filling in early on, nudged for the
        game&apos;s expected scoring. Small grey range = where about{" "}
        {Math.round(NBA_RANGE_TARGET * 100)}% of results land for projections this size (checked on
        past seasons, using only games before each one).
        {finished ? " Green/red = the actual result, inside/outside the range." : ""}
      </p>
    </div>
  );
}

const price = (o: number | null) => (o == null ? "—" : o > 0 ? `+${o}` : `−${-o}`);

/** "★★★" for the strong rebound unders, else "★". */
const rebStars = (line: number, proj: number, when: string) =>
  "★".repeat(reboundStars(isRebStrong(line, proj), when));

/** One of today's ★ picks: the line and price when it first qualified, what it is now, and the best book. */
function SlatePick({ p }: { p: RebSlatePick }) {
  const moved = p.line !== p.first.line || p.under !== p.first.under;
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm">
          <span className="mr-1 font-mono text-acc">{rebStars(p.first.line, p.proj, p.date)}</span>
          <Link
            to="/nba/players/$playerId"
            params={{ playerId: p.playerId }}
            className="font-medium hover:text-acc"
          >
            {p.player}
          </Link>
          <AbbrLogo league="nba" abbr={p.team} className="ml-2 size-4" />
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-faint" suppressHydrationWarning>
          <MatchupText league="nba" text={p.game} className="size-4" /> ·{" "}
          {new Date(p.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} · proj{" "}
          {p.proj.toFixed(1)}
        </p>
      </div>
      <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
        <p>
          Under {p.first.line} <span className="text-mute">{price(p.first.under)}</span>
        </p>
        {moved ? (
          <p
            className={`mt-0.5 text-[10px] ${p.live && p.line >= p.first.line ? "text-faint" : "text-loss"}`}
          >
            now {p.line} {price(p.under)}
            {p.line < p.first.line ? " · pass" : p.live ? "" : " · no longer a ★"}
          </p>
        ) : null}
        {p.best && p.live ? (
          <p className="mt-0.5 text-[10px] text-win">
            best {p.best[0]} {price(p.best[1])} {p.best[2]}
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** "gameId|name" of rebound unders the model props job says to skip. */
function useAgainst(): Set<string> {
  const q = useQuery({
    queryKey: ["model-props", "nba"],
    queryFn: () => getModelProps({ data: { league: "nba" } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return useMemo(() => new Set(q.data?.against ?? []), [q.data]);
}

/** This season's graded ★ rebound unders: today's picks, the record and the latest results. */
export function NbaRebStarsRecord() {
  const stars = useNbaRebStars();
  const slate = useNbaRebSlate();
  // the picks as posted, until each game starts
  const upcoming = (slate.data?.picks ?? []).filter((p) => Date.parse(p.date) > Date.now());
  // our newer model says skip: those lost money as a group, so they come off the list
  const against = useAgainst();
  const today = upcoming.filter(
    (p) => !against.has(propKey(p.id, p.player)) && rebStars(p.first.line, p.proj, p.date) !== "",
  );
  const skipped = upcoming.filter((p) => against.has(propKey(p.id, p.player)));
  const f = stars.data;
  // the strong ones this season, at the price each was graded at
  const strong = (f?.picks ?? []).filter((p) => isRebStrong(p[5], p[7]));
  const sw = strong.filter((p) => p[9] === "win").length;
  const sl = strong.filter((p) => p[9] === "loss").length;
  const su = strong.reduce((t, p) => {
    if (p[9] !== "win") return p[9] === "loss" ? t - 1 : t;
    const o = p[6] ?? -110;
    return t + (o > 0 ? o / 100 : 100 / -o);
  }, 0);
  const [w, l, pu, units] = f?.record ?? [0, 0, 0, 0];
  const roi = w + l ? (units / (w + l)) * 100 : null;
  const recent = (f?.picks ?? []).slice(-8).reverse();
  return (
    <Panel padded={false}>
      <PanelHeader
        title="★ Rebound unders"
        aside={
          <span className="label-mono">
            {stars.isLoading
              ? "Loading…"
              : w + l
                ? `${w}-${l}${pu ? `-${pu}` : ""} · ${units > 0 ? "+" : ""}${units.toFixed(2)}u · ROI ${roi! > 0 ? "+" : ""}${roi!.toFixed(1)}%`
                : "No graded picks yet"}
          </span>
        }
      />
      {today.length ? (
        <div className="border-b border-line/10 pb-1">
          <p className="px-4 pt-3 font-mono text-[10px] uppercase tracking-wider text-faint">
            Upcoming · line and price when each first qualified
          </p>
          <ul className="divide-y divide-line/5">
            {today.map((p) => (
              <SlatePick key={`${p.id}-${p.playerId}`} p={p} />
            ))}
          </ul>
        </div>
      ) : null}
      {skipped.length ? (
        <p className="border-b border-line/10 px-4 py-3 font-mono text-[11px] text-faint">
          Skipped, our newer model disagrees:{" "}
          {skipped.map((p) => `${p.player} u${p.line}`).join(", ")}
        </p>
      ) : null}
      <div className="space-y-2 px-4 py-3 text-sm text-mute">
        {sw + sl ? (
          <p className="font-mono text-[12px] text-foreground">
            ★ this season: {sw}-{sl} · {su > 0 ? "+" : ""}
            {su.toFixed(2)}u
          </p>
        ) : null}
        <p>
          <span className="font-semibold text-foreground">
            The under when a player&apos;s rebound projection is 10%+ below the line.
          </span>{" "}
          Projection = rebounds per minute (60% season, 40% last 10 games) × recent minutes, this
          season&apos;s games only, 8+ games played; only when the under is priced −160 or better.
        </p>
        <p>
          <span className="font-mono text-acc">★</span> = the line is 4.5 or 5.5, or the projection
          is 30%+ below it: 1,482-1,021 (+8.6%) since 2022-23 at the last line before the game, up
          in 4 of 5 seasons. The rest lost (1,139-1,033, −2.0%), so from December 29, 2026 they
          aren&apos;t best bets.
        </p>
        <p>
          <span className="font-semibold text-foreground">Skipped picks.</span> When our newer
          minutes-based model gives the under less than its price needs, there&apos;s no ★. Those
          went −1.6% on 2,212 bets since 2023-24; the rest of the ★ picks it could rate made +8.5%.
          The season record above still counts every pick.
        </p>
        <p>
          <span className="font-semibold text-foreground">Bet these early.</span> Books move toward
          this side: the same picks did worse at the closing number in 2023-24 and this season.
        </p>
        <p className="font-mono text-[10px] text-faint">
          The −160 cut was picked after seeing those seasons (heavily juiced unders won often but
          lost money every season). Expect smaller returns than the backtest: about +1% to +5%.
        </p>
      </div>
      {recent.length ? (
        <div className="overflow-x-auto border-t border-line/10">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-normal">Date</th>
                <th className="px-2 py-2 font-normal">Player</th>
                <th className="px-2 py-2 font-normal">Game</th>
                <th className="px-2 py-2 text-right font-normal">Line</th>
                <th className="px-2 py-2 text-right font-normal">Under</th>
                <th className="px-2 py-2 text-right font-normal">Proj</th>
                <th className="px-4 py-2 text-right font-normal">Reb</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {recent.map((p) => (
                <tr key={`${p[1]}-${p[3]}`}>
                  <td
                    className="px-4 py-2 font-mono text-[11px] text-mute"
                    suppressHydrationWarning
                  >
                    {new Date(p[0]).toLocaleDateString([], { month: "numeric", day: "numeric" })}
                  </td>
                  <td className="px-2 py-2">
                    {p[3]} <span className="font-mono text-[10px] text-faint">{p[4]}</span>
                  </td>
                  <td className="px-2 py-2 font-mono text-[11px] text-mute">{p[2]}</td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">u{p[5]}</td>
                  <td className="px-2 py-2 text-right font-mono text-[12px] tabular-nums text-mute">
                    {p[6] ?? "—"}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums text-mute">
                    {p[7].toFixed(1)}
                  </td>
                  <td
                    className={`px-4 py-2 text-right font-mono tabular-nums ${p[9] === "win" ? "text-win" : p[9] === "loss" ? "text-loss" : "text-mute"}`}
                  >
                    {p[8]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

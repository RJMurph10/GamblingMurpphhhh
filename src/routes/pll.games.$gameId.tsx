import { TeamIcon } from "@/components/shared/TeamText";
import { useMemo, useState } from "react";
import { BookLogo } from "@/components/shared/BookLogo";
import { useQueries } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { PllLinesNote, PllLogo, PllSourceNote } from "@/components/pll/PllBits";
import { PllGameRosters } from "@/components/pll/PllGameRosters";
import { PllPlayByPlay } from "@/components/pll/PllPlayByPlay";
import { PllTeamStats } from "@/components/pll/PllTeamStats";
import { PllGameBox } from "@/components/pll/PllGameBox";
import { usePllTeamStats } from "@/lib/pll/team-stats";
import { usePllPlays } from "@/lib/pll/use-pll-plays";
import { pbpQuarters } from "@/lib/pll/play-by-play";
import { buildPllProbabilities, PLL_CLOCK } from "@/lib/pll/pll-probabilities";
import { usePllWeather } from "@/lib/pll/weather";
import { weatherText } from "@/lib/clax/clax";
import { PllBestBets, PllModelCard } from "@/components/pll/PllModel";
import { ProbabilityGraph, type ProbabilityKey } from "@/components/shared/ProbabilityGraph";
import {
  americanText,
  lineResult,
  linesFor,
  spreadText,
  type PllLine,
  type PllLinesFile,
} from "@/lib/pll/lines";

import {
  isPllClubId,
  PHASE_LABEL,
  pllDate,
  teamOf,
  type PllGame,
  type PllSeason,
  type PllTeam,
} from "@/lib/pll/pll";
import { getPllSeason } from "@/lib/pll/pll.functions";
import { PLL_SEASONS, usePllLines } from "@/lib/pll/use-pll";

export const Route = createFileRoute("/pll/games/$gameId")({
  head: () => ({ meta: [{ title: "Game — GamblingPLL" }] }),
  component: PllGamePage,
});

/** Finds the game: 2019-2021 ids carry their season ("wiki-2019-…"); ESPN ids are looked up newest first. */
function useGame(id: string) {
  const wiki = /^wiki-(\d{4})-/.exec(id);
  const seasons = wiki ? [Number(wiki[1])] : [...PLL_SEASONS].filter((s) => s >= 2022).reverse();
  const qs = useQueries({
    queries: seasons.map((season) => ({
      queryKey: ["pll-season", season],
      queryFn: () => getPllSeason({ data: { season } }),
      staleTime: 5 * 60_000,
    })),
  });
  return useMemo(() => {
    for (const q of qs) {
      const g = q.data?.games.find((x) => x.id === id);
      if (g) return { game: g, season: q.data, loading: false };
    }
    return {
      game: undefined as PllGame | undefined,
      season: undefined,
      loading: qs.some((q) => q.isLoading),
    };
  }, [qs, id]);
}

function PllGamePage() {
  const { gameId } = Route.useParams();
  const { game, season, loading } = useGame(gameId);
  const linesQ = usePllLines();
  const [tab, setTab] = useState<"game" | "stats" | "markets" | "rosters" | "information">("game");
  const plays = usePllPlays(game);
  const teamStats = usePllTeamStats(game);
  if (!game)
    return (
      <Panel>
        <p className="py-8 text-center font-mono text-xs text-mute">
          {loading ? "Loading game…" : "Game not found."}
        </p>
      </Panel>
    );
  const away = teamOf(season, game.away.teamId);
  const home = teamOf(season, game.home.teamId);
  const started = game.status !== "scheduled";
  // ESPN's quarter scores are sometimes missing (all zeros): the play-by-play's goals fill them in
  const sum = (q: number[]) => q.reduce((a, b) => a + b, 0);
  const espnOk =
    game.status !== "final" ||
    (sum(game.home.quarters) === game.home.score && sum(game.away.quarters) === game.away.score);
  const pq = !espnOk && plays ? pbpQuarters(plays) : null;
  const quarters = {
    home: pq ? pq.home : game.home.quarters,
    away: pq ? pq.away : game.away.quarters,
  };
  const n = Math.max(4, quarters.home.length, quarters.away.length);
  const cols = Array.from({ length: n }, (_, i) =>
    i < 4 ? `Q${i + 1}` : n > 5 ? `OT${i - 3}` : "OT",
  );
  const won = (me: number | null, them: number | null) =>
    game.status === "final" && (me ?? 0) > (them ?? 0);
  return (
    <div className="space-y-6">
      <ScoreBox game={game} season={season} lines={linesQ.data} />

      <PllBestBets game={game} away={away} home={home} />
      <nav
        className={`grid ${started ? "grid-cols-5" : "grid-cols-4"} border-b border-line/15`}
        aria-label="Game tabs"
      >
        {(
          [
            ["game", "Gamecast"],
            ["stats", "Stats"],
            ...(started ? ([["markets", "Markets"]] as const) : []),
            ["rosters", "Rosters"],
            ["information", "Information"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setTab(v)}
            aria-pressed={tab === v}
            className={`min-w-0 border-b-2 px-0.5 py-3 font-disp text-[11px] font-semibold uppercase tracking-normal sm:px-3 sm:text-sm sm:tracking-wider transition-colors ${tab === v ? "border-acc text-foreground" : "border-transparent text-mute hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "rosters" ? <PllGameRosters game={game} season={season} /> : null}

      {tab === "information" ? <PllGameInfo game={game} /> : null}

      {tab === "game" && started && quarters.home.length ? (
        <Panel padded={false}>
          <PanelHeader title="Goals by quarter" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2 text-left font-normal">Team</th>
                  {cols.map((c) => (
                    <th key={c} className="px-2 py-2 text-right font-normal">
                      {c}
                    </th>
                  ))}
                  <th className="px-4 py-2 text-right font-normal">T</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {[
                  [away, game.away, quarters.away],
                  [home, game.home, quarters.home],
                ].map(([t, s, q]) => (
                  <tr key={(s as PllGame["home"]).teamId}>
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2">
                        <PllLogo team={t as never} className="size-5" />
                        {(t as { short?: string } | undefined)?.short}
                      </span>
                    </td>
                    {cols.map((c, i) => (
                      <td key={c} className="px-2 py-2 text-right font-mono tabular-nums text-mute">
                        {(q as number[])[i] ?? ""}
                      </td>
                    ))}
                    <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums">
                      {(s as PllGame["home"]).score ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      {tab === "stats" ? (
        <div className="space-y-6">
          {teamStats ? <PllTeamStats rows={teamStats} away={away} home={home} /> : null}
          <PllGameBox game={game} away={away} home={home} />
        </div>
      ) : null}

      {tab === "game" ? <PllPlayByPlay game={game} season={season} /> : null}

      {tab === "game" && !started ? (
        <div className="space-y-6">
          <PllModelCard game={game} away={away} home={home} />
          <GameLines game={game} season={season} lines={linesQ.data} />
        </div>
      ) : null}

      {tab === "markets" && started ? (
        <PllMarkets game={game} season={season} lines={linesQ.data} plays={plays} />
      ) : null}
    </div>
  );
}

/**
 * The Markets tab for live and finished games, laid out like the NFL one: a Probabilities / All lines
 * switch; Probabilities graphs the moneyline, cover and over/under through the game (our lacrosse model,
 * src/lib/pll/pll-probabilities.ts), All lines is the opener, close and every book.
 */
function PllMarkets({
  game,
  season,
  lines,
  plays,
}: {
  game: PllGame;
  season?: PllSeason;
  lines?: PllLinesFile | null;
  plays: ReturnType<typeof usePllPlays>;
}) {
  const [view, setView] = useState<"model" | "lines">("model");
  const [market, setMarket] = useState<"moneyline" | "cover" | "total">("moneyline");
  const lg = linesFor(game, season, lines);
  const line = lg?.latest;
  const points = useMemo(() => buildPllProbabilities(game, line, plays), [game, line, plays]);
  const awayT = teamOf(season, game.away.teamId);
  const homeT = teamOf(season, game.home.teamId);
  const side = (t: PllTeam | undefined, fallback: string, color: string) => ({
    abbr: t?.short ?? fallback,
    color: t?.color ? (t.color.startsWith("#") ? t.color : `#${t.color}`) : color,
    team: t,
  });
  const away = side(awayT, "Away", "#64748b");
  const home = side(homeT, "Home", "#94a3b8");
  const key: ProbabilityKey =
    market === "total"
      ? "overProbability"
      : market === "cover"
        ? "homeCoverProbability"
        : "homeWinProbability";
  const sparse = !plays?.length;
  const note =
    (market === "total"
      ? "Over chance is our estimate from the score, the clock and the pregame total: goals still to come follow the line, not the pace so far."
      : market === "cover"
        ? "Cover chance is our estimate from the score, the clock and the pregame spread."
        : "Win chance is our estimate from the score, the clock and the pregame moneyline.") +
    (sparse
      ? game.status === "live"
        ? " Live, it updates at each quarter break and at the current score; the play-by-play fills it in once the game's sheet is in."
        : " No play-by-play for this game, so it's drawn at each quarter break."
      : "");
  const fav =
    line?.spread == null ? null : line.spread <= 0 ? (
      <>
        <TeamIcon team={home} /> {spreadText(line.spread)}
      </>
    ) : (
      <>
        <TeamIcon team={away} /> {spreadText(-line.spread)}
      </>
    );
  return (
    <section className="space-y-6">
      <div
        className="grid grid-cols-2 gap-1 rounded-lg border border-line/10 p-1"
        role="tablist"
        aria-label="Markets view"
      >
        {(
          [
            ["model", "Probabilities"],
            ["lines", "All lines"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`rounded-md px-2 py-2.5 font-disp text-xs font-semibold uppercase tracking-wider transition-colors sm:text-sm ${view === v ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "lines" ? (
        <GameLines game={game} season={season} lines={lines} />
      ) : (
        <Panel>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
              Probabilities
            </h2>
            <div className="text-right text-xs text-mute">
              <div>
                Spread:{" "}
                <span className="font-mono font-semibold text-foreground">{fav ?? "—"}</span>
              </div>
              <div className="mt-1">
                ML:{" "}
                <span className="font-mono font-semibold text-foreground">
                  <TeamIcon team={away} /> {americanText(line?.mlAway)} / <TeamIcon team={home} />{" "}
                  {americanText(line?.mlHome)}
                </span>
              </div>
              <div className="mt-1">
                Total:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {line?.total ?? "—"}
                </span>
              </div>
            </div>
          </div>
          <div
            className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-line/10 p-1"
            role="tablist"
            aria-label="Probability type"
          >
            {(
              [
                ["moneyline", "Moneyline"],
                ["cover", "Cover"],
                ["total", "Total"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={market === v}
                onClick={() => setMarket(v)}
                className={`rounded-md px-2 py-2.5 font-disp text-xs font-semibold uppercase tracking-wider transition-colors sm:text-sm ${market === v ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ProbabilityGraph
            points={points}
            probabilityKey={key}
            away={away}
            home={home}
            logo={(t) => <PllLogo team={t.team} className="size-8" />}
            totalLine={line?.total ?? undefined}
            clock={PLL_CLOCK}
            note={points.length ? note : undefined}
            unavailableText={
              lg
                ? market === "total"
                  ? "Over/under probability needs the game's pregame total, which isn't saved for this game."
                  : market === "cover"
                    ? "Cover probability needs the game's pregame spread, which isn't saved for this game."
                    : "Win probability needs the game's pregame line, which isn't saved for this game."
                : "No pregame line is saved for this game, so there's nothing to graph."
            }
          />
        </Panel>
      )}
    </section>
  );
}

/**
 * The score box, laid out like the NFL game page: each club's logo with its name and record, the score
 * beside it (winner highlighted), the status in the middle (FINAL / FINAL/OT with date and place, a live
 * clock, or VS and the start time), and the line underneath (spread, moneyline, total).
 */
function ScoreBox({
  game,
  season,
  lines,
}: {
  game: PllGame;
  season?: PllSeason;
  lines?: PllLinesFile | null;
}) {
  const away = teamOf(season, game.away.teamId);
  const home = teamOf(season, game.home.teamId);
  const started = game.status !== "scheduled";
  const isFinal = game.status === "final";
  const isOT = game.home.quarters.length > 4 || /OT/i.test(game.detail);
  const awayWon = isFinal && (game.away.score ?? 0) > (game.home.score ?? 0);
  const homeWon = isFinal && (game.home.score ?? 0) > (game.away.score ?? 0);
  const lg = linesFor(game, season, lines);
  const line = lg?.latest;
  const res = line ? lineResult(game, line) : null;
  const club = (t: PllTeam | undefined, side: PllGame["home"]) =>
    // national teams (international games) have no team page: their flag and name
    isPllClubId(side.teamId) ? (
      <Link
        to="/pll/teams/$teamId"
        params={{ teamId: side.teamId }}
        className="group flex flex-col items-center gap-1 text-center"
      >
        <PllLogo
          team={t}
          className="size-10 transition-transform group-hover:scale-105 sm:size-14"
        />
        {side.record ? (
          <span className="font-mono text-xs text-mute group-hover:text-acc">{side.record}</span>
        ) : null}
      </Link>
    ) : (
      <div className="flex flex-col items-center gap-1 text-center">
        <PllLogo team={t} className="h-10 w-auto rounded-sm sm:h-14" />
        <span className="font-mono text-xs text-mute">{t?.short}</span>
      </div>
    );
  const score = (n: number | null, won: boolean) => (
    <span
      className={`font-mono text-3xl font-bold tabular-nums sm:text-5xl ${won ? "text-acc" : ""}`}
    >
      {started ? (n ?? "") : ""}
    </span>
  );
  // the favorite and its spread, as the NFL page shows it: its logo and the number
  const fav = line?.spread == null ? undefined : line.spread <= 0 ? home : away;
  const favNumber =
    line?.spread == null ? null : spreadText(line.spread <= 0 ? line.spread : -line.spread);
  const coverClass =
    res?.cover == null || res.cover === "push"
      ? ""
      : (res.cover === "home") === line!.spread! <= 0
        ? "text-win"
        : "text-loss";
  const ouClass = res?.ou === "over" ? "text-win" : res?.ou === "under" ? "text-loss" : "";
  return (
    <Panel className="p-4 sm:p-6">
      <div className="mx-auto flex max-w-2xl items-center justify-between">
        <div className="flex items-center gap-3 sm:gap-6">
          {club(away, game.away)}
          {score(game.away.score, awayWon)}
        </div>
        <div className="flex flex-col items-center justify-center px-2 text-center">
          {game.status === "live" ? (
            <span className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-win sm:text-sm">
              <span className="size-2 animate-pulse rounded-full bg-win" />
              {game.detail || "Live"}
            </span>
          ) : (
            <span
              className={`font-disp font-bold tracking-wider ${isFinal ? "text-lg text-acc sm:text-xl" : "text-base text-mute sm:text-lg"}`}
            >
              {isFinal ? (isOT ? "FINAL/OT" : "FINAL") : "VS"}
            </span>
          )}
          <span className="font-mono text-[11px] text-mute" suppressHydrationWarning>
            {pllDate(game.date, !isFinal)}
          </span>
          {game.venue || game.city ? (
            <span
              className="mt-0.5 max-w-[12rem] truncate font-mono text-[10px] text-faint"
              title={[game.venue, game.city].filter(Boolean).join(", ")}
            >
              {game.city || game.venue}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3 sm:gap-6">
          {score(game.home.score, homeWon)}
          {club(home, game.home)}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line/10 pt-3 font-mono text-[11px] text-mute">
        <span>Spread:</span>
        <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${coverClass}`}>
          {favNumber ? (
            <>
              <PllLogo team={fav} className="size-4" />
              {favNumber}
            </>
          ) : (
            "—"
          )}
        </span>
        <span>·</span>
        <span>O/U:</span>
        <span className={`font-semibold tabular-nums ${ouClass}`}>{line?.total ?? "—"}</span>
      </div>
    </Panel>
  );
}

const BOOK_NAMES: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  williamhill_us: "Caesars",
  caesars: "Caesars",
  espnbet: "theScore Bet",
  fanatics: "Fanatics",
  hardrockbet: "Hard Rock",
  bet365: "bet365",
  betrivers: "BetRivers",
  ballybet: "Bally Bet",
  bovada: "Bovada",
  betonlineag: "BetOnline",
  mybookieag: "MyBookie",
  lowvig: "LowVig",
  pll_reference: "PLL reference (no-vig)",
  polymarket: "Polymarket",
};

/** The game's lines: consensus opener and latest (spread, moneyline, total), result, and every book. */
function GameLines({
  game,
  season,
  lines,
}: {
  game: PllGame;
  season?: PllSeason;
  lines?: PllLinesFile | null;
}) {
  const lg = linesFor(game, season, lines);
  const home = teamOf(season, game.home.teamId)?.short ?? "Home";
  const away = teamOf(season, game.away.teamId)?.short ?? "Away";
  const res = lg ? lineResult(game, lg.latest) : null;
  const row = (label: string, l: PllLine) => (
    <tr key={label}>
      <td className="px-4 py-1.5 text-mute">{label}</td>
      <td className="px-2 py-1.5 text-right">
        {home} {spreadText(l.spread)}
      </td>
      <td className="px-2 py-1.5 text-right">
        {americanText(l.mlAway)} / {americanText(l.mlHome)}
      </td>
      <td className="px-4 py-1.5 text-right">{l.total ?? "—"}</td>
    </tr>
  );
  const books = lg ? Object.entries(lg.books) : [];
  return (
    <Panel padded={false}>
      <PanelHeader title="Lines" />
      {lg ? (
        <>
          <table className="w-full font-mono text-xs tabular-nums">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-normal" />
                <th className="px-2 py-2 text-right font-normal">Spread</th>
                <th className="px-2 py-2 text-right font-normal">
                  ML {away} / {home}
                </th>
                <th className="px-4 py-2 text-right font-normal">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {row("Open", lg.open)}
              {row(game.status === "final" ? "Close" : "Latest", lg.latest)}
            </tbody>
          </table>
          {res ? (
            <p className="px-4 py-2 font-mono text-[11px] text-mute">
              {res.cover === "push"
                ? "Spread pushed"
                : `${res.cover === "home" ? home : away} covered`}
              {res.ou ? ` · ${res.ou === "push" ? "total pushed" : `went ${res.ou}`}` : ""}
              {res.favWon == null ? "" : ` · favorite ${res.favWon ? "won" : "lost"}`}
            </p>
          ) : null}
          {books.length ? (
            <div className="overflow-x-auto border-t border-line/5">
              <table className="w-full min-w-[420px] font-mono text-xs tabular-nums">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-faint">
                    <th className="px-4 py-2 font-normal">Book</th>
                    <th className="px-2 py-2 text-right font-normal">{home} spread</th>
                    <th className="px-2 py-2 text-right font-normal">ML</th>
                    <th className="px-4 py-2 text-right font-normal">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/5">
                  {books.map(([k, b]) => (
                    <tr key={k}>
                      <td className="px-4 py-1.5 font-sans text-mute">
                        <BookLogo book={k} className="mr-1.5" />
                        {BOOK_NAMES[k] ?? k}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {b.spread
                          ? `${spreadText(b.spread[0])} (${americanText(b.spread[1])})`
                          : "—"}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {b.ml ? `${americanText(b.ml[1])} / ${americanText(b.ml[0])}` : "—"}
                      </td>
                      <td className="px-4 py-1.5 text-right">{b.total ? b.total[0] : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
      <div className="space-y-2 px-4 py-3">
        <PllLinesNote hasLines={Boolean(lg)} />
        <PllSourceNote season={game.season} />
      </div>
    </Panel>
  );
}

/**
 * The Information tab, like the other sports': when and where, the round, TV, and the faceoff weather
 * (Open-Meteo, saved after the game; the week's host city).
 */
function PllGameInfo({ game }: { game: PllGame }) {
  const weatherQ = usePllWeather();
  const w = weatherQ.data?.[game.id];
  const when = new Date(game.date).toLocaleString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const rows: [string, string][] = [
    ["Faceoff", when],
    ...(game.venue ? ([["Venue", game.venue]] as [string, string][]) : []),
    ...(game.city ? ([["Where", game.city]] as [string, string][]) : []),
    [
      "Game",
      [PHASE_LABEL[game.phase], game.weekLabel].filter(Boolean).join(" · ") || String(game.season),
    ],
    ...(game.tv?.length ? ([["TV", game.tv.join(" · ")]] as [string, string][]) : []),
  ];
  const weather: [string, string][] = !w
    ? []
    : w[5]
      ? [["Weather", "Indoors"]]
      : [
          ...(w[0] != null ? ([["Temperature", `${w[0]}°F`]] as [string, string][]) : []),
          ...(w[4] != null && weatherText(w[4])
            ? ([["Conditions", weatherText(w[4])]] as [string, string][])
            : []),
          ...(w[2] != null
            ? ([
                ["Wind", `${w[2]} mph${w[3] != null && w[3] > w[2] ? `, gusts ${w[3]} mph` : ""}`],
              ] as [string, string][])
            : []),
          ...(w[1] != null
            ? ([["Precipitation", w[1] ? `${w[1]} in` : "None"]] as [string, string][])
            : []),
        ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel>
        <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
          Game information
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-mute">{k}</dt>
              <dd className="text-right" suppressHydrationWarning>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel>
        <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Weather</h2>
        {weather.length ? (
          <dl className="mt-4 space-y-2 text-sm">
            {weather.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-mute">{k}</dt>
                <dd className="text-right">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-3 font-mono text-xs text-mute">
            {game.status === "final"
              ? "No weather saved for this game."
              : "Faceoff weather is saved after the game."}
          </p>
        )}
        <p className="mt-3 font-mono text-[10px] text-faint">
          At faceoff in the week&apos;s host city (Open-Meteo).
        </p>
      </Panel>
    </div>
  );
}

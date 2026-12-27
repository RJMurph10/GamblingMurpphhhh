import { TeamIcon } from "@/components/shared/TeamText";
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { ConferenceTourneyBanner } from "@/components/shared/ConferenceTourneyBanner";
import { ClaxRankedLogo, ClaxSpread, claxResultClasses } from "@/components/clax/ClaxTables";
import { claxRecord, claxSeasonOf, claxStatusText, hasScore } from "@/lib/clax/clax";
import { useClaxGame, useClaxSeason } from "@/lib/clax/use-clax";
import { weatherText, type ClaxGame, type ClaxWeather } from "@/lib/clax/clax";
import { BookLogo } from "@/components/shared/BookLogo";
import { MarketsViewTabs } from "@/components/shared/MarketsViewTabs";
import { PostedLinePregamePanel } from "@/components/shared/PostedLinePregamePanel";
import { linesFromOdds } from "@/lib/shared/pregame";
import { PREGAME_NOTES, pregameSide } from "@/lib/shared/pregame-notes";
import { ProbabilityGraph, type ProbabilityKey } from "@/components/shared/ProbabilityGraph";
import { buildClaxProbabilities, CLAX_CLOCK, claxLine } from "@/lib/clax/clax-probabilities";
import { useMatchupColors } from "@/lib/shared/team-color";
import { claxGoals, useClaxGameFile, type ClaxGoal, type ClaxPlay } from "@/lib/clax/clax-pbp";
import { ClaxBestBets, ClaxModelCard } from "@/components/clax/ClaxModel";
import { ClaxBoxScores, ClaxPlayByPlay, ClaxTeamStats } from "@/components/clax/ClaxGameStats";

/** The NFL game page's tabs; Stats and Props wait for data the NCAA doesn't publish. */
type GameTab = "gamecast" | "stats" | "markets" | "props" | "information";
const TABS: [GameTab, string][] = [
  ["gamecast", "Gamecast"],
  ["stats", "Stats"],
  ["markets", "Markets"],
  ["props", "Props"],
  ["information", "Information"],
];

export const Route = createFileRoute("/clax/games/$gameId")({
  head: () => ({ meta: [{ title: "Game — GamblingCLAX" }] }),
  component: ClaxGamePage,
});

/** Faceoff weather in words: "48° · Rain · wind 9 mph, gusts 17 · 0.04 in". */
function weatherLine(w: ClaxWeather | undefined): string | undefined {
  if (!w) return undefined;
  return [
    w.forecast ? "Forecast:" : "",
    `${w.tempF}°`,
    weatherText(w.code),
    `wind ${w.windMph} mph${w.gustMph > w.windMph ? `, gusts ${w.gustMph}` : ""}`,
    w.precipIn > 0 ? `${w.precipIn} in` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "1st"…"4th", then "OT", "OT2"… (lacrosse plays sudden-victory overtime periods). */
const quarterLabel = (i: number) =>
  i < 4 ? ["1st", "2nd", "3rd", "4th"][i] : i === 4 ? "OT" : `OT${i - 3}`;

const american = (n: number | null | undefined) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));

function ClaxGamePage() {
  const { gameId } = Route.useParams();
  const { data: game, isLoading } = useClaxGame(gameId);
  const [tab, setTab] = useState<GameTab>("gamecast");
  const [marketsView, setMarketsView] = useState<"model" | "lines">("model");
  // each club's record through this game, under its logo (as on the NFL page)
  const season = useClaxSeason(game ? claxSeasonOf(new Date(game.date)) : claxSeasonOf());
  // ncaa.com's play-by-play (finished games, 2022 onward)
  const file = useClaxGameFile(game);
  const plays = file?.plays.length ? file.plays : null;
  if (!game)
    return (
      <>
        <PageTitle eyebrow="Men's college lacrosse" title="Game" />
        <Panel>
          <p className="py-6 text-center font-mono text-xs text-mute">
            {isLoading ? "Loading the game…" : "No game with that id in the saved seasons."}{" "}
            <Link to="/clax/games" className="text-acc">
              All games →
            </Link>
          </p>
        </Panel>
      </>
    );
  const shown = game.status !== "scheduled" && hasScore(game);
  const awayWon = shown && game.status === "final" && game.away.score! > game.home.score!;
  const homeWon = shown && game.status === "final" && game.home.score! > game.away.score!;
  const cls = claxResultClasses(game);
  const periods = Math.max(game.away.periods.length, game.home.periods.length);
  const through = season.data.games.filter((g) => g.date <= game.date);
  const recordOf = (id: string) => {
    const r = claxRecord(through, id);
    return r.w + r.l ? `${r.w}-${r.l}` : "";
  };
  const side = (s: typeof game.home) => (
    <Link
      to="/clax/teams/$teamId"
      params={{ teamId: s.team.id }}
      className="group flex shrink-0 flex-col items-center gap-1 text-center"
    >
      {/* the logo, its record under it (no name), like the NFL page */}
      <ClaxRankedLogo
        side={s}
        className="size-12 transition-transform group-hover:scale-105 sm:size-16"
      />
      <span className="font-mono text-xs tabular-nums text-mute sm:text-sm">
        {recordOf(s.team.id)}
      </span>
    </Link>
  );
  return (
    <>
      <Panel className="mb-6">
        <ConferenceTourneyBanner note={game.note} />
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            {side(game.away)}
            <span
              className={`font-mono text-3xl font-bold tabular-nums sm:text-5xl ${awayWon ? "text-acc" : ""}`}
            >
              {shown ? game.away.score : ""}
            </span>
          </div>
          <div className="flex shrink-0 flex-col items-center justify-center px-1 text-center">
            <span
              className={`font-disp text-base font-bold tracking-wider sm:text-xl ${game.status === "live" ? "text-win" : "text-acc"}`}
            >
              {game.status === "scheduled" ? "VS" : claxStatusText(game).toUpperCase()}
            </span>
            <span
              suppressHydrationWarning
              className="font-mono text-[10px] text-mute sm:text-[11px]"
            >
              {new Date(game.date).toLocaleDateString([], {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
              {game.status === "scheduled" ? ` · ${claxStatusText(game)}` : ""}
            </span>
            {/* where it's played, as on college football's game page (the venue on hover) */}
            {game.location || game.venue ? (
              <span
                className="mt-0.5 max-w-[11rem] truncate text-center font-mono text-[10px] text-faint"
                title={[game.venue, game.location].filter(Boolean).join(", ")}
              >
                {game.location || game.venue}
              </span>
            ) : null}
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <span
              className={`font-mono text-3xl font-bold tabular-nums sm:text-5xl ${homeWon ? "text-acc" : ""}`}
            >
              {shown ? game.home.score : ""}
            </span>
            {side(game.home)}
          </div>
        </div>
        {/* as on the NFL page: the labels plain, only the numbers colored by the result */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line/10 pt-3 font-mono text-[11px] text-mute">
          <span>Spread:</span>
          <span className={`inline-flex items-center ${cls.spread}`}>
            <ClaxSpread game={game} />
          </span>
          <span className="text-mute">·</span>
          <span>O/U:</span>
          <span className={`font-semibold tabular-nums ${cls.total}`}>
            {game.odds?.total ?? "—"}
          </span>
        </div>
      </Panel>

      <ClaxBestBets game={game} />
      <nav className="mb-6 grid grid-cols-5 border-b border-line/15" aria-label="Game details tabs">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={`min-w-0 border-b-2 px-0.5 py-3 font-disp text-[11px] font-semibold uppercase tracking-normal sm:px-3 sm:text-sm sm:tracking-wider transition-colors ${tab === key ? "border-acc text-foreground" : "border-transparent text-mute hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "stats" && file?.box ? (
        // the NCAA box score: team stats, then each team's players and goalies
        <div className="space-y-6">
          <ClaxTeamStats game={game} file={file} />
          <ClaxBoxScores game={game} file={file} />
        </div>
      ) : tab === "stats" || tab === "props" ? (
        <Panel>
          <p className="py-8 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
            {tab === "props"
              ? "Player props for college lacrosse are coming"
              : game.status === "final"
                ? "The NCAA has no box score for this game"
                : "Stats show once the game is final"}
          </p>
        </Panel>
      ) : null}

      {tab === "markets" ? (
        <div className="space-y-6">
          <MarketsViewTabs
            view={marketsView}
            onChange={setMarketsView}
            first={game.status === "scheduled" ? "Model" : "Probabilities"}
          />
          {marketsView === "model" ? <ClaxModelCard game={game} /> : null}
          {marketsView === "model" && game.status !== "scheduled" ? (
            // live and finished games: moneyline, cover and over/under chances through the game
            <ClaxProbabilities game={game} plays={plays} />
          ) : marketsView === "model" ? (
            // the pregame model on DraftKings' line: no-vig win chance, margin and total outcomes
            <PostedLinePregamePanel
              league="clax"
              lines={linesFromOdds(game.odds)}
              away={pregameSide(game.away.team)}
              home={pregameSide(game.home.team)}
              notes={PREGAME_NOTES.clax}
              source={game.odds?.provider}
            />
          ) : (
            <ClaxGameLines game={game} />
          )}
        </div>
      ) : null}

      <div className={tab === "gamecast" || tab === "information" ? "" : "hidden"}>
        {/* the NFL's box score: each quarter (OT when played), the final with the winner lit */}
        <Panel className={tab === "gamecast" ? "" : "hidden"}>
          <div className="flex items-center justify-between">
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Box score</h2>
            <span className="label-mono">scoring</span>
          </div>
          {periods || game.status === "final" ? (
            <table className="mt-3 w-full text-center font-mono text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-faint">
                  <th className="text-left font-normal">Team</th>
                  {Array.from(
                    { length: Math.max(periods, game.status === "live" ? 1 : 4) },
                    (_, i) => (
                      <th key={i} className="font-normal">
                        {quarterLabel(i)}
                      </th>
                    ),
                  )}
                  {game.status === "final" ? (
                    <th className="text-right font-normal">Final</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {[game.away, game.home].map((s) => (
                  <tr key={s.team.id}>
                    <td className="max-w-[7rem] truncate py-2 text-left font-medium sm:max-w-none">
                      {s.team.short || s.team.name}
                    </td>
                    {Array.from(
                      { length: Math.max(periods, game.status === "live" ? 1 : 4) },
                      (_, i) => (
                        <td key={i} className="py-2 tabular-nums text-mute">
                          {s.periods[i] ?? (periods ? 0 : "—")}
                        </td>
                      ),
                    )}
                    {game.status === "final" ? (
                      <td
                        className={`py-2 text-right font-semibold tabular-nums ${
                          (s === game.home ? homeWon : awayWon) ? "text-acc" : ""
                        }`}
                      >
                        {s.score ?? "—"}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-6 text-center font-mono text-xs text-mute">
              Scoring shows once the game starts.
            </p>
          )}
        </Panel>
        {tab === "gamecast" && plays?.length ? (
          <ScoringSummary game={game} goals={claxGoals(plays)} />
        ) : null}
        {tab === "gamecast" && file && plays?.length ? (
          <div className="mt-6">
            <ClaxPlayByPlay game={game} file={file} />
          </div>
        ) : null}
        <Panel padded={false} className={tab === "information" ? "" : "hidden"}>
          {/* as on the NFL page: the matchup under the title, then the details */}
          <div className="border-b border-line/10 px-4 pb-3 pt-4">
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
              Game information
            </h2>
            <div className="mt-2 flex items-center gap-2 text-mute">
              <ClaxRankedLogo side={game.away} className="size-8" />
              <span>@</span>
              <ClaxRankedLogo side={game.home} className="size-8" />
            </div>
          </div>
          <dl className="divide-y divide-line/5 px-4 text-sm">
            {(
              [
                [
                  "Date",
                  new Date(game.date).toLocaleString([], {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                    ...(game.noTime ? {} : { hour: "numeric", minute: "2-digit" }),
                  }),
                ],
                ["Venue", game.venue],
                [
                  "Location",
                  [game.location, game.neutral ? "neutral site" : ""].filter(Boolean).join(" · "),
                ],
                ["TV", game.broadcast],
                ["Weather", game.indoor ? "Indoors" : weatherLine(game.weather)],
                [
                  "Game",
                  [
                    game.part === "post"
                      ? "Postseason"
                      : game.conference
                        ? "Conference game"
                        : "Non-conference",
                    game.note,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                ],
                ["Line from", game.odds?.provider],
              ] as [string, string | undefined][]
            )
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-3">
                  <dt className="label-mono shrink-0 pt-0.5">{k}</dt>
                  <dd suppressHydrationWarning className="text-right font-semibold text-foreground">
                    {v}
                  </dd>
                </div>
              ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}

/** "All lines": the saved book's game line with its prices, each club on its own row (as the NFL's). */
function ClaxGameLines({ game }: { game: ClaxGame }) {
  const o = game.odds;
  const [hp, ap, op, up] = game.linePrices ?? [];
  const book = o?.provider ?? "";
  const fmtLine = (n: number) => (n > 0 ? `+${n}` : n === 0 ? "PK" : `${n}`);
  const cell = (top: string | null, price: number | null | undefined) => (
    <div className="flex min-h-[3.5rem] flex-col items-center justify-center rounded-xl border border-line/10 px-1 py-2">
      {top ? <span className="font-mono text-xs text-mute">{top}</span> : null}
      <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-acc">
        {price != null || top ? <BookLogo book={book} size={14} textFallback={false} /> : null}
        {price != null ? american(price) : top ? "" : "—"}
      </span>
    </div>
  );
  const rows = [
    {
      side: game.away,
      // the saved spread is the home club's: the road club gets the other side of it
      spread: o?.spread != null ? fmtLine(-o.spread) : null,
      sp: ap,
      total: o?.total != null ? `O ${o.total}` : null,
      tp: op,
      ml: o?.mlAway,
    },
    {
      side: game.home,
      spread: o?.spread != null ? fmtLine(o.spread) : null,
      sp: hp,
      total: o?.total != null ? `U ${o.total}` : null,
      tp: up,
      ml: o?.mlHome,
    },
  ];
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Game lines"
        aside={<span className="label-mono">{book || "no line saved"}</span>}
      />
      {o ? (
        <div className="px-4 pb-4">
          <div className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-2 py-2 text-center font-mono text-[10px] uppercase tracking-wider text-faint">
            <span />
            <span>Spread</span>
            <span>Total</span>
            <span>Moneyline</span>
          </div>
          <div className="space-y-2">
            {rows.map((r) => (
              <div
                key={r.side.team.id}
                className="grid grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] items-center gap-2"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ClaxRankedLogo side={r.side} className="size-7 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-disp text-[11px] font-semibold uppercase leading-tight sm:text-sm">
                      {r.side.team.short || r.side.team.name}
                    </span>
                  </span>
                </span>
                {cell(r.spread, r.sp)}
                {cell(r.total, r.tp)}
                {cell(null, r.ml)}
              </div>
            ))}
          </div>
          <p className="mt-3 font-mono text-[10px] text-faint">
            Closing line from Dan Arestia&apos;s season sheets ({book}).
          </p>
        </div>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">
          No line was saved for this game.
        </p>
      )}
    </Panel>
  );
}

/**
 * Probabilities for live and finished games, like the NFL's: Moneyline / Cover / Total chances through
 * the game from our lacrosse model on DraftKings' pregame line, drawn at each quarter break.
 */
function ClaxProbabilities({ game, plays }: { game: ClaxGame; plays: ClaxPlay[] | null }) {
  const [market, setMarket] = useState<"moneyline" | "cover" | "total">("moneyline");
  const points = useMemo(() => buildClaxProbabilities(game, plays), [game, plays]);
  const line = claxLine(game);
  const hex = (c: string) => (c.startsWith("#") ? c : `#${c}`);
  const colors = useMatchupColors(
    { logoUrl: game.away.team.logo, color: hex(game.away.team.color) },
    { logoUrl: game.home.team.logo, color: hex(game.home.team.color) },
  );
  const away = { abbr: game.away.team.abbr, color: colors.away, logo: game.away.team.logo };
  const home = { abbr: game.home.team.abbr, color: colors.home, logo: game.home.team.logo };
  const key: ProbabilityKey =
    market === "total"
      ? "overProbability"
      : market === "cover"
        ? "homeCoverProbability"
        : "homeWinProbability";
  const note =
    (market === "total"
      ? "Over chance is our estimate from the score, the clock and the pregame total."
      : market === "cover"
        ? "Cover chance is our estimate from the score, the clock and the pregame spread."
        : "Win chance is our estimate from the score, the clock and the pregame moneyline.") +
    (game.status === "live"
      ? " It updates at each quarter break and at the current score."
      : plays?.length
        ? " Drawn play by play from the NCAA's play-by-play."
        : " The NCAA has no play-by-play for this game, so it's drawn at each quarter break.");
  const spread = line?.spread;
  const fav =
    spread == null
      ? null
      : spread <= 0
        ? { team: home, text: spread === 0 ? "PK" : String(spread) }
        : { team: away, text: `-${spread}` };
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Probabilities</h2>
        <div className="text-right text-xs text-mute">
          <div>
            Spread:{" "}
            <span className="font-mono font-semibold text-foreground">
              {fav ? (
                <>
                  <TeamIcon team={fav.team} /> {fav.text}
                </>
              ) : (
                "—"
              )}
            </span>
          </div>
          <div className="mt-1">
            Total:{" "}
            <span className="font-mono font-semibold text-foreground">{line?.total ?? "—"}</span>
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
        logo={(t) => <img src={t.logo} alt={t.abbr} className="size-8 object-contain" />}
        totalLine={line?.total ?? undefined}
        clock={CLAX_CLOCK}
        note={points.length ? note : undefined}
        unavailableText={
          line
            ? market === "total"
              ? "Over/under probability needs the game's pregame total, which isn't saved for this game."
              : market === "cover"
                ? "Cover probability needs the game's pregame spread, which isn't saved for this game."
                : "Win probability needs the game's pregame line, which isn't saved for this game."
            : "No pregame line is saved for this game, so there's nothing to graph."
        }
      />
    </Panel>
  );
}

/** Every goal by quarter, like the NFL's scoring plays: time, team, scorer and assist, the score after it. */
function ScoringSummary({ game, goals }: { game: ClaxGame; goals: ClaxGoal[] }) {
  const byPeriod = new Map<number, ClaxGoal[]>();
  for (const g of goals) byPeriod.set(g.period, [...(byPeriod.get(g.period) ?? []), g]);
  return (
    <Panel className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">Scoring plays</h2>
        <span className="label-mono">{goals.length} goals</span>
      </div>
      {[...byPeriod].map(([period, list]) => (
        <div key={period} className="mt-4">
          <div className="label-mono border-b border-line/10 pb-1">
            {period <= 4 ? `${quarterLabel(period - 1)} quarter` : quarterLabel(period - 1)}
          </div>
          <ul className="divide-y divide-line/5">
            {list.map((g, i) => {
              const side = g.home ? game.home : game.away;
              return (
                <li key={i} className="flex items-center gap-3 py-2 text-sm">
                  <ClaxRankedLogo side={side} className="size-7 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{g.scorer}</div>
                    <div className="truncate text-xs text-mute">
                      {[g.clock, g.assist ? `Assist: ${g.assist}` : "Unassisted", ...g.tags]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono text-sm tabular-nums">
                    <span className={g.home ? "text-mute" : "font-semibold"}>{g.awayScore}</span>
                    <span className="text-faint">-</span>
                    <span className={g.home ? "font-semibold" : "text-mute"}>{g.homeScore}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Panel>
  );
}

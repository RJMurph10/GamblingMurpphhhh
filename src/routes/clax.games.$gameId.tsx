import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { ConferenceTourneyBanner } from "@/components/shared/ConferenceTourneyBanner";
import { ClaxRankedLogo, ClaxSpread, claxResultClasses } from "@/components/clax/ClaxTables";
import { claxRecord, claxSeasonOf, claxStatusText, hasScore } from "@/lib/clax/clax";
import { useClaxGame, useClaxSeason } from "@/lib/clax/use-clax";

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

/** "1st"…"4th", then "OT", "OT2"… (lacrosse plays sudden-victory overtime periods). */
const quarterLabel = (i: number) =>
  i < 4 ? ["1st", "2nd", "3rd", "4th"][i] : i === 4 ? "OT" : `OT${i - 3}`;

const american = (n: number | null | undefined) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));

function ClaxGamePage() {
  const { gameId } = Route.useParams();
  const { data: game, isLoading } = useClaxGame(gameId);
  const [tab, setTab] = useState<GameTab>("gamecast");
  // each club's record through this game, under its logo (as on the NFL page)
  const season = useClaxSeason(game ? claxSeasonOf(new Date(game.date)) : claxSeasonOf());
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

      <nav className="mb-6 grid grid-cols-5 border-b border-line/15" aria-label="Game details tabs">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={`min-w-0 border-b-2 px-0.5 py-3 font-disp text-[11px] sm:px-3 sm:text-sm font-semibold uppercase tracking-wider transition-colors ${tab === key ? "border-acc text-foreground" : "border-transparent text-mute hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "stats" || tab === "props" ? (
        <Panel>
          <p className="py-8 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
            {tab === "stats"
              ? "Box scores for college lacrosse are coming"
              : "Player props for college lacrosse are coming"}
          </p>
        </Panel>
      ) : null}

      {tab === "markets" ? (
        <Panel padded={false}>
          <PanelHeader
            title="Lines"
            aside={<span className="label-mono">{game.odds?.provider ?? "no line saved"}</span>}
          />
          <dl className="divide-y divide-line/5 text-sm">
            {(
              [
                [
                  "Spread",
                  <span key="s" className={`inline-flex items-center gap-1 ${cls.spread}`}>
                    <ClaxSpread game={game} />
                  </span>,
                ],
                [
                  "Total",
                  <span key="t" className={cls.total}>
                    {game.odds?.total ?? "—"}
                  </span>,
                ],
                [
                  "Moneyline",
                  `${game.away.team.abbr} ${american(game.odds?.mlAway)} / ${game.home.team.abbr} ${american(game.odds?.mlHome)}`,
                ],
              ] as [string, React.ReactNode][]
            ).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 px-4 py-2.5">
                <dt className="label-mono">{k}</dt>
                <dd className="text-right font-mono text-mute">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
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
        <Panel padded={false} className={tab === "information" ? "" : "hidden"}>
          <PanelHeader title="Game information" />
          <dl className="divide-y divide-line/5 text-sm">
            {(
              [
                [
                  "Faceoff",
                  new Date(game.date).toLocaleString([], {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    ...(game.noTime ? {} : { hour: "numeric", minute: "2-digit" }),
                  }),
                ],
                ["Venue", game.venue],
                [
                  "Location",
                  [game.location, game.neutral ? "neutral site" : ""].filter(Boolean).join(" · "),
                ],
                ["TV", game.broadcast],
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
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                  <dt className="label-mono">{k}</dt>
                  <dd suppressHydrationWarning className="text-right text-mute">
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

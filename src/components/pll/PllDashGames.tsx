import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { UpcomingByDay } from "@/components/shared/UpcomingByDay";
import { PllLogo } from "@/components/pll/PllBits";
import { lineResult, linesFor, spreadText, type PllLinesFile } from "@/lib/pll/lines";
import { teamOf, type PllGame, type PllSeason } from "@/lib/pll/pll";

/**
 * Dashboard game tables laid out like the NFL dashboard's: Date (city under it for finished games),
 * Time, a centered matchup (score, logo @ logo, score), the spread as the favorite's logo and
 * number (green covered, red didn't, yellow push) and the total (green over, red under).
 */
const WIN = "text-win font-semibold";
const LOSS = "text-loss font-semibold";
const PUSH = "text-acc font-semibold";

/** A game's matchup link, spread (favorite's logo and number) and total, from its saved lines. */
function gameParts(game: PllGame, season?: PllSeason, lines?: PllLinesFile | null) {
  const away = teamOf(season, game.away.teamId);
  const home = teamOf(season, game.home.teamId);
  const started = game.status !== "scheduled";
  const line = linesFor(game, season, lines)?.latest;
  // the favorite lays the points: its logo and the number
  const fav = line?.spread == null ? undefined : line.spread <= 0 ? home : away;
  const favPts = line?.spread == null ? null : spreadText(-Math.abs(line.spread));
  const matchup = (
    <Link
      to="/pll/games/$gameId"
      params={{ gameId: game.id }}
      className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
    >
      <span className="flex justify-end">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-6 text-right">{started ? (game.away.score ?? "") : ""}</span>
          <PllLogo team={away} className="size-6" />
        </span>
      </span>
      <span className="text-center font-sans font-normal text-mute">@</span>
      <span className="flex justify-start">
        <span className="relative inline-flex items-center gap-1.5">
          <PllLogo team={home} className="size-6" />
          <span className="w-6 text-left">{started ? (game.home.score ?? "") : ""}</span>
        </span>
      </span>
    </Link>
  );
  const spread = (
    <>
      {favPts ? (
        <span className="inline-flex items-center justify-end gap-1">
          <PllLogo team={fav} className="size-4" />
          {favPts}
        </span>
      ) : (
        "—"
      )}
    </>
  );
  return { line, matchup, spread, total: line?.total ?? "—" };
}

function PllDashRow({
  game,
  season,
  lines,
  stacked = false,
}: {
  game: PllGame;
  season?: PllSeason;
  lines?: PllLinesFile | null;
  /** Team pages: the time (live clock) under the date and where it's played under the matchup. */
  stacked?: boolean;
}) {
  const d = new Date(game.date);
  const parts = gameParts(game, season, lines);
  const line = parts.line;
  const res = line ? lineResult(game, line) : null;
  const spreadClass =
    !res?.cover || line?.spread == null
      ? "text-mute"
      : res.cover === "push"
        ? PUSH
        : (res.cover === "home") === line.spread <= 0
          ? WIN
          : LOSS;
  const totalClass = !res?.ou
    ? "text-mute"
    : res.ou === "over"
      ? WIN
      : res.ou === "under"
        ? LOSS
        : PUSH;
  const where = [game.weekLabel?.replace("Week ", "Wk ") ?? "", game.city || game.venue]
    .filter(Boolean)
    .join(" · ");
  if (stacked) {
    const place = game.city || game.venue;
    return (
      <tr className="hover:bg-line/5">
        <td
          className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
          suppressHydrationWarning
        >
          {d.getMonth() + 1}/{d.getDate()}
          {game.status === "live" ? (
            <span className="block text-[10px] text-acc">{game.detail || "Live"}</span>
          ) : (
            <span className="block text-[10px] text-faint">
              {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
        </td>
        <td className="px-2 py-2.5 text-center">
          {parts.matchup}
          {place ? (
            <span
              className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
              title={game.venue && game.city ? `${game.venue}, ${game.city}` : place}
            >
              {place}
            </span>
          ) : null}
        </td>
        <td
          className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
        >
          {parts.spread}
        </td>
        <td
          className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
        >
          {line?.total ?? "—"}
        </td>
      </tr>
    );
  }
  return (
    <tr className="hover:bg-line/5">
      <td
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
        title={d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        suppressHydrationWarning
      >
        {d.getMonth() + 1}/{d.getDate()}
        {/* phones (no Time column): the live clock under the date */}
        {game.status === "live" ? (
          <span className="block text-[10px] text-acc sm:hidden">{game.detail || "Live"}</span>
        ) : null}
        {game.status === "final" && where ? (
          <span className="block truncate text-[10px] text-faint" title={where}>
            {where}
          </span>
        ) : null}
      </td>
      <td
        suppressHydrationWarning
        className="hidden whitespace-nowrap px-2 py-2.5 font-mono text-mute sm:table-cell"
      >
        {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        {game.status === "live" ? (
          <span className="block text-[10px] text-acc">{game.detail || "Live"}</span>
        ) : null}
      </td>
      <td className="px-2 py-2.5 text-center">{parts.matchup}</td>
      <td
        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
      >
        {parts.spread}
      </td>
      <td
        className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
      >
        {line?.total ?? "—"}
      </td>
    </tr>
  );
}

/** A dashboard games panel (Live / Upcoming / Recent games) in the NFL dashboard's layout. */
export function PllDashGames({
  title,
  games,
  season,
  lines,
  emptyText,
  aside,
  stacked = false,
}: {
  /** Team pages: no Time column; the time goes under the date and the place under the matchup. */
  stacked?: boolean;
  title: string;
  games: PllGame[];
  season?: PllSeason;
  lines?: PllLinesFile | null;
  emptyText: string;
  aside?: React.ReactNode;
}) {
  return (
    <Panel padded={false}>
      <PanelHeader title={title} aside={aside} />
      <div className="overflow-x-auto">
        {/* fits a phone: the Time column shows from sm up (the time is on the date's hover) */}
        <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className={`w-[23%] px-4 py-2 font-normal ${stacked ? "" : "sm:w-[22%]"}`}>
                Date
              </th>
              <th
                className={
                  stacked ? "hidden" : "hidden px-2 py-2 font-normal sm:table-cell sm:w-[20%]"
                }
              >
                Time
              </th>
              <th
                className={`w-[37%] px-2 py-2 text-center font-normal ${stacked ? "" : "sm:w-[34%]"}`}
              >
                Matchup
              </th>
              <th
                className={`w-[20%] px-2 py-2 text-right font-normal ${stacked ? "" : "sm:w-[12%]"}`}
              >
                Spread
              </th>
              <th
                className={`w-[20%] px-4 py-2 text-right font-normal ${stacked ? "" : "sm:w-[12%]"}`}
              >
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.length ? (
              games.map((g) => (
                <PllDashRow key={g.id} game={g} season={season} lines={lines} stacked={stacked} />
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center font-mono text-xs text-mute">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** The dashboard's upcoming games: one tab per day, time · matchup · spread · total. */
export function PllUpcomingGames({
  games,
  season,
  lines,
}: {
  games: PllGame[];
  season?: PllSeason;
  lines?: PllLinesFile | null;
}) {
  return (
    <UpcomingByDay
      games={games}
      startOf={(g) => g.date}
      idOf={(g) => g.id}
      cells={(g) => gameParts(g, season, lines)}
    />
  );
}

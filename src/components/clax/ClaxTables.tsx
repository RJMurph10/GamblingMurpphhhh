/**
 * Men's college lacrosse game tables in the other sports' layouts: upcoming games by day (time, matchup,
 * spread, total) and finished games (date with the start time under it, the matchup with where it was
 * played under it, the favorite's spread and the total, colored by result).
 */
import { useMemo, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { UpcomingByDay } from "@/components/shared/UpcomingByDay";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { claxStatusText, hasScore, type ClaxGame } from "@/lib/clax/clax";

type Side = ClaxGame["home"];

/** A logo with its poll rank in the accent color at its top-left. */
export function ClaxRankedLogo({ side, className = "size-5" }: { side: Side; className?: string }) {
  if (!side.rank) return <CbbLogo team={side.team} className={className} />;
  return (
    <span className="relative inline-flex" title={`#${side.rank} ${side.team.short}`}>
      <CbbLogo team={side.team} className={className} />
      <span className="absolute -left-1.5 -top-1.5 font-mono text-[9px] font-bold leading-none text-acc">
        {side.rank}
      </span>
    </span>
  );
}

/** score · logo @ logo · score, linking to the game. */
export function ClaxMatchup({ game }: { game: ClaxGame }) {
  const shown = game.status !== "scheduled" && hasScore(game);
  return (
    <Link
      to="/clax/games/$gameId"
      params={{ gameId: game.id }}
      className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
      title={`${game.away.team.name} at ${game.home.team.name}`}
    >
      <span className="flex justify-end">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-6 text-right">{shown ? game.away.score : ""}</span>
          <ClaxRankedLogo side={game.away} />
        </span>
      </span>
      <span className="text-center font-sans font-normal text-mute">
        {game.neutral ? "vs" : "@"}
      </span>
      <span className="flex justify-start">
        <span className="inline-flex items-center gap-1.5">
          <ClaxRankedLogo side={game.home} />
          <span className="w-6 text-left">{shown ? game.home.score : ""}</span>
        </span>
      </span>
    </Link>
  );
}

/** The favorite's logo and its goals: [DUKE] -2.5. */
export function ClaxSpread({ game }: { game: ClaxGame }): ReactNode {
  const s = game.odds?.spread;
  if (s === null || s === undefined) return <span>—</span>;
  if (s === 0) return <span>PK</span>;
  const fav = s < 0 ? game.home : game.away;
  return (
    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
      <CbbLogo team={fav.team} className="size-3.5" />
      <span>-{Math.abs(s)}</span>
    </span>
  );
}

const WIN = "text-win font-semibold";
const LOSS = "text-loss font-semibold";
const PUSH = "text-yellow-400 font-semibold";

/** Finished and live lines colored by result (the favorite covering, the over). */
export function claxResultClasses(game: ClaxGame): { spread: string; total: string } {
  const live = game.status === "live";
  if ((game.status !== "final" && !live) || !hasScore(game))
    return { spread: "text-mute", total: "text-mute" };
  const margin = (game.home.score as number) - (game.away.score as number);
  const s = game.odds?.spread;
  let spread = "text-mute";
  if (s != null && s !== 0) {
    const v = (s < 0 ? margin : -margin) - Math.abs(s);
    spread = v > 0 ? WIN : v < 0 ? LOSS : live ? LOSS : PUSH;
  }
  let total = "text-mute";
  const t = game.odds?.total;
  if (t != null && t > 0) {
    const goals = (game.home.score as number) + (game.away.score as number);
    total = goals > t ? WIN : goals < t ? LOSS : live ? LOSS : PUSH;
  }
  return { spread, total };
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString([], { month: "numeric", day: "numeric" });

function ResultRow({ game }: { game: ClaxGame }) {
  const cls = claxResultClasses(game);
  const where = game.location || game.venue || "";
  return (
    <tr className="hover:bg-line/5">
      <td
        suppressHydrationWarning
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
      >
        {shortDate(game.date)}
        {game.status === "live" ? (
          <span className="block text-[10px] text-acc">{claxStatusText(game)}</span>
        ) : game.noTime ? null : (
          <span className="block text-[10px] text-faint">
            {new Date(game.date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
        )}
      </td>
      <td className="px-2 py-2.5 text-center">
        <ClaxMatchup game={game} />
        {where ? (
          <span
            className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
            title={where}
          >
            {where}
          </span>
        ) : null}
      </td>
      <td
        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${cls.spread}`}
      >
        <div className="flex items-center justify-end">
          <ClaxSpread game={game} />
        </div>
      </td>
      <td
        className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${cls.total}`}
      >
        {game.odds?.total ?? "—"}
      </td>
    </tr>
  );
}

/** Finished (or live) games, newest first. */
export function ClaxResults({
  title,
  games,
  emptyText,
  aside,
}: {
  title: string;
  games: ClaxGame[];
  emptyText: string;
  aside?: ReactNode;
}) {
  return (
    <Panel padded={false}>
      <PanelHeader title={title} aside={aside} />
      <div className="overflow-x-auto">
        {/* fits a phone: fixed columns, 320px at the narrowest */}
        <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="w-[21%] px-4 py-2 font-normal">Date</th>
              <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
              <th className="w-[22%] px-2 py-2 text-right font-normal">Spread</th>
              <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.length ? (
              games.map((g) => <ResultRow key={g.id} game={g} />)
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center font-mono text-xs text-mute">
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

/** Upcoming games, one tab per day (Eastern), the next 7 days; ranked teams first within a day. */
export function ClaxUpcoming({ games, emptyText }: { games: ClaxGame[]; emptyText?: ReactNode }) {
  const upcoming = useMemo(() => games.filter((g) => g.status === "scheduled"), [games]);
  const weight = (g: ClaxGame) => (g.home.rank || g.away.rank ? 0 : g.odds?.spread != null ? 1 : 2);
  return (
    <UpcomingByDay
      games={upcoming}
      startOf={(g) => g.date}
      idOf={(g) => g.id}
      order={(a, b) => weight(a) - weight(b) || a.date.localeCompare(b.date)}
      emptyText={emptyText}
      cells={(g) => ({
        matchup: <ClaxMatchup game={g} />,
        spread: <ClaxSpread game={g} />,
        total: g.odds?.total ?? "—",
      })}
    />
  );
}

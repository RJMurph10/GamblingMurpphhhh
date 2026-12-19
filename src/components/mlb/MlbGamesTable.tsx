/** The MLB games table used on the dashboard and the team pages. */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { UpcomingByDay } from "@/components/shared/UpcomingByDay";
import { MlbLogo } from "@/components/mlb/MlbBits";
import { americanText, hasScore, inningText, type MlbGame } from "@/lib/mlb/mlb";

export function MlbGamesTable({
  title,
  aside,
  games,
  live = false,
  link = false,
  emptyText,
  starred,
}: {
  title: string;
  aside?: ReactNode;
  games: MlbGame[];
  live?: boolean;
  link?: boolean;
  emptyText?: string;
  /** Games that are ★ best bets (over the total). */
  starred?: Set<string>;
}) {
  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={
          link ? (
            <Link to="/mlb/games" className="font-mono text-[11px] text-acc">
              View all →
            </Link>
          ) : typeof aside === "string" ? (
            <span className="label-mono">{aside}</span>
          ) : (
            aside
          )
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">{live ? "Inning" : "Date"}</th>
              <th className="px-2 py-2 font-normal">{live ? "" : "Time"}</th>
              <th className="px-2 py-2 font-normal">Matchup</th>
              <th className="px-2 py-2 font-normal">Starters</th>
              <th className="px-2 py-2 font-normal">Moneyline</th>
              <th className="px-4 py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.length ? (
              games.map((g) => <Row key={g.id} game={g} live={live} star={starred?.has(g.id)} />)
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center font-mono text-xs text-mute">
                  {emptyText ?? "No games."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Row({ game, live, star }: { game: MlbGame; live: boolean; star?: boolean }) {
  const started = game.status === "live" || game.status === "final";
  const d = new Date(game.date);
  const fav =
    game.odds?.mlHome != null && game.odds?.mlAway != null
      ? game.odds.mlHome < game.odds.mlAway
        ? "home"
        : "away"
      : null;
  const winner =
    game.status === "final" && hasScore(game)
      ? (game.home.score as number) > (game.away.score as number)
        ? "home"
        : "away"
      : null;
  const t = game.odds?.total;
  const tot =
    started && hasScore(game) ? (game.away.score as number) + (game.home.score as number) : null;
  return (
    <tr className="hover:bg-line/5">
      <td
        className={`px-4 py-2.5 font-mono text-xs ${live ? "text-win" : "text-mute"}`}
        suppressHydrationWarning
      >
        {live ? inningText(game) : d.toLocaleDateString([], { month: "numeric", day: "numeric" })}
      </td>
      <td className="px-2 py-2.5 font-mono text-xs text-mute" suppressHydrationWarning>
        {live ? "" : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
      </td>
      <td className="px-2 py-2.5">
        <Link
          to="/mlb/games/$gameId"
          params={{ gameId: game.id }}
          className="flex items-center gap-2 hover:text-acc"
        >
          {started ? (
            <span
              className={`w-5 text-right font-mono tabular-nums ${winner === "away" ? "text-acc" : ""}`}
            >
              {game.away.score}
            </span>
          ) : null}
          <MlbLogo team={game.away.team} className="size-6" />
          <span className="text-faint">@</span>
          <MlbLogo team={game.home.team} className="size-6" />
          {started ? (
            <span className={`w-5 font-mono tabular-nums ${winner === "home" ? "text-acc" : ""}`}>
              {game.home.score}
            </span>
          ) : null}
        </Link>
      </td>
      <td className="max-w-[220px] truncate px-2 py-2.5 font-mono text-[11px] text-mute">
        {game.away.probable?.name ?? "TBD"} / {game.home.probable?.name ?? "TBD"}
      </td>
      <td className="px-2 py-2.5">
        {fav ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs">
            <MlbLogo team={game[fav].team} className="size-4" />
            {americanText(fav === "home" ? game.odds?.mlHome : game.odds?.mlAway)}
          </span>
        ) : (
          <span className="font-mono text-xs text-mute">—</span>
        )}
      </td>
      <td
        className={`px-4 py-2.5 text-right font-mono text-xs ${
          game.status === "final" && t != null && tot !== null
            ? tot > t
              ? "text-win"
              : tot < t
                ? "text-loss"
                : "text-mute"
            : ""
        }`}
      >
        {star ? (
          <span className="mr-1 text-acc" title="Best bet: over (Wrigley wind blowing out)">
            ★ o
          </span>
        ) : null}
        {t ?? "—"}
      </td>
    </tr>
  );
}

/** The dashboard's upcoming games: one tab per day, time · matchup · run line · total. */
export function MlbUpcomingGames({ games, starred }: { games: MlbGame[]; starred?: Set<string> }) {
  return (
    <UpcomingByDay
      games={games}
      startOf={(g) => g.date}
      idOf={(g) => g.id}
      spreadLabel="Run line"
      cells={(g) => {
        const s = g.odds?.spread;
        const fav = s == null || s === 0 ? null : s < 0 ? g.home : g.away;
        return {
          matchup: (
            <Link
              to="/mlb/games/$gameId"
              params={{ gameId: g.id }}
              className="inline-flex items-center gap-2 hover:text-acc"
            >
              <MlbLogo team={g.away.team} className="size-6" />
              <span className="text-faint">@</span>
              <MlbLogo team={g.home.team} className="size-6" />
            </Link>
          ),
          spread: fav ? (
            <span className="inline-flex items-center gap-1">
              <MlbLogo team={fav.team} className="size-4" />-{Math.abs(s!)}
            </span>
          ) : (
            "—"
          ),
          total: (
            <>
              {starred?.has(g.id) ? (
                <span className="mr-1 text-acc" title="Best bet: over (Wrigley wind blowing out)">
                  ★ o
                </span>
              ) : null}
              {g.odds?.total ?? "—"}
            </>
          ),
        };
      }}
    />
  );
}

const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

/**
 * The dashboard's recent games in the NFL's layout: date (ballpark under it), matchup with the
 * score, the run line (favorite's logo, green when the favorite covered) and the total (green over,
 * red under). Fits a phone without sideways scrolling.
 */
export function MlbRecentGames({ games, emptyText }: { games: MlbGame[]; emptyText?: string }) {
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Recent games"
        aside={
          <Link to="/mlb/games" className="font-mono text-[11px] text-acc">
            View all →
          </Link>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="w-[21%] px-4 py-2 font-normal">Date</th>
              <th className="w-[36%] px-2 py-2 text-center font-normal">Matchup</th>
              <th className="w-[24%] whitespace-nowrap px-2 py-2 text-right font-normal">Run line</th>
              <th className="w-[19%] px-4 py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.length ? (
              games.map((g) => <RecentRow key={g.id} game={g} />)
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center font-mono text-xs text-mute">
                  {emptyText ?? "No finished games yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function RecentRow({ game: g }: { game: MlbGame }) {
  const d = new Date(g.date);
  const final = g.status === "final" && hasScore(g);
  const s = g.odds?.spread;
  const fav = s == null || s === 0 ? null : s < 0 ? g.home : g.away;
  let spreadClass = RESULT.none;
  let totalClass = RESULT.none;
  if (final) {
    const h = g.home.score as number;
    const a = g.away.score as number;
    if (fav && s != null) {
      const favMargin = (fav === g.home ? h - a : a - h) - Math.abs(s);
      spreadClass = favMargin > 0 ? RESULT.win : favMargin < 0 ? RESULT.loss : RESULT.push;
    }
    const t = g.odds?.total;
    if (t != null) totalClass = h + a > t ? RESULT.win : h + a < t ? RESULT.loss : RESULT.push;
  }
  return (
    <tr className="hover:bg-line/5">
      <td
        suppressHydrationWarning
        title={d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
      >
        {d.getMonth() + 1}/{d.getDate()}
        <span className="block text-[10px] text-faint">{d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      </td>
      <td className="px-2 py-2.5 text-center">
        <Link
          to="/mlb/games/$gameId"
          params={{ gameId: g.id }}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex justify-end">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-6 text-right">{g.away.score ?? ""}</span>
              <MlbLogo team={g.away.team} className="size-4" />
            </span>
          </span>
          <span className="text-center font-sans font-normal text-mute">@</span>
          <span className="flex justify-start">
            <span className="inline-flex items-center gap-1.5">
              <MlbLogo team={g.home.team} className="size-4" />
              <span className="w-6 text-left">{g.home.score ?? ""}</span>
            </span>
          </span>
        </Link>
      {g.venue ? (<span className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint" title={g.venue}>{g.venue}</span>) : null}
</td>
      <td
        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
      >
        {fav && s != null ? (
          <span className="inline-flex items-center justify-end gap-1">
            <MlbLogo team={fav.team} className="size-4" />-{Math.abs(s)}
          </span>
        ) : (
          "—"
        )}
      </td>
      <td
        className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
      >
        {g.odds?.total ?? "—"}
      </td>
    </tr>
  );
}

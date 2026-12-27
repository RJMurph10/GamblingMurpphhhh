/** NBA dashboard game tables (live, upcoming by day, recent): same layout as the NFL/CFB ones. */
import { shortClock } from "@/lib/shared/live-clock";
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { UpcomingByDay } from "@/components/shared/UpcomingByDay";
import { NbaLogo, statusText } from "@/components/nba/NbaBits";
import { hasScore, localTip, type NbaGame } from "@/lib/nba/nba";

/**
 * Spread / total colouring, same rules as the NFL tables (marketResultClass): neutral until a game
 * starts, green/red against the line while live or final, and an exact hit is red while live and
 * yellow once final.
 */
function marketClasses(game: NbaGame): { spread: string; total: string } {
  const neutral = "text-mute";
  const win = "text-win font-semibold";
  const loss = "text-loss font-semibold";
  const live = game.status === "live";
  const push = live ? loss : "text-yellow-400 font-semibold";
  if ((game.status !== "final" && !live) || !hasScore(game)) return { spread: neutral, total: neutral };
  const away = game.away.score as number;
  const home = game.home.score as number;

  let spread = neutral;
  const line = game.odds?.spread;
  if (line !== null && line !== undefined && line !== 0) {
    const favoriteMargin = line < 0 ? home - away : away - home;
    const vsLine = favoriteMargin - Math.abs(line);
    spread = vsLine > 0 ? win : vsLine < 0 ? loss : push;
  }

  let total = neutral;
  const posted = game.odds?.total;
  if (posted !== null && posted !== undefined && posted > 0) {
    const points = away + home;
    total = points > posted ? win : points < posted ? loss : push;
  }
  return { spread, total };
}

/** Favorite's logo and line, e.g. [BOS] -5.5. */
export function NbaSpread({ game }: { game: NbaGame }) {
  const s = game.odds?.spread;
  if (s === null || s === undefined) return <span>—</span>;
  if (s === 0) return <span>PK</span>;
  const fav = s < 0 ? game.home.team : game.away.team;
  return (
    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
      <NbaLogo team={fav} className="size-3.5" />
      <span className="market-line">-{Math.abs(s).toFixed(1).replace(/\.0$/, "")}</span>
    </span>
  );
}

export function NbaMatchup({ game, compact, tight }: { game: NbaGame; compact?: boolean; /** live rows on a phone: 3-digit scores and the ball have to fit */ tight?: boolean }) {
  const shown = game.status !== "scheduled";
  return (
    <Link
      to="/nba/games/$gameId"
      params={{ gameId: game.id }}
      className={`grid w-full grid-cols-[1fr_auto_1fr] items-center ${tight ? "gap-1" : "gap-1.5"} font-mono font-semibold tabular-nums hover:text-acc`}
    >
      <span className="flex justify-end">
        <span className={`relative inline-flex items-center ${tight ? "gap-1" : "gap-1.5"}`}>
          {game.status === "live" && game.possessionTeamId === game.away.team.id ? (
            <span aria-label="Possession" title="Possession" className={tight ? "absolute right-full top-1/2 mr-0.5 -translate-y-1/2 text-[10px] leading-none" : "text-sm leading-none"}>🏀</span>
          ) : null}
          <span className={`${compact || tight ? "w-7" : "w-8"} text-right`}>{shown ? (game.away.score ?? "") : ""}</span>
          <NbaLogo team={game.away.team} className={compact ? "size-4" : "size-5"} />
        </span>
      </span>
      <span className="text-center font-sans font-normal text-mute">@</span>
      <span className="flex justify-start">
        <span className={`relative inline-flex items-center ${tight ? "gap-1" : "gap-1.5"}`}>
          <NbaLogo team={game.home.team} className={compact ? "size-4" : "size-5"} />
          <span className={`${compact || tight ? "w-7" : "w-8"} text-left`}>{shown ? (game.home.score ?? "") : ""}</span>
          {game.status === "live" && game.possessionTeamId === game.home.team.id ? (
            <span aria-label="Possession" title="Possession" className={tight ? "absolute left-full top-1/2 ml-0.5 -translate-y-1/2 text-[10px] leading-none" : "text-sm leading-none"}>🏀</span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}

function MarketCells({ game }: { game: NbaGame }) {
  const { spread, total } = marketClasses(game);
  return (
    <>
      <td className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spread}`}>
        <div className="flex items-center justify-end"><NbaSpread game={game} /></div>
      </td>
      <td className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${total}`}>{game.odds?.total ?? "—"}</td>
    </>
  );
}

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "numeric", day: "numeric" });
};

/** A finished game in the NFL's layout: date (arena under it, tip-off time on hover), matchup, spread, total. */
function RecentRow({ game }: { game: NbaGame }) {
  return (
    <tr className="hover:bg-line/5">
      <td
        suppressHydrationWarning
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
        title={localTip(game.date)}
      >
        {shortDate(game.date)}
        <span className="block text-[10px] text-faint">{localTip(game.date)}</span>
      </td>
      <td className="px-2 py-2.5 text-center">
        <NbaMatchup game={game} compact />
      {game.venue ? (<span className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint" title={game.venue}>{game.venue}</span>) : null}
</td>
      <MarketCells game={game} />
    </tr>
  );
}

/** Live games table; renders nothing when no game is in progress. */
export function NbaLivePanel({ games }: { games: NbaGame[] }) {
  if (!games.length) return null;
  return (
    <Panel padded={false}>
      <PanelHeader
        title={<span className="flex items-center gap-2"><span className="size-2 animate-pulse rounded-full bg-emerald-400" />Live games</span>}
        aside={<span className="font-mono text-[10px] uppercase tracking-wider text-mute">{games.length} in progress</span>}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[352px] text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="w-[21%] py-2 pl-4 pr-1 font-normal">Clock</th>
              <th className="w-[44%] px-1 py-2 text-center font-normal">Matchup</th>
              <th className="w-[18%] px-1 py-2 text-right font-normal">Spread</th>
              <th className="w-[17%] py-2 pl-1 pr-4 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.map((g) => (
              <tr key={g.id} className="hover:bg-line/5">
                <td suppressHydrationWarning className="whitespace-nowrap py-2.5 pl-4 pr-1 font-mono text-[12px] text-mute">{shortClock(statusText(g))}</td>
                <td className="px-1 py-2.5 text-center"><NbaMatchup game={g} tight /></td>
                <td className={`whitespace-nowrap px-1 py-2.5 text-right font-mono text-[13px] tabular-nums ${marketClasses(g).spread}`}>
                  <div className="flex items-center justify-end"><NbaSpread game={g} /></div>
                </td>
                <td className={`whitespace-nowrap py-2.5 pl-1 pr-4 text-right font-mono text-[13px] tabular-nums ${marketClasses(g).total}`}>{g.odds?.total ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Upcoming games with one tab per day (Eastern Time), next 7 days. */
export function NbaUpcomingGames({ games }: { games: NbaGame[] }) {
  const upcoming = useMemo(() => games.filter((g) => g.status === "scheduled" && g.date), [games]);
  return (
    <UpcomingByDay
      games={upcoming}
      startOf={(g) => g.date}
      idOf={(g) => g.id}
      cells={(g) => ({
        matchup: <NbaMatchup game={g} />,
        spread: <NbaSpread game={g} />,
        total: g.odds?.total ?? "—",
      })}
    />
  );
}

/** Most recent finished games, with a link to every game. */
export function NbaRecentGames({ games, emptyText }: { games: NbaGame[]; emptyText: string }) {
  return (
    <Panel padded={false}>
      <PanelHeader title="Recent games" aside={<Link to="/nba/games" className="font-mono text-[11px] text-acc">View all →</Link>} />
      <div className="overflow-x-auto">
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
              games.map((g) => <RecentRow key={g.id} game={g} />)
            ) : (
              <tr><td colSpan={4} className="px-4 py-6 text-center font-mono text-xs text-mute">{emptyText}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

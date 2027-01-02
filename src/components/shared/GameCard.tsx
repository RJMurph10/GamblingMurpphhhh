/** A game as a card (Games pages): kickoff and status, both teams with scores, spread and total. */

import { BowlMark } from "@/components/cfb/BowlMark";
import { bowlOf } from "@/lib/cfb/bowls";
import { Link } from "@tanstack/react-router";
import { OpenSide, RankedLogo, SpreadBadge, marketResultClass } from "@/components/shared/booth";
import { gameScore, type Game } from "@/data/shared/games";
import { teamById } from "@/data/shared/teams";
import { isOpenSide } from "@/lib/cfb/playoff";
import { isFarOff } from "@/components/shared/UpcomingByDay";
import { gameRoute, teamShort } from "@/lib/shared/league-links";

/** Kickoff in the viewer's own time zone, e.g. "Sun 1:00 PM" (no hardcoded ET). */
function localKickoff(game: Game): string {
  if (!game.kickoffIso) return (game.kickoff ?? "").replace(/\s*(ET|EDT|EST)$/i, "");
  const d = new Date(game.kickoffIso);
  // a week away or more, "Thu" would read as this Thursday
  const day: Intl.DateTimeFormatOptions =
    game.status === "scheduled" && isFarOff(game.kickoffIso)
      ? { month: "short", day: "numeric" }
      : { weekday: "short" };
  return `${d.toLocaleDateString([], day)} ${d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function GameCard({ game }: { game: Game }) {
  const away = teamById(game.awayTeamId);
  const home = teamById(game.homeTeamId);
  const score = gameScore(game);
  if (!away || !home) return null;

  const hasSpread =
    typeof game.spread === "string" &&
    game.spread.trim().length > 0 &&
    !["—", "-", "N/A", "NA"].includes(game.spread.trim().toUpperCase());
  const hasTotal = typeof game.total === "number" && game.total > 0;
  const hasMarket = hasSpread || hasTotal;
  const bowl = bowlOf(game.note, game.kickoffIso);

  // Same red / green logic as the dashboard tables and the game page: finished games ("old"
  // lines) and live games (graded against the current score) turn green when the spread
  // covered / the total is over, and red when not. Scheduled games stay muted.
  const { spread: spreadResult, total: totalResult } = marketResultClass(game, away, home);
  const spreadClass = spreadResult === "text-mute" ? "text-faint" : spreadResult;
  const totalClass = totalResult === "text-mute" ? "text-faint" : totalResult;

  return (
    <Link
      to={gameRoute(game.id)}
      params={{ gameId: game.id }}
      className="glass p-3 transition-shadow hover:glow"
    >
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-faint">
        <span suppressHydrationWarning>{localKickoff(game)}</span>
        <span className="flex items-center gap-1.5">
          {game.fcs && !isOpenSide(away.id) && !isOpenSide(home.id) ? (
            <span className="rounded px-1 text-[9px] text-faint ring-1 ring-line/15">FCS</span>
          ) : null}
          <span className={game.status === "final" ? "text-mute" : "text-acc"}>{game.status}</span>
        </span>
      </div>
      {bowl ? (
        <div
          className="mt-1.5 flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-wider text-acc"
          title={game.note}
        >
          <BowlMark key={bowl.logo} bowl={bowl} className="h-8 max-w-16" />
          {bowl.label}
        </div>
      ) : game.note ? (
        <div className="mt-1 truncate font-mono text-[10px] uppercase tracking-wider text-acc">
          {game.note}
        </div>
      ) : null}
      {game.titleRace ? <TitleRaceLine race={game.titleRace} /> : null}
      <div className="mt-2 space-y-1">
        {[
          { team: away, pts: score.away, rank: game.awayRank, from: game.from?.away },
          { team: home, pts: score.home, rank: game.homeRank, from: game.from?.home },
        ].map((side) => (
          <div key={side.team.id} className="flex items-center justify-between">
            <span className="flex min-w-0 items-center gap-2 font-disp text-lg font-bold uppercase leading-none tracking-tight text-ink">
              {isOpenSide(side.team.id) && side.from ? (
                <OpenSide from={side.from} />
              ) : isOpenSide(side.team.id) ? null : (
                <RankedLogo team={side.team} />
              )}
              {side.rank ? (
                <span className="font-mono text-[11px] font-semibold text-acc">#{side.rank}</span>
              ) : null}
              <span className="truncate">{side.from ? "Winner" : teamShort(side.team)}</span>
            </span>
            <span className="font-mono text-sm tabular-nums">
              {game.status === "scheduled" ? "—" : side.pts}
            </span>
          </div>
        ))}
      </div>
      {hasMarket && (
        <div className="mt-2 flex justify-between border-t border-line/10 pt-2 font-mono text-[10px] uppercase tracking-wider text-faint">
          {hasSpread ? (
            <span className={spreadClass}>
              <SpreadBadge spread={game.spread} away={away} home={home} />
            </span>
          ) : (
            <span />
          )}
          {hasTotal && <span className={totalClass}>O/U {game.total}</span>}
        </div>
      )}
    </Link>
  );
}

/**
 * Under a conference title game ESPN hasn't filled in: "Matchup set from final standings" once the site has
 * worked it out, else who has clinched (✓, already filled in) and who's still alive. "Host projected" when
 * home/away is the site's call (the clinched leader hosts); ESPN's listing replaces it once posted.
 */
export function TitleRaceLine({ race }: { race: NonNullable<Game["titleRace"]> }) {
  if (race.status === "set")
    return (
      <div className="mt-0.5 font-mono text-[10px] text-mute">
        Matchup set from final standings{race.hostKnown ? "" : " · host projected"}
      </div>
    );
  const host = race.status === "partial" && !race.hostKnown ? " · host projected" : "";
  const rest = race.alive.filter((t) => !race.clinched.includes(t));
  return (
    <div className="mt-0.5 truncate font-mono text-[10px] text-mute">
      {race.clinched.length ? (
        <span className="text-win">{race.clinched.join(", ")} ✓ </span>
      ) : null}
      {rest.length ? `· alive: ${rest.join(", ")}` : null}
      {host}
    </div>
  );
}

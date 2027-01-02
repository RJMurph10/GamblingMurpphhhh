/**
 * Dashboard game tables (live, upcoming by day, recent), shared by the NFL and college
 * dashboards.
 */

import { useMemo } from "react";
import { UpcomingByDay } from "@/components/shared/UpcomingByDay";
import { Link } from "@tanstack/react-router";
import {
  GameRow,
  MatchupLink,
  Panel,
  PanelHeader,
  SpreadBadge,
  TeamLogo,
  marketResultClass,
} from "@/components/shared/booth";
import { gameScore, timeTbd, type Game } from "@/data/shared/games";
import { playoffRound } from "@/lib/cfb/playoff";
import { isCollegeId, teamById } from "@/data/shared/teams";
import { useShownLine } from "@/components/shared/use-shown-line";

/* ---------- Live games: row without date/time, clock first ---------- */

export function LiveGameRow({ game, showDown }: { game: Game; showDown: boolean }) {
  const away = teamById(game.awayTeamId);
  const home = teamById(game.homeTeamId);
  // ESPN drops its line at kickoff: the books' saved line keeps the columns filled
  const line = useShownLine(game, away, home, isCollegeId(game.homeTeamId) ? "cfb" : "nfl");
  if (!away || !home) return null;
  const score = gameScore(game);
  const shown = { ...game, spread: line.spread, total: line.total } as Game;
  // "8:42 - 1st Quarter" -> "1st 8:42"
  const rawClock = (game.clock ?? "Live").replace(/\s*Quarter\b/i, "");
  const clockMatch = rawClock.match(/^(\d{1,2}:\d{2})\s*-\s*(.+)$/);
  const clock = clockMatch ? `${clockMatch[2]} ${clockMatch[1]}` : rawClock;

  const { spread: spreadClass, total: totalClass } = marketResultClass(shown, away, home);
  const isHalftime = /half/i.test(game.clock ?? "");
  // A TD/FG is only a brief substitute for the dash while ESPN has no
  // live down-and-distance to report. As soon as downs return, show them.
  const liveDownDistance = game.downDistance?.trim() ?? "";
  const hasLiveDowns = liveDownDistance !== "" && !/^[-—]+$/.test(liveDownDistance);
  // The TD / FG label stays from the score through the extra point and the kickoff after it (ESPN
  // logs the extra point within seconds, so ending it there hid it almost every time). Once ESPN's
  // last play is something else (a punt on the next drive, say), or downs are back, it's gone.
  const showScoringTransition =
    Boolean(game.scoringAlert) &&
    !hasLiveDowns &&
    (game.playState === undefined || game.playState === "score" || game.playState === "kick");
  // A kickoff with no score just before it (the start of a half): the kicking team.
  const kickoffTeam =
    game.kicking && !hasLiveDowns && !showScoringTransition
      ? teamById(game.kicking.teamId)
      : undefined;
  // Team whose side of the field the ball is on (none at midfield).
  const ballTeam =
    game.ballSpot?.side === "away" ? away : game.ballSpot?.side === "home" ? home : null;

  return (
    <tr className="hover:bg-line/5">
      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-mute">{clock}</td>
      {showDown ? (
        <td className="whitespace-nowrap px-2 py-2.5 font-mono text-mute">
          {!isHalftime ? (
            kickoffTeam ? (
              <span className="inline-flex items-center gap-1">
                <TeamLogo team={kickoffTeam} className="size-4" />
                Kickoff
              </span>
            ) : showScoringTransition ? (
              <span className="inline-flex items-center gap-1">
                <TeamLogo team={teamById(game.scoringAlert!.teamId)!} className="size-4" />
                {game.scoringAlert!.type === "FG"
                  ? `${game.scoringAlert!.yards ?? ""}${game.scoringAlert!.yards ? "yd " : ""}FG`
                  : "TD"}
              </span>
            ) : hasLiveDowns ? (
              <span className="inline-flex items-center gap-1">
                {liveDownDistance}
                {ballTeam ? (
                  <>
                    <span>·</span>
                    <TeamLogo team={ballTeam} className="size-4" />
                    <span>{game.ballSpot!.yard}</span>
                  </>
                ) : game.ballSpot?.side === "mid" ? (
                  <>
                    <span>·</span>
                    <span>50</span>
                  </>
                ) : null}
              </span>
            ) : (
              "—"
            )
          ) : (
            ""
          )}
        </td>
      ) : null}
      <td className="px-2 py-2.5 text-center">
        <MatchupLink
          game={game}
          away={away}
          home={home}
          awayScore={score.away}
          homeScore={score.home}
          showPossession
        />
      </td>
      <td
        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
      >
        <div className="flex items-center justify-end">
          <SpreadBadge spread={shown.spread} away={away} home={home} />
        </div>
      </td>
      <td
        className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
      >
        {shown.total || "—"}
      </td>
    </tr>
  );
}

/* ---------- Upcoming games: one tab per day (Eastern Time) ---------- */

export function UpcomingGames({ games: all }: { games: Game[] }) {
  // a feed can lag on a game's status: one that kicked off 5+ hours ago is never "upcoming"
  const games = useMemo(
    () =>
      all.filter(
        (g) =>
          g.status === "scheduled" &&
          g.kickoffIso &&
          Date.parse(g.kickoffIso) > Date.now() - 5 * 3_600_000,
      ),
    [all],
  );
  return (
    <UpcomingByDay
      games={games}
      startOf={(g) => g.kickoffIso!}
      idOf={(g) => g.id}
      later={(g) => Boolean(playoffRound(g.note))}
      noTime={timeTbd}
      cells={(g) => {
        const away = teamById(g.awayTeamId);
        const home = teamById(g.homeTeamId);
        if (!away || !home) return { matchup: null, spread: "—", total: "—" };
        return {
          matchup: <MatchupLink game={g} away={away} home={home} awayScore="" homeScore="" />,
          spread: <SpreadBadge spread={g.spread} away={away} home={home} />,
          total: g.total || "—",
        };
      }}
    />
  );
}

/** Live games table; renders nothing when no game is in progress. */
export function LiveGamesPanel({ games: live }: { games: Game[] }) {
  // Hide the Down column when every live game is at halftime: the table then fits a phone without scrolling.
  const showLiveDownColumn = live.some((g) => !/half/i.test(g.clock ?? ""));
  return (
    <>
      {live.length > 0 ? (
        <Panel padded={false}>
          <PanelHeader
            title={
              <span className="flex items-center gap-2">
                <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                Live games
              </span>
            }
            aside={
              <span className="font-mono text-[10px] uppercase tracking-wider text-mute">
                {live.length} in progress
              </span>
            }
          />
          <div className="overflow-x-auto">
            <table
              className={`w-full text-sm ${showLiveDownColumn ? "min-w-[560px]" : "min-w-[320px]"}`}
              style={{ tableLayout: "fixed" }}
            >
              <thead>
                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th
                    className={`px-4 py-2 font-normal ${showLiveDownColumn ? "w-[14%]" : "w-[25%]"}`}
                  >
                    {showLiveDownColumn ? "Game Clock" : "Clock"}
                  </th>
                  {showLiveDownColumn ? (
                    <th className="w-[28%] px-2 py-2 font-normal">Down</th>
                  ) : null}
                  <th
                    className={`px-2 py-2 text-center font-normal ${showLiveDownColumn ? "w-[26%]" : "w-[35%]"}`}
                  >
                    Matchup
                  </th>
                  <th
                    className={`px-2 py-2 text-right font-normal ${showLiveDownColumn ? "w-[16%]" : "w-[21%]"}`}
                  >
                    Spread
                  </th>
                  <th
                    className={`px-4 py-2 text-right font-normal ${showLiveDownColumn ? "w-[16%]" : "w-[19%]"}`}
                  >
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {live.map((g) => (
                  <LiveGameRow key={g.id} game={g} showDown={showLiveDownColumn} />
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </>
  );
}

/** Most recent finished games, with a link to every game. */
export function RecentGamesPanel({
  games: recent,
  allGamesTo,
  emptyText,
}: {
  games: Game[];
  allGamesTo: "/games" | "/cfb/games";
  emptyText: string;
}) {
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Recent games"
        aside={
          <Link to={allGamesTo} className="font-mono text-[11px] text-acc">
            View all →
          </Link>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="w-[23%] px-4 py-2 font-normal">Date</th>
              <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
              <th className="w-[20%] px-2 py-2 text-right font-normal">Spread</th>
              <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {recent.length > 0 ? (
              recent.map((g) => <GameRow key={g.id} game={g} stacked />)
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

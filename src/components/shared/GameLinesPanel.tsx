import { useMemo, useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { LinesBoard } from "@/components/shared/LinesBoard";
import { keyOf, type BoardCtx, type BoardTeam } from "@/lib/shared/lines-board";
import { fullGameRows, type MarketRow, type PartialFlag } from "@/lib/nfl/more-markets";
import { SAVED_FROM, type LineLeague } from "@/lib/shared/all-lines";
import { useLineGame } from "@/lib/shared/use-all-lines";

/** A team for the lines board, plus the full name the books use ("Boston Celtics"). */
export interface LinesTeam extends BoardTeam {
  full: string;
}

const START: Record<LineLeague, string> = {
  nfl: "kickoff",
  cfb: "kickoff",
  nba: "tip-off",
  cbb: "tip-off",
  wcbb: "tip-off",
  nhl: "puck drop",
};

/**
 * The Markets tab's "All lines" for any league: every saved book's full-game spread, total and moneyline,
 * the best price for each side at the books' main line with that book's logo, where the line opened, and
 * (once final) which side won. A started game with no save shows ESPN's own closing lines.
 */
export function GameLinesPanel({
  league,
  home,
  away,
  when,
  status,
  homeScore,
  awayScore,
  eventId,
}: {
  league: LineLeague;
  home: LinesTeam;
  away: LinesTeam;
  when: string;
  status: "scheduled" | "live" | "final";
  homeScore?: number | null;
  awayScore?: number | null;
  /** ESPN's game id, for a finished game with no save (ESPN's own lines). */
  eventId?: string;
}) {
  const q = useLineGame(league, home.full, away.full, when, eventId);
  const game = q.data;
  const rows = useMemo(() => fullGameRows(game?.books ?? []), [game]);
  const open = useMemo(() => {
    const m = new Map<string, MarketRow>();
    for (const r of fullGameRows(game?.open.books ?? [])) m.set(keyOf(r), r);
    return m;
  }, [game]);
  const final = status === "final" && homeScore != null && awayScore != null;
  const ctx: BoardCtx = {
    home,
    away,
    // the final as quarter scores (the full-game result sums four): other leagues have no NFL periods
    hq: final ? [homeScore, 0, 0, 0] : [],
    aq: final ? [awayScore, 0, 0, 0] : [],
    done: () => final,
    open,
    flags: new Map<string, PartialFlag>(),
  };
  const started = status !== "scheduled";
  const bookCount = game ? new Set(game.books.map((b) => b.key)).size : 0;
  const from = SAVED_FROM[league];

  return (
    <Panel padded={false}>
      <PanelHeader
        title="Game lines"
        aside={
          <span className="label-mono">
            {q.isLoading
              ? "Loading…"
              : game
                ? `${started ? `Last lines before ${START[league]} · ` : ""}${bookCount === 1 ? "1 book" : `best of ${bookCount} books`}`
                : ""}
          </span>
        }
      />
      {!game ? (
        <p className="px-4 py-3 text-sm text-faint">
          {q.isLoading
            ? ""
            : started
              ? `No lines were saved for this game${from ? ` (every book's lines are saved from ${from}, on days with a pull)` : ""}.`
              : "The books' lines show up here once they're posted and pulled."}
        </p>
      ) : (
        <>
          {final ? (
            <p className="px-4 pt-3 font-mono text-[11px] text-mute">
              Final: {away.abbr} {awayScore} – {home.abbr} {homeScore}
            </p>
          ) : null}
          <LinesBoard rows={rows} ctx={ctx} />
          {game.source === "espn" ? (
            <p className="px-4 pb-3 font-mono text-[10px] text-faint">
              {started
                ? `Closing lines from ESPN (${bookCount === 1 ? "DraftKings" : `${bookCount} books`}), with where they opened: no other book's lines were saved for this game.`
                : `The current line from ESPN (${bookCount === 1 ? "DraftKings" : `${bookCount} books`}), with where it opened. Every book's lines show here once they're pulled.`}
            </p>
          ) : null}
        </>
      )}
      <div className="border-t border-line/10 px-4 py-3 text-xs text-mute">
        Best price for each side at the line most books post (books on other numbers are left out),
        with the book that has it.
        {started ? " Green = won, faded and struck through = lost, once the game is final." : ""}
      </div>
    </Panel>
  );
}

/** A team logo from a URL, falling back to the abbreviation. */
function UrlLogo({ src, abbr, className }: { src: string; abbr: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !src)
    return (
      <span
        className={`inline-grid place-items-center font-mono text-[10px] uppercase text-mute ${className}`}
      >
        {abbr}
      </span>
    );
  return (
    <img
      src={src}
      alt={`${abbr} logo`}
      loading="lazy"
      className={`inline-block object-contain ${className}`}
      onError={() => setFailed(true)}
    />
  );
}

/** The team shape ESPN-fed leagues share (NBA, college basketball, NHL). */
interface EspnTeamRef {
  id: string;
  abbr: string;
  /** Full name, e.g. "Boston Celtics". */
  name: string;
  nickname?: string;
  logo: string;
}

interface EspnLinesGame {
  id: string;
  date: string;
  status: string;
  home: { team: EspnTeamRef; score: number | null };
  away: { team: EspnTeamRef; score: number | null };
}

const linesTeamOf = (t: EspnTeamRef): LinesTeam => ({
  id: t.id,
  abbr: t.abbr,
  name: t.nickname || t.name,
  full: t.name,
  logo: (className) => <UrlLogo src={t.logo} abbr={t.abbr} className={className} />,
});

/** "All lines" for an NBA, college basketball or NHL game page. */
export function EspnGameLines({ league, game }: { league: LineLeague; game: EspnLinesGame }) {
  const status = game.status === "final" ? "final" : game.status === "live" ? "live" : "scheduled";
  return (
    <GameLinesPanel
      league={league}
      home={linesTeamOf(game.home.team)}
      away={linesTeamOf(game.away.team)}
      when={game.date}
      status={status}
      homeScore={game.home.score}
      awayScore={game.away.score}
      eventId={game.id}
    />
  );
}

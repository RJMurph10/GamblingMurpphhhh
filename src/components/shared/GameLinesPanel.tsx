import { TeamIcon } from "@/components/shared/TeamText";
import { useMemo, useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { LinesBoard } from "@/components/shared/LinesBoard";
import { keyOf, type BoardCtx, type BoardTeam } from "@/lib/shared/lines-board";
import { OptionRows, PART_TABS } from "@/components/nfl/MoreMarkets";
import {
  fullGameRows,
  marketRank,
  periodEnd,
  periodPoints,
  type MarketRow,
  type PartialFlag,
} from "@/lib/nfl/more-markets";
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
  wnba: "tip-off",
};

/**
 * The Markets tab's "All lines" for any league: every saved book's full-game spread, total and moneyline,
 * the best price for each side at the books' main line with that book's logo, where the line opened, and
 * (once final) which side won. A started game with no save shows ESPN's own closing lines. When the save
 * has more markets (NBA: halves, quarters, team totals, first-to-X races), tabs for each, like the NFL's.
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
  quarters,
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
  /** Points by period (ESPN's line score), to settle half and quarter markets. */
  quarters?: { home: number[]; away: number[] };
}) {
  const q = useLineGame(league, home.full, away.full, when, eventId);
  const game = q.data;
  const rows = useMemo(() => fullGameRows(game?.books ?? []), [game]);
  const more = useMemo(() => game?.mk ?? [], [game]);
  const open = useMemo(() => {
    const m = new Map<string, MarketRow>();
    for (const r of [...fullGameRows(game?.open.books ?? []), ...(game?.open.mk ?? [])])
      m.set(keyOf(r), r);
    return m;
  }, [game]);
  const final = status === "final" && homeScore != null && awayScore != null;
  // real quarter scores settle halves and quarters; without them only the final settles the full game
  const byPeriod = !!quarters && quarters.home.length >= 1;
  const hq = byPeriod ? quarters.home : final ? [homeScore, 0, 0, 0] : [];
  const aq = byPeriod ? quarters.away : final ? [awayScore, 0, 0, 0] : [];
  const done = (p: string) =>
    final
      ? byPeriod || p === "game"
      : byPeriod &&
        status === "live" &&
        p !== "2h" &&
        p !== "game" &&
        hq.length > (periodEnd[p] ?? 9);
  const ctx: BoardCtx = {
    home,
    away,
    hq,
    aq,
    done,
    open,
    flags: new Map<string, PartialFlag>(),
  };
  const [tab, setTab] = useState("1h");
  const started = status !== "scheduled";
  const bookCount = game
    ? new Set([...game.books.map((b) => b.key), ...more.flatMap((r) => Object.keys(r[4]))]).size
    : 0;
  const isMain = (r: MarketRow) =>
    r[3] === "points" &&
    (r[1] === "sp" || r[1] === "ml" || r[1] === "ml3way" || (r[1] === "ou" && r[2] === "all"));
  const isTeamTotal = (r: MarketRow) => r[1] === "ou" && (r[2] === "home" || r[2] === "away");
  const inPeriod = (p: string) =>
    more.filter((r) => r[0] === p).sort((a, b) => marketRank(a) - marketRank(b));
  const tabs = PART_TABS.filter(([k]) =>
    k === "tt"
      ? more.some((r) => r[0] === "game" && isTeamTotal(r))
      : k === "sp"
        ? more.some((r) => r[0] === "game" && !isTeamTotal(r))
        : more.some((r) => r[0] === k),
  );
  const cur = tabs.some(([k]) => k === tab) ? tab : (tabs[0]?.[0] ?? "1h");
  const score = (p: string) => {
    const h = periodPoints(hq, p);
    const a = periodPoints(aq, p);
    return byPeriod && started && h != null && a != null ? (
      <>
        {done(p) ? "" : "So far: "}
        <TeamIcon team={away} /> {a} – <TeamIcon team={home} /> {h}
      </>
    ) : null;
  };
  let body: React.ReactNode = null;
  if (cur === "tt") {
    const g = inPeriod("game");
    body = (
      <>
        <OptionRows
          rows={g.filter((r) => isTeamTotal(r) && r[3] === "points")}
          ctx={ctx}
          title="Points"
        />
        <OptionRows
          rows={g.filter((r) => isTeamTotal(r) && r[3] !== "points")}
          ctx={ctx}
          title="Other team totals"
        />
      </>
    );
  } else if (cur === "sp") {
    body = <OptionRows rows={inPeriod("game").filter((r) => !isTeamTotal(r))} ctx={ctx} />;
  } else {
    const rs = inPeriod(cur);
    body = (
      <>
        {score(cur) ? (
          <p className="px-4 pt-3 font-mono text-[11px] text-mute">{score(cur)}</p>
        ) : null}
        <LinesBoard rows={rs} ctx={ctx} />
        <OptionRows
          rows={rs.filter((r) => isTeamTotal(r) && r[3] === "points")}
          ctx={ctx}
          title="Team totals"
        />
        <OptionRows
          rows={rs.filter((r) => !isMain(r) && !(isTeamTotal(r) && r[3] === "points"))}
          ctx={ctx}
          title="More"
        />
      </>
    );
  }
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
              Final: <TeamIcon team={away} /> {awayScore} – <TeamIcon team={home} /> {homeScore}
            </p>
          ) : null}
          <LinesBoard rows={rows} ctx={ctx} />
          {tabs.length ? (
            <>
              <div
                className="flex gap-1 overflow-x-auto border-b border-t border-line/10 px-3 pt-3"
                role="tablist"
              >
                {tabs.map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={cur === k}
                    onClick={() => setTab(k)}
                    className={`shrink-0 border-b-2 px-3 pb-2 pt-1 font-disp text-sm font-semibold uppercase tracking-tight ${
                      cur === k
                        ? "border-acc text-acc"
                        : "border-transparent text-mute hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {body}
            </>
          ) : null}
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
        {started
          ? ` Green = won, faded and struck through = lost, once ${tabs.length ? "that part of the game is over" : "the game is final"}.`
          : ""}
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
  /** The school, for college teams ("Iowa"). */
  short?: string;
  logo: string;
}

interface EspnLinesGame {
  id: string;
  date: string;
  status: string;
  home: { team: EspnTeamRef; score: number | null; periods?: number[] };
  away: { team: EspnTeamRef; score: number | null; periods?: number[] };
}

/** College: the school ("Iowa State"), never the mascot; pros: the nickname ("Celtics"). */
const schoolOf = (t: EspnTeamRef) =>
  t.nickname && t.name.endsWith(` ${t.nickname}`)
    ? t.name.slice(0, -t.nickname.length - 1)
    : t.short || t.name;
const linesTeamOf = (t: EspnTeamRef, college: boolean): LinesTeam => ({
  id: t.id,
  abbr: t.abbr,
  name: college ? schoolOf(t) : t.nickname || t.name,
  full: t.name,
  logo: (className) => <UrlLogo src={t.logo} abbr={t.abbr} className={className} />,
});

/** "All lines" for an NBA, college basketball or NHL game page. */
/**
 * Men's college halves in the quarter slots the panel settles by: 1st half → Q1 (+ an empty Q2), 2nd half
 * → Q3 (+ an empty Q4), overtime after. A half under way stays the last slot, so it isn't read as over.
 */
export function halvesAsQuarters(
  halves: number[],
  status: "scheduled" | "live" | "final",
): number[] {
  if (!halves.length) return [];
  const [h1, h2, ...ot] = halves;
  if (status === "final") return [h1, 0, h2 ?? 0, 0, ...ot];
  if (halves.length === 1) return [h1, 0];
  if (halves.length === 2) return [h1, 0, h2];
  return [h1, 0, h2, 0, ...ot];
}

export function EspnGameLines({ league, game }: { league: LineLeague; game: EspnLinesGame }) {
  const status = game.status === "final" ? "final" : game.status === "live" ? "live" : "scheduled";
  // NBA, WNBA and women's college quarters as they are; men's college halves spread over the quarter
  // slots (NHL periods would misread as quarters)
  const quarters =
    game.home.periods && game.away.periods
      ? league === "cbb"
        ? {
            home: halvesAsQuarters(game.home.periods, status),
            away: halvesAsQuarters(game.away.periods, status),
          }
        : league === "nba" || league === "wnba" || league === "wcbb"
          ? { home: game.home.periods, away: game.away.periods }
          : undefined
      : undefined;
  return (
    <GameLinesPanel
      league={league}
      home={linesTeamOf(game.home.team, league === "cbb" || league === "wcbb")}
      away={linesTeamOf(game.away.team, league === "cbb" || league === "wcbb")}
      when={game.date}
      status={status}
      homeScore={game.home.score}
      awayScore={game.away.score}
      eventId={game.id}
      quarters={quarters}
    />
  );
}

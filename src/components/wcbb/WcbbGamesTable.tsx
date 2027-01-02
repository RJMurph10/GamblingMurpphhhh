/** The college basketball games table used on the dashboard, the games page and team pages. */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { WcbbLogo, WcbbTeamName } from "@/components/wcbb/WcbbBits";
import { atsResult, hasScore, ouResult, spreadText, statusText, type WcbbGame } from "@/lib/wcbb/wcbb";
import type { WcbbModelRow } from "@/lib/wcbb/wcbb-model";

export function WcbbGamesTable({
  title,
  aside,
  games,
  model,
  link = false,
  showDate = false,
  emptyText,
  footer,
}: {
  title: string;
  aside?: ReactNode;
  games: WcbbGame[];
  /** Model rows by game id, for the "Model" column. */
  model?: Map<string, WcbbModelRow>;
  link?: boolean;
  showDate?: boolean;
  emptyText?: string;
  footer?: ReactNode;
}) {
  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={
          link ? (
            <Link to="/wcbb/games" className="font-mono text-[11px] text-acc">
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
        <table className="w-full text-sm sm:min-w-[640px]">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">{showDate ? "Date" : "Time"}</th>
              <th className="px-2 py-2 font-normal">Matchup</th>
              {/* phones: spread, total and the model pick go under the matchup */}
              <th className="hidden px-2 py-2 font-normal sm:table-cell">Spread</th>
              <th className="hidden px-2 py-2 font-normal sm:table-cell">Total</th>
              <th className="hidden px-4 py-2 text-right font-normal sm:table-cell">
                {model ? "Model" : ""}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {games.length ? (
              games.map((g) => <Row key={g.id} game={g} row={model?.get(g.id)} showDate={showDate} />)
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center font-mono text-xs text-mute">
                  {emptyText ?? "No games."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {footer}
    </Panel>
  );
}

const resultClass = (r: "win" | "loss" | "push" | null | undefined) =>
  r === "win" ? "text-win" : r === "loss" ? "text-loss" : "text-mute";

function Row({ game, row, showDate }: { game: WcbbGame; row?: WcbbModelRow; showDate: boolean }) {
  const started = game.status === "live" || game.status === "final";
  const final = game.status === "final" && hasScore(game);
  const winner = final ? ((game.home.score as number) > (game.away.score as number) ? "home" : "away") : null;
  const ats = atsResult(game);
  const ou = ouResult(game);
  const d = new Date(game.date);
  const pick = row?.spread
    ? { text: `${row.spread.pick === "home" ? game.home.team.abbr : game.away.team.abbr} ${row.spread.pick === "home" ? fmt(game.odds?.spread) : fmt(-(game.odds?.spread ?? 0))}`, result: row.spread.result }
    : row
      ? { text: `${row.moneyline.pick === "home" ? game.home.team.abbr : game.away.team.abbr} ${Math.round(row.moneyline.prob * 100)}%`, result: row.moneyline.result }
      : null;
  return (
    <tr className="hover:bg-line/5">
      <td
        className={`w-16 whitespace-nowrap px-3 py-2.5 align-top font-mono text-xs sm:w-auto sm:px-4 sm:align-middle ${game.status === "live" ? "text-win" : "text-mute"}`}
        suppressHydrationWarning
      >
        {showDate && game.status !== "live"
          ? `${d.toLocaleDateString([], { month: "numeric", day: "numeric" })}${final ? "" : ` ${statusText(game)}`}`
          : statusText(game)}
      </td>
      <td className="px-2 py-2.5">
        {/* phones: one line per team, then the lines and the model pick */}
        <MobileMatchup game={game} winner={winner} started={started} ats={ats} ou={ou} pick={pick} />
        <Link to="/wcbb/games/$gameId" params={{ gameId: game.id }} className="hidden min-w-0 items-center gap-2 hover:text-acc sm:flex">
          <WcbbLogo team={game.away.team} className="size-5" />
          <span className={`max-w-[9rem] truncate ${winner === "away" ? "font-semibold" : ""}`}>
            <WcbbTeamName side={game.away} />
          </span>
          {started ? <span className="font-mono tabular-nums">{game.away.score}</span> : null}
          <span className="text-faint">@</span>
          <WcbbLogo team={game.home.team} className="size-5" />
          <span className={`max-w-[9rem] truncate ${winner === "home" ? "font-semibold" : ""}`}>
            <WcbbTeamName side={game.home} />
          </span>
          {started ? <span className="font-mono tabular-nums">{game.home.score}</span> : null}
          {game.nonDivisionI ? (
            <span
              className="rounded px-1 font-mono text-[9px] uppercase tracking-wider text-faint ring-1 ring-line/10"
              title="Against a school outside Division I: no betting lines, not graded"
            >
              non-D-I
            </span>
          ) : null}
        </Link>
      </td>
      <td className="hidden whitespace-nowrap px-2 py-2.5 font-mono text-xs sm:table-cell">
        <LeadLogo game={game} text={spreadText(game, game.odds?.spread)} />
        {ats ? (
          <span className="ml-1 text-[10px] text-faint">
            {ats === "push" ? (
              "push"
            ) : (
              <LeadLogo game={game} text={`${(ats === "home" ? game.home : game.away).team.abbr} cov`} />
            )}
          </span>
        ) : null}
      </td>
      <td className="hidden whitespace-nowrap px-2 py-2.5 font-mono text-xs sm:table-cell">
        {game.odds?.total ?? "—"}
        {ou ? <span className="ml-1 text-[10px] text-faint">{ou === "push" ? "P" : ou === "over" ? "O" : "U"}</span> : null}
      </td>
      <td
        className={`hidden whitespace-nowrap px-4 py-2.5 text-right font-mono text-xs sm:table-cell ${resultClass(pick?.result)}`}
      >
        {pick ? <LeadLogo game={game} text={pick.text} /> : ""}
      </td>
    </tr>
  );
}

/** A line's text ("DUKE -4.5") with its team as a logo. */
function LeadLogo({ game, text }: { game: WcbbGame; text: string }) {
  const side = [game.away, game.home].find((s) => text.startsWith(`${s.team.abbr} `));
  if (!side) return <>{text}</>;
  return (
    <span className="whitespace-nowrap">
      <WcbbLogo team={side.team} className="inline-block size-3.5 align-[-0.2em]" />{" "}
      {text.slice(side.team.abbr.length + 1)}
    </span>
  );
}

const fmt = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n === 0 ? "PK" : n > 0 ? `+${n}` : `${n}`;

/** A game on a phone: one line per team (logo, name, score), then the spread, total and model pick. */
function MobileMatchup({
  game,
  winner,
  started,
  ats,
  ou,
  pick,
}: {
  game: WcbbGame;
  winner: "home" | "away" | null;
  started: boolean;
  ats: ReturnType<typeof atsResult>;
  ou: ReturnType<typeof ouResult>;
  pick: { text: string; result?: "win" | "loss" | "push" | null } | null;
}) {
  const team = (key: "away" | "home") => {
    const side = game[key];
    return (
      <span className="flex min-w-0 items-center gap-2">
        <WcbbLogo team={side.team} className="size-5 shrink-0" />
        <span className={`min-w-0 flex-1 truncate ${winner === key ? "font-semibold" : ""}`}>
          {key === "home" ? <span className="text-faint">@ </span> : null}
          <WcbbTeamName side={side} />
        </span>
        {started ? (
          <span className={`font-mono tabular-nums ${winner === key ? "font-semibold" : ""}`}>
            {side.score}
          </span>
        ) : null}
      </span>
    );
  };
  const spread = spreadText(game, game.odds?.spread);
  const total = game.odds?.total;
  return (
    <Link
      to="/wcbb/games/$gameId"
      params={{ gameId: game.id }}
      className="block space-y-1 hover:text-acc sm:hidden"
    >
      {team("away")}
      {team("home")}
      <span className="flex flex-wrap gap-x-3 font-mono text-[10px] text-faint">
        {spread && spread !== "—" ? (
          <span>
            <LeadLogo game={game} text={spread} />
            {ats ? " · " : ""}
            {ats === "push" ? "push" : null}
            {ats && ats !== "push" ? (
              <LeadLogo game={game} text={`${(ats === "home" ? game.home : game.away).team.abbr} cov`} />
            ) : null}
          </span>
        ) : null}
        {total != null ? (
          <span>
            o/u {total}
            {ou ? ` · ${ou === "push" ? "P" : ou === "over" ? "O" : "U"}` : ""}
          </span>
        ) : null}
        {pick ? <span className={resultClass(pick.result)}>
            model <LeadLogo game={game} text={pick.text} />
          </span> : null}
        {game.nonDivisionI ? <span>non-D-I</span> : null}
      </span>
    </Link>
  );
}

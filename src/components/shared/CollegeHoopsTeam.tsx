/**
 * Pieces of the men's and women's college basketball team pages (laid out like the NBA team page):
 * the Moneyline / Spread / Total record and the schedule table.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { atsResult, hasScore, ouResult, type CbbGame, type CbbTeamRef } from "@/lib/cbb/cbb";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import { withPollRanks } from "@/lib/shared/college-polls";

/** Moneyline / spread / total records and units at the closing prices, from finished games. */
export function collegeLineRecord(games: CbbGame[], teamId: string): TeamLineRecord {
  const r: TeamLineRecord = {
    su: { w: 0, l: 0, t: 0 },
    ats: { w: 0, l: 0, p: 0 },
    ou: { o: 0, u: 0, p: 0 },
    avgVsSpread: null,
    units: newUnits(),
  };
  for (const g of games) {
    if (g.status !== "final" || !hasScore(g)) continue;
    const home = g.home.team.id === teamId;
    const margin = home
      ? (g.home.score as number) - (g.away.score as number)
      : (g.away.score as number) - (g.home.score as number);
    if (margin > 0) r.su.w++;
    else if (margin < 0) r.su.l++;
    else r.su.t++;
    const o = g.odds;
    const spread = o?.spread ?? null;
    const line = spread === null ? null : home ? spread : -spread;
    addGameUnits(r.units!, {
      margin,
      points: (g.home.score as number) + (g.away.score as number),
      ml: home ? o?.mlHome : o?.mlAway,
      oppMl: home ? o?.mlAway : o?.mlHome,
      line,
      linePrice: home ? o?.spreadOddsHome : o?.spreadOddsAway,
      oppLinePrice: home ? o?.spreadOddsAway : o?.spreadOddsHome,
      total: o?.total ?? null,
      overPrice: o?.overOdds,
      underPrice: o?.underOdds,
    });
    if (line !== null) {
      const v = margin + line;
      if (v > 0) r.ats.w++;
      else if (v < 0) r.ats.l++;
      else r.ats.p++;
    }
    const ou = ouResult(g);
    if (ou === "over") r.ou.o++;
    else if (ou === "under") r.ou.u++;
    else if (ou === "push") r.ou.p++;
  }
  return r;
}

/** The team's own spread text: "-4.5", "+3", "PK". */
const teamSpread = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

type LogoComp = (p: {
  team: Pick<CbbTeamRef, "id" | "abbr" | "logo" | "name">;
  className?: string;
}) => ReactNode;

/** The NBA schedule's columns: date (and where), the matchup with scores, the team's spread, the total. */
export function CollegeSchedule({
  team,
  games,
  loading,
  gamePath,
  Logo,
  statusText,
  emptyText,
}: {
  team: CbbTeamRef;
  games: CbbGame[];
  loading: boolean;
  gamePath: "/cbb/games/$gameId" | "/wcbb/games/$gameId" | "/clax/games/$gameId";
  Logo: LogoComp;
  /** The league's live status ("2nd 4:12" / "Q3 4:12"). */
  statusText: (g: CbbGame) => string;
  /** What an empty schedule says (a season whose schedule isn't out yet). */
  emptyText?: string;
}) {
  if (!games.length)
    return (
      <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">
        {loading ? "Loading schedule…" : (emptyText ?? "No games available.")}
      </p>
    );
  return (
    <div className="overflow-x-auto">
      {/* fits a phone: fixed columns, 320px at the narrowest (no sideways scrolling) */}
      <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="w-[23%] px-4 py-2 font-normal">Date</th>
            <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
            <th className="w-[20%] whitespace-nowrap px-2 py-2 text-right font-normal">Spread</th>
            <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {games.map((g) => {
            const isHome = g.home.team.id === team.id;
            const me = isHome ? g.home.team : g.away.team;
            const final = g.status === "final" && hasScore(g);
            const live = g.status === "live";
            const spread = g.odds?.spread;
            const mine = spread == null ? null : isHome ? spread : -spread;
            const ats = final ? atsResult(g) : null;
            const ou = final ? ouResult(g) : null;
            const spreadClass = !ats
              ? RESULT.none
              : ats === "push"
                ? RESULT.push
                : ats === (isHome ? "home" : "away")
                  ? RESULT.win
                  : RESULT.loss;
            const totalClass = !ou
              ? RESULT.none
              : ou === "push"
                ? RESULT.push
                : ou === "over"
                  ? RESULT.win
                  : RESULT.loss;
            const d = new Date(g.date);
            const showScore = final || live;
            // where it's played ("Kansas City, MO", else the arena); never the event name (that's on hover)
            const under = g.location || g.venue || "";
            return (
              <tr key={g.id} className="hover:bg-line/5">
                <td
                  suppressHydrationWarning
                  className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
                >
                  {d.getMonth() + 1}/{d.getDate()}
                  {live ? (
                    <span className="block text-[10px] text-acc">{statusText(g)}</span>
                  ) : g.noTime ? null : (
                    // the tip-off time under the date; where it's played goes under the matchup
                    <span className="block text-[10px] text-faint">
                      {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 text-center">
                  <Link
                    to={gamePath}
                    params={{ gameId: g.id }}
                    className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
                  >
                    <span className="flex justify-end">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-8 text-right">{showScore ? g.away.score : ""}</span>
                        <RankedLogo Logo={Logo} team={g.away.team} rank={g.away.rank} />
                      </span>
                    </span>
                    <span className="text-center font-sans font-normal text-mute">
                      {g.neutral ? "vs" : "@"}
                    </span>
                    <span className="flex justify-start">
                      <span className="inline-flex items-center gap-1.5">
                        <RankedLogo Logo={Logo} team={g.home.team} rank={g.home.rank} />
                        <span className="w-8 text-left">{showScore ? g.home.score : ""}</span>
                      </span>
                    </span>
                  </Link>
                  {under ? (
                    <span
                      className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
                      title={[g.venue, g.location, g.note].filter(Boolean).join(" · ")}
                    >
                      {under}
                    </span>
                  ) : null}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
                >
                  {mine == null ? (
                    "—"
                  ) : (
                    <span className="inline-flex items-center justify-end gap-1">
                      <Logo team={me} className="size-3.5" />
                      {teamSpread(mine)}
                    </span>
                  )}
                </td>
                <td
                  className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
                >
                  {g.odds?.total ?? "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** A logo with its poll rank in the accent color at its top-left, like the dashboards. */
function RankedLogo({
  Logo,
  team,
  rank,
}: {
  Logo: LogoComp;
  team: Pick<CbbTeamRef, "id" | "abbr" | "logo" | "name">;
  rank?: number | null;
}) {
  if (!rank) return <Logo team={team} className="size-4" />;
  return (
    <span className="relative inline-flex" title={`#${rank} ${team.name}`}>
      <Logo team={team} className="size-4" />
      <span className="absolute -left-1.5 -top-1.5 font-mono text-[9px] font-bold leading-none text-acc">
        {rank}
      </span>
    </span>
  );
}

/** The poll rank in the accent color, to the left of a team page's logo. */
export function HeaderRank({ rank }: { rank?: number | null }) {
  if (!rank) return null;
  return (
    <span
      className="-mr-2 shrink-0 font-mono text-lg font-bold tabular-nums text-acc sm:text-xl"
      title={`Ranked #${rank}`}
    >
      {rank}
    </span>
  );
}

/**
 * This season's team schedule: the season's games (closing lines, ranks) plus every other game on ESPN's
 * team schedule (the rest of the season, beyond the next week), oldest first. Added games not yet final
 * get the live poll's ranks.
 */
export function withFullSchedule<G extends CbbGame>(
  season: G[],
  teamSchedule: G[] | undefined,
  live: Record<string, number> | undefined,
): G[] {
  if (!teamSchedule?.length) return season;
  const have = new Set(season.map((g) => g.id));
  const extra = withPollRanks(
    teamSchedule.filter((g) => !have.has(g.id)),
    undefined,
    live,
  );
  return [...season, ...extra].sort((a, b) => a.date.localeCompare(b.date));
}

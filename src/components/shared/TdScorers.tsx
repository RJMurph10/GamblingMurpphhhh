import { useMemo, useState } from "react";
import { BookPrice } from "@/components/shared/BookLogo";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { PropTeam, PropTeamTabs } from "@/components/shared/PropTeam";
import type { PropLeague, UpcomingPropGame } from "@/lib/shared/prop-history.server";

const american = (n: number | null | undefined) => (n == null ? "—" : n > 0 ? `+${n}` : String(n));
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The touchdown-scorer board for an NFL game, laid out like the sportsbook: one row per player, Anytime TD,
 * First TD and 2+ TDs side by side, each price with its sportsbook's logo. Anytime TD is the best price at the
 * big books (highlighted when it beats DraftKings, whose price shows on hover); First TD and 2+ TDs are
 * DraftKings'. The lines never move (a TD is a TD), only the prices, so a DraftKings cell also shows where
 * it opened when it changed.
 *
 * Graded when `touchdowns` (normalized player name → TDs) is given: green = cashed, struck through = lost.
 * While the game is `live` nothing is marked lost except First TD once someone else scored it
 * (`firstScorer`: normalized name of the first TD scorer, "" for a player not listed, null before any TD).
 */
const payout = (n: number) => (n > 0 ? n / 100 : 100 / -n);

/** The Anytime TD price a row shows: the best price at the big books when it's at least DraftKings'. */
function shownAnytime(r: NonNullable<UpcomingPropGame["td"]>[number]): number {
  const dk = r[2];
  const best = r[10];
  if (best != null && (dk == null || payout(best) >= payout(dk))) return best;
  return dk ?? best ?? 99_999;
}

export function TdScorers({
  game,
  touchdowns,
  firstScorer,
  live = false,
  bare = false,
  league = "nfl",
}: {
  game: UpcomingPropGame;
  touchdowns?: Map<string, number>;
  firstScorer?: string | null;
  live?: boolean;
  /** Inside another panel's tab: no panel or title of its own. */
  bare?: boolean;
  league?: PropLeague;
}) {
  const [team, setTeam] = useState("All");
  const logoOf = (abbr: string) =>
    abbr === game.away.abbr ? game.away.logo : abbr === game.home.abbr ? game.home.logo : undefined;
  const rows = useMemo(
    () =>
      (game.td ?? [])
        .filter((r) => team === "All" || r[1] === team)
        // by the Anytime TD price shown (the best price when it's at least DraftKings'), favorites first
        .sort((a, b) => shownAnytime(a) - shownAnytime(b)),
    [game.td, team],
  );
  if (!game.td?.length) return null;
  const graded = touchdowns !== undefined;
  const hasOpen = game.td.some((r) => r[6] != null);
  // the best anytime price across the big books (DraftKings, FanDuel, BetMGM, Caesars, theScore Bet,
  // Fanatics, Hard Rock, bet365)
  const hasBest = game.td.some((r) => r[10] != null);
  const pay = (n: number) => (n > 0 ? n / 100 : 100 / -n);

  const tone = (result: boolean | undefined, better = false) =>
    result === true
      ? "font-semibold text-win"
      : result === false
        ? "text-faint line-through"
        : better
          ? "font-semibold text-acc"
          : "text-foreground";

  /** A price with its sportsbook's logo (DraftKings unless another book is given), and where it opened. */
  const cell = (
    price: number | null,
    open: number | null | undefined,
    result: boolean | undefined,
    book: string | null = "DraftKings",
    better = false,
    title?: string,
  ) => (
    <td className="px-3 py-2 text-right align-top">
      <span
        className={`inline-flex justify-end font-mono text-xs tabular-nums ${tone(result, better)}`}
        title={title}
      >
        {price == null ? "—" : <BookPrice book={book}>{american(price)}</BookPrice>}
      </span>
      {open != null && price != null && open !== price ? (
        <span className="block font-mono text-[9px] text-faint">opened {american(open)}</span>
      ) : null}
    </td>
  );

  /** Anytime TD: the best price at the big books when it's at least DraftKings', else DraftKings'. */
  const anytimeCell = (
    r: NonNullable<UpcomingPropGame["td"]>[number],
    result: boolean | undefined,
  ) => {
    const dk = r[2];
    const best = r[10];
    if (best != null && (dk == null || pay(best) >= pay(dk))) {
      const better = dk != null && pay(best) > pay(dk);
      return cell(
        best,
        null,
        result,
        r[11] ?? null,
        better,
        better ? `DraftKings: ${american(dk)}` : undefined,
      );
    }
    return cell(dk, r[6], result);
  };

  const body = (
    <>
      <div className="flex gap-2 overflow-x-auto px-4 pt-3">
        <PropTeamTabs
          league={league}
          teams={[game.away.abbr, game.home.abbr]}
          value={team}
          onChange={setTeam}
          logoOf={logoOf}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full min-w-[420px] text-sm">
          <thead>
            <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 text-left font-normal">Player</th>
              <th className="px-3 py-2 text-right font-normal">
                {hasBest ? "Anytime TD · best" : "Anytime TD"}
              </th>
              <th className="px-3 py-2 text-right font-normal">First TD</th>
              <th className="px-3 py-2 text-right font-normal">2+ TDs</th>
              {graded ? (
                <th className="px-4 py-2 text-right font-normal">{live ? "TDs so far" : "TDs"}</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const key = norm(r[0]);
              const tds = graded ? (touchdowns.get(key) ?? 0) : undefined;
              const lostIfFinal = (won: boolean) => (won ? true : live ? undefined : false);
              const anytime = tds === undefined ? undefined : lostIfFinal(tds >= 1);
              const twoPlus = tds === undefined ? undefined : lostIfFinal(tds >= 2);
              const first =
                firstScorer === undefined || firstScorer === null
                  ? graded && !live && firstScorer === null
                    ? false
                    : undefined
                  : firstScorer === key;
              return (
                <tr key={r[0]} className="border-t border-line/5">
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <PropTeam league={league} abbr={r[1]} logo={logoOf(r[1])} /> {r[0]}
                    </span>
                  </td>
                  {anytimeCell(r, anytime)}
                  {cell(r[3], r[7], first)}
                  {cell(r[4], r[8], twoPlus)}
                  {graded ? (
                    <td className="px-4 py-2 text-right font-mono text-xs font-semibold tabular-nums">
                      {tds}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 font-mono text-[10px] text-faint">
        {hasBest
          ? "Anytime TD is the best price at the big books, with its sportsbook (highlighted when it beats DraftKings; DraftKings' price on hover); First TD and 2+ TDs are DraftKings'"
          : "Prices are DraftKings'"}
        {graded ? ", from the last pull before kickoff" : ", updated twice a day"}
        {hasOpen ? "; “opened” is the first price saved when it has changed since" : ""}.
        {graded
          ? live
            ? " Green = cashed so far; First TD is struck through once someone else scores first."
            : " Green = cashed; struck through = lost."
          : ""}
      </p>
    </>
  );
  if (bare) return body;
  return (
    <Panel padded={false}>
      <PanelHeader
        title={live ? "Touchdown scorers · live" : "Touchdown scorers"}
        aside={
          <span className="label-mono">
            {hasBest ? "Best prices" : "DraftKings"}
            {graded && !live ? " · closing prices" : ""}
          </span>
        }
      />
      {body}
    </Panel>
  );
}

export { norm as tdName };

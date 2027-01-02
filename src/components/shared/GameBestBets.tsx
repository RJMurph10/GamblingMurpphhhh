/**
 * "Game Model Bets", under the score on every league's game page: a bar like the season picker's that opens to
 * every pick on the game, with its result and why.
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  cfbPastPropBets,
  cfbModelBets,
  cfbPropBets,
  leadBets,
  loggedBets,
  modelPropBets,
  mergeProps,
  type GameBet,
} from "@/lib/shared/game-bets";
import { backfillBets, type BackfillLeague } from "@/lib/shared/backfill";
import { getBackfill } from "@/lib/shared/backfill.functions";
import { ACCENT_BAR, BarArrow } from "@/components/shared/SeasonSelect";
import { progressOf, type Missing, type Progress, type StatNow } from "@/lib/shared/bet-progress";
import { getCfbModelUnders, getCfbPropUnders } from "@/lib/cfb/cfb.functions";
import { PostedRow, WhereLine, WhereProp } from "@/components/shared/WhereToBet";
import { quoteOf, type GameQuote } from "@/lib/shared/model-tabs";
import { limitOf, lineOf, shopOf } from "@/lib/shared/where-to-bet";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { getModelProps } from "@/lib/shared/model-props.functions";
import type { LeadLeague } from "@/lib/shared/prop-leads";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";

const NONE: GameBet[] = [];

/** Prop leads on this game (NFL, NBA, MLB). */
export function useLeadBets(league: LeadLeague, gameId: string, enabled = true): GameBet[] {
  const q = useQuery({
    queryKey: ["prop-leads"],
    queryFn: () => getPropLeads(),
    staleTime: 15 * 60_000,
    retry: 1,
    enabled,
  });
  return useMemo(
    () => (enabled && q.data ? leadBets(q.data.picks, league, gameId) : NONE),
    [enabled, q.data, league, gameId],
  );
}

/**
 * `have` plus, on a finished game, what today's rules would have picked before their picks were posted
 * (lib/shared/backfill.ts).
 */
export function useWithBackfill(
  league: BackfillLeague,
  gameId: string,
  finished: boolean,
  have: GameBet[],
): GameBet[] {
  const q = useQuery({
    queryKey: ["backfill", league, gameId],
    queryFn: () => getBackfill({ data: { league, id: gameId } }),
    staleTime: 24 * 60 * 60_000,
    retry: 1,
    enabled: finished && Boolean(gameId),
  });
  return useMemo(
    () => (finished && q.data?.length ? [...have, ...backfillBets(q.data, league, have)] : have),
    [finished, q.data, league, have],
  );
}

/** Tracked college football prop unders on this game. */
export function useCfbPropBets(gameId: string, enabled: boolean): GameBet[] {
  const q = useQuery({
    queryKey: ["cfb-prop-unders"],
    queryFn: () => getCfbPropUnders(),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled,
  });
  const m = useQuery({
    queryKey: ["cfb-model-unders"],
    queryFn: () => getCfbModelUnders(),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled,
  });
  return useMemo(() => {
    if (!enabled || !q.data) return NONE;
    const own = [
      ...cfbPropBets(q.data.posted, gameId),
      ...cfbPastPropBets(q.data.picks, q.data.posted, gameId),
    ];
    return [...own, ...cfbModelBets(m.data?.posted ?? [], gameId, own)];
  }, [enabled, q.data, m.data, gameId]);
}

/** Model props on this game (NBA ★, NHL tracked), and the NBA rebound unders to skip. */
export function useModelPropBets(league: "nba" | "nhl", gameId: string) {
  const q = useQuery({
    queryKey: ["model-props", league],
    queryFn: () => getModelProps({ data: { league } }),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return useMemo(
    () => ({
      bets: q.data ? modelPropBets(q.data.picks, league, gameId) : NONE,
      against: new Set(q.data?.against ?? []),
    }),
    [q.data, league, gameId],
  );
}

/** This game's picks from the league's live log. */
export function useLoggedBets(
  league: "nfl" | "nhl" | "mlb",
  gameId: string,
  enabled = true,
): GameBet[] {
  const q = useQuery({
    queryKey: ["live-picks", league],
    queryFn: () => getLivePicks({ data: { league } }),
    staleTime: 10 * 60_000,
    retry: 1,
    enabled,
  });
  return useMemo(
    () => (enabled && Array.isArray(q.data) ? loggedBets(q.data, league, gameId) : NONE),
    [enabled, q.data, league, gameId],
  );
}

/** A prop's number so far against its line. */
function PropProgress({ p, live }: { p: Progress; live: boolean }) {
  const text = p.tone === "good" ? "text-win" : p.tone === "bad" ? "text-loss" : "text-foreground";
  const bar = p.tone === "good" ? "bg-win" : p.tone === "bad" ? "bg-loss" : "bg-acc";
  return (
    <div className="mt-1.5">
      <p className={`flex items-center gap-1.5 font-mono text-[12px] tabular-nums ${text}`}>
        {live ? (
          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-win" aria-label="Live" />
        ) : null}
        {p.text}
      </p>
      {live ? (
        <div className="mt-1 h-1 max-w-60 overflow-hidden rounded-full bg-line/10" aria-hidden>
          <div
            className={`h-full rounded-full ${bar}`}
            style={{ width: `${Math.round(100 * p.share)}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** The game, so each bet can name a sportsbook before it starts. */
export interface BetGame {
  league: string;
  when: string | null | undefined;
  home: { abbr: string; name: string };
  away: { abbr: string; name: string };
  /** The game's line with its book, for a pick that didn't save its own. */
  odds?: GameQuote | null;
}

/** The books to bet it at with their price; once the game starts, the price it was posted at. */
function BetAt({ b, game }: { b: GameBet; game?: BetGame }) {
  const shop = game && !b.track && !b.prop ? shopOf(b.text, b.team, game.home, game.away) : null;
  const line = lineOf(b.text);
  const posted =
    b.at ?? (shop && game?.when ? quoteOf(game.odds, game.when, { ...shop, line }) : undefined);
  if (!game?.when || (b.result && !shop)) return <PostedRow at={posted} />;
  const at = { league: game.league, when: game.when, posted };
  if (b.track) return <WhereProp {...at} bet={b.track} limit={limitOf(b.why)} />;
  return shop ? <WhereLine {...at} shop={shop} line={line} /> : <PostedRow at={posted} />;
}

export function GameBestBets({
  bets,
  game,
  logo,
  status,
  stat,
  missing,
}: {
  bets: GameBet[];
  game?: BetGame;
  /** The game's status, with `stat`: props show where they stand while it's live, and the final number after. */
  status?: string;
  /** A player's number so far, from the page's box score. */
  stat?: StatNow;
  /** Why a player has no number once the game is over, from the same box score. */
  missing?: (player: string) => Missing;
  /** A team's logo by abbreviation. */
  logo?: (abbr: string) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!bets.length) return null;
  const list = mergeProps(bets);
  if (!list.length) return null;
  /** A finished prop with no number: the player didn't play, or has no stats. */
  const gap = (b: GameBet): Missing =>
    status === "final" && b.track && b.actual === undefined && (!b.result || b.result === "void")
      ? (missing?.(b.track.player) ?? null)
      : null;
  return (
    <section className="mb-4 mt-4" aria-label="Game Model Bets">
      <div className="relative">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className={ACCENT_BAR}
        >
          Game Model Bets
        </button>
        <BarArrow open={open} />
      </div>
      {open ? (
        <div id={id} className="mt-2 space-y-3 rounded-xl border border-acc/30 bg-acc/5 px-4 py-3">
          {list.map((b) => {
            const on = status === "live" || status === "final";
            const p =
              on && b.track && (stat || b.actual !== undefined)
                ? progressOf(b.track, b.actual ?? stat?.(b.track) ?? null, status === "final")
                : null;
            // the saved result comes hours later; until then the box score's
            const none = p ? null : gap(b);
            const result =
              b.result ??
              p?.result ??
              (none === "dnp" ? "void" : none === "none" ? "no stats" : null);
            return (
              <div key={b.key} className="text-sm">
                <div className="flex items-start gap-x-3">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                      className={`font-mono text-[11px] uppercase tracking-wider ${b.stars ? "text-acc" : "text-mute"}`}
                    >
                      {b.stars ? `${"★".repeat(b.stars)} ` : ""}
                      {b.label}
                    </span>
                    {b.backtest ? (
                      <span className="rounded border border-line/20 px-1 font-mono text-[9px] uppercase tracking-wider text-faint">
                        Backtest
                      </span>
                    ) : null}
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-mono font-semibold">
                      {b.team && logo ? logo(b.team) : null}
                      {b.team && logo && b.text.startsWith(`${b.team} `)
                        ? b.text.slice(b.team.length + 1)
                        : b.text}
                    </span>
                  </div>
                  {result ? (
                    <span
                      className={`shrink-0 font-mono text-[11px] uppercase leading-5 ${
                        result === "win"
                          ? "text-win"
                          : result === "loss"
                            ? "text-loss"
                            : result === "void"
                              ? "text-void"
                              : "text-mute"
                      }`}
                    >
                      {result}
                    </span>
                  ) : null}
                </div>
                <BetAt b={b} game={game} />
                {p && b.track ? <PropProgress p={p} live={status === "live"} /> : null}
                {none ? (
                  <p className="mt-1.5 font-mono text-[12px] text-mute">
                    {none === "dnp" ? "Didn't play" : "No stats in this game"}
                  </p>
                ) : null}
                <p className="mt-0.5 text-mute">
                  {b.why}{" "}
                  <Link
                    to={b.to as "/model"}
                    className="whitespace-nowrap font-mono text-[11px] text-acc hover:underline"
                  >
                    Why →
                  </Link>
                </p>
              </div>
            );
          })}
          {list.some((b) => gap(b) === "none" && !b.result) ? (
            <p className="text-[11px] text-faint">
              No stats: not counted as a win or a loss. Sportsbooks void it if he never got in the
              game; if he played without a stat, an under wins and an over loses.
            </p>
          ) : null}
          {list.some((b) => b.backtest) ? (
            <p className="text-[11px] text-faint">
              Backtest: what today&apos;s rules would have picked. It wasn&apos;t posted before the
              game.
            </p>
          ) : null}
          {list.some((b) => !b.stars) ? (
            <p className="text-[11px] text-faint">
              Prop leads and tracked picks won in past seasons but aren&apos;t proven live yet.
            </p>
          ) : null}
          <Link to="/stars" className="font-mono text-[11px] text-mute hover:text-acc">
            What the stars mean →
          </Link>
        </div>
      ) : null}
    </section>
  );
}

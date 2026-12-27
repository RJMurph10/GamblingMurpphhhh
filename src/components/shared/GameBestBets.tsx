/** The picks on one game, under the score on every league's game page: the bet, its result, and why. */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  cfbPropBets,
  leadBets,
  loggedBets,
  modelPropBets,
  mergeProps,
  type GameBet,
} from "@/lib/shared/game-bets";
import { getCfbPropUnders } from "@/lib/cfb/cfb.functions";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { getModelProps } from "@/lib/shared/model-props.functions";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";

const NONE: GameBet[] = [];

/** Prop leads on this game (NFL, NBA). */
export function useLeadBets(league: "nfl" | "nba", gameId: string, enabled = true): GameBet[] {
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

/** Tracked college football prop unders on this game. */
export function useCfbPropBets(gameId: string, enabled: boolean): GameBet[] {
  const q = useQuery({
    queryKey: ["cfb-prop-unders"],
    queryFn: () => getCfbPropUnders(),
    staleTime: 5 * 60_000,
    retry: 1,
    enabled,
  });
  return useMemo(
    () => (enabled && q.data ? cfbPropBets(q.data.posted, gameId) : NONE),
    [enabled, q.data, gameId],
  );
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

/** Every ★ always shows; leads and tracked picks fill the card up to this many, the rest behind a button. */
const SHOWN = 4;

export function GameBestBets({
  bets,
  logo,
}: {
  bets: GameBet[];
  /** A team's logo by abbreviation. */
  logo?: (abbr: string) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  if (!bets.length) return null;
  const list = mergeProps(bets);
  const shown = Math.max(SHOWN, list.filter((b) => b.stars).length);
  return (
    <section
      className="mb-4 mt-4 space-y-3 rounded-xl border border-acc/30 bg-acc/5 px-4 py-3"
      aria-label="Best bets"
    >
      {(all ? list : list.slice(0, shown)).map((b) => (
        <div key={b.key} className="text-sm">
          <div className="flex items-start gap-x-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className={`font-mono text-[11px] uppercase tracking-wider ${b.stars ? "text-acc" : "text-mute"}`}
              >
                {b.stars ? `${"★".repeat(b.stars)} ` : ""}
                {b.label}
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 font-mono font-semibold">
                {b.team && logo ? logo(b.team) : null}
                {b.text}
              </span>
            </div>
            {b.result ? (
              <span
                className={`shrink-0 font-mono text-[11px] uppercase leading-5 ${
                  b.result === "win" ? "text-win" : b.result === "loss" ? "text-loss" : "text-mute"
                }`}
              >
                {b.result}
              </span>
            ) : null}
          </div>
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
      ))}
      {list.length > shown ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="font-mono text-[11px] uppercase tracking-wider text-acc hover:underline"
        >
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      ) : null}
      {list.some((b) => !b.stars) ? (
        <p className="text-[11px] text-faint">
          Prop leads and tracked picks won in past seasons but aren&apos;t proven live yet.
        </p>
      ) : null}
      <Link to="/stars" className="font-mono text-[11px] text-mute hover:text-acc">
        What the stars mean →
      </Link>
    </section>
  );
}

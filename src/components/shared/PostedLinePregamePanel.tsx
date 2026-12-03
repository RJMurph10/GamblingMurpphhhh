/**
 * The Markets tab's pregame model for leagues whose line comes with the game (college football,
 * men's and women's college basketball, NHL): the no-vig win chance and the outcome tables around the
 * game's posted spread and total (src/lib/shared/pregame.ts). The line is whatever the site already has
 * for the game: our free pulls where they cover the league, otherwise the line ESPN posts.
 * Research: claude/pregame-models.md.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  PregameMarketsPanel,
  type PregameNotes,
  type PregameSide,
} from "@/components/shared/PregameMarketsPanel";
import { pregameView, pregameViewByWin, type PregameLines } from "@/lib/shared/pregame";
import { LEAGUE_WIN } from "@/lib/shared/pregame-win";
import { loadPregameTables, type PregameLeague } from "@/lib/shared/pregame-tables";

export function PostedLinePregamePanel({
  league,
  lines,
  away,
  home,
  notes,
  source,
}: {
  league: PregameLeague;
  /** The game's posted line, home perspective; null when no book has posted one. */
  lines: PregameLines | null;
  away: PregameSide;
  home: PregameSide;
  notes: PregameNotes;
  source?: string;
}) {
  const tables = useQuery({
    queryKey: ["pregame-tables", league],
    queryFn: () => loadPregameTables(league),
    staleTime: Infinity,
  });
  const view = useMemo(() => {
    if (!tables.data || !lines) return null;
    return tables.data.marginKey === "winPct"
      ? pregameViewByWin(tables.data, lines)
      : pregameView(tables.data, lines, undefined, LEAGUE_WIN[league]);
  }, [tables.data, lines, league]);
  return (
    <PregameMarketsPanel
      view={view}
      loading={tables.isLoading}
      away={away}
      home={home}
      notes={notes}
      source={source}
    />
  );
}

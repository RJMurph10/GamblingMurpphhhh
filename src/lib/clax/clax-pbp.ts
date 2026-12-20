/**
 * College lacrosse play-by-play (ncaa.com's game center, saved by scripts/clax/pbp.mjs to props-site
 * clax/pbp/<year>/<game id>.json): 2022 onward, nearly every Division I game.
 */
import { useQuery } from "@tanstack/react-query";
import type { ClaxGame } from "./clax";

/** [period, clock left "MM:SS", side (1 home, 0 away, -1 neither), text, home score, away score]. */
export type ClaxPlay = [number, string, number, string, number | null, number | null];

const FILES = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/clax/pbp";

/** The first season with saved play-by-play (ncaa.com has none for lacrosse before 2022). */
export const CLAX_PBP_FIRST = 2022;

const seasonOfGame = (g: ClaxGame) => Number(g.date.slice(0, 4));

async function load(year: number, id: string): Promise<ClaxPlay[] | null> {
  try {
    const r = await fetch(`${FILES}/${year}/${encodeURIComponent(id)}.json`);
    if (!r.ok) return null;
    const j = (await r.json()) as { plays?: ClaxPlay[] };
    return j.plays?.length ? j.plays : null;
  } catch {
    return null;
  }
}

/** A finished game's plays, or null (older seasons, games the NCAA has no play-by-play for). */
export function useClaxPlays(game: ClaxGame | null | undefined): ClaxPlay[] | null {
  const year = game ? seasonOfGame(game) : 0;
  const enabled = Boolean(game && game.status === "final" && year >= CLAX_PBP_FIRST);
  const q = useQuery({
    queryKey: ["clax-pbp", year, game?.id],
    queryFn: () => load(year, game!.id),
    enabled,
    staleTime: Infinity,
  });
  return enabled ? (q.data ?? null) : null;
}

export interface ClaxGoal {
  period: number;
  clock: string;
  home: boolean;
  scorer: string;
  assist?: string;
  /** "MAN-UP", "EMPTY NET"… */
  tags: string[];
  homeScore: number;
  awayScore: number;
}

/** Every goal with its scorer, assist and the score after it. */
export function claxGoals(plays: ClaxPlay[]): ClaxGoal[] {
  const out: ClaxGoal[] = [];
  for (const [period, clock, side, text, hs, as] of plays) {
    const m = /^GOAL by \S+ (.+?)(?:,|$)/i.exec(text);
    if (!m || hs == null || as == null) continue;
    let scorer = m[1];
    const tags = [...scorer.matchAll(/\(([^)]+)\)/g)]
      .map((t) => t[1])
      .filter((t) => !/FIRST GOAL/i.test(t));
    scorer = scorer.replace(/\s*\([^)]*\)/g, "").trim();
    const assist = /Assist by ([^,]+?)(?:,|\.|$)/i.exec(text)?.[1]?.trim();
    out.push({
      period,
      clock,
      home: side === 1,
      scorer,
      assist,
      tags,
      homeScore: hs,
      awayScore: as,
    });
  }
  return out;
}

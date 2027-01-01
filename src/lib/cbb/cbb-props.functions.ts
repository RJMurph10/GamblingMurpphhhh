import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cached } from "@/lib/shared/espn-core.server";
import { nameMatch } from "@/lib/shared/best-lines";
import type { CbbModelUndersFile } from "./model-unders";
import type { BestSides } from "@/lib/shared/prop-history.server";

const RAW = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/cbb/props";

/** One game's board as scripts/cbb/build-cbb-props.mjs saves it. */
export interface CbbPropBoard {
  id: string;
  home: string;
  away: string;
  commence: string;
  at: string;
  /** [player, "home" | "away", market, line, over, under, opened] */
  props: [string, "home" | "away", string, number, number | null, number | null, number | null][];
  bk?: Record<string, string>;
  bp?: Record<string, BestSides>;
}

const etDay = (iso: string) => new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 10);

/**
 * The board for an ESPN game: same start (within 6 hours) and both schools' names matching, else the only
 * game that day with one school matching word for word (the pull spells some schools its own way, "St.
 * Peters"; a team plays once a day). `flipped` when the pull lists the teams the other way round.
 */
export function matchBoard(
  boards: CbbPropBoard[],
  home: string[],
  away: string[],
  when: string,
): { board: CbbPropBoard; flipped: boolean } | null {
  const t = Date.parse(when);
  const best = (pull: string, names: string[]) =>
    Math.max(0, ...names.map((n) => nameMatch(pull, n)));
  const near = boards.filter((b) => Math.abs(Date.parse(b.commence) - t) <= 6 * 3_600_000);
  let pick: { board: CbbPropBoard; flipped: boolean; score: number } | null = null;
  for (const b of near) {
    const straight = Math.min(best(b.home, home), best(b.away, away));
    const swapped = Math.min(best(b.home, away), best(b.away, home));
    const score = Math.max(straight, swapped);
    if (score >= 0.6 && (!pick || score > pick.score))
      pick = { board: b, flipped: swapped > straight, score };
  }
  if (pick) return { board: pick.board, flipped: pick.flipped };
  const one = near.flatMap((b) => {
    if (best(b.home, home) === 1 || best(b.away, away) === 1) return [{ board: b, flipped: false }];
    if (best(b.home, away) === 1 || best(b.away, home) === 1) return [{ board: b, flipped: true }];
    return [];
  });
  return one.length === 1 ? one[0] : null;
}

/** The projection model's tracked unders this season; null before its first run. */
export const getCbbModelUnders = createServerFn({ method: "GET" }).handler(
  async (): Promise<CbbModelUndersFile | null> => {
    const now = new Date();
    const y = now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0);
    const season = `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/cbb/model-unders-${season}.json`,
      );
      return res.ok ? ((await res.json()) as CbbModelUndersFile) : null;
    } catch {
      return null;
    }
  },
);

/** A men's college basketball game's player props (the morning pull's lines), or null when none. */
export const getCbbGameProps = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({
        when: z.string(),
        home: z.array(z.string()).max(4),
        away: z.array(z.string()).max(4),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const day = etDay(data.when);
    const boards = await cached(
      `cbb-props-${day}`,
      async () => {
        try {
          const res = await fetch(`${RAW}/${day}.json`);
          return res.ok ? ((await res.json()) as CbbPropBoard[]) : [];
        } catch {
          return [] as CbbPropBoard[];
        }
      },
      10 * 60_000,
    );
    return matchBoard(boards, data.home, data.away, data.when);
  });

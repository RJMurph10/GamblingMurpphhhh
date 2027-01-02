import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cached } from "@/lib/shared/espn-core.server";
import { SHOP_LEAGUES } from "@/lib/shared/best-lines";
import { monthOf, type PastFile, type PastGame } from "@/lib/shared/past-books";

/** A month's started games with the books that had the best price on each number (props-site best-lines/past-*.json). */
export const getPastBooks = createServerFn({ method: "GET" })
  .inputValidator((data) =>
    z
      .object({ league: z.enum(SHOP_LEAGUES), month: z.string().regex(/^\d{4}-\d{2}$/) })
      .parse(data),
  )
  .handler(async ({ data }): Promise<PastGame[]> => {
    const file = await cached(
      `past-books-${data.league}`,
      async (): Promise<PastFile | null> => {
        try {
          const res = await fetch(
            `https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/best-lines/past-${data.league}.json`,
            { signal: AbortSignal.timeout(8000) },
          );
          return res.ok ? ((await res.json()) as PastFile) : null;
        } catch {
          return null;
        }
      },
      20 * 60_000,
    );
    return monthOf(file, data.month);
  });

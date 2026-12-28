import { createServerFn } from "@tanstack/react-start";
import { cached } from "./espn-core.server";
import type { TopFile } from "./top-bets";

/** A year's saved top tens; null before the first save. */
export const getTopFile = createServerFn({ method: "GET" })
  .inputValidator((d: { year: string }) => ({ year: /^20\d\d$/.test(d.year) ? d.year : "2026" }))
  .handler(async ({ data }) =>
    cached(
      `top-bets-${data.year}`,
      async (): Promise<TopFile | null> => {
        try {
          const res = await fetch(
            `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/picks/top/${data.year}.json`,
          );
          return res.ok ? ((await res.json()) as TopFile) : null;
        } catch {
          return null;
        }
      },
      5 * 60_000,
    ),
  );

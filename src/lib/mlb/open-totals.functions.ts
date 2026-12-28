import { createServerFn } from "@tanstack/react-start";
import { cached } from "@/lib/shared/espn-core.server";
import type { TrackedTotals } from "./open-totals";

/** This season's tracked totals (props-site picks/mlb-totals/season-<year>.json); null before the first one. */
export const getTrackedTotals = createServerFn({ method: "GET" }).handler(async () =>
  cached(
    "mlb-tracked-totals",
    async (): Promise<TrackedTotals | null> => {
      const now = new Date();
      const year = now.getUTCMonth() < 2 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
      try {
        const res = await fetch(
          `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/picks/mlb-totals/season-${year}.json`,
        );
        return res.ok ? ((await res.json()) as TrackedTotals) : null;
      } catch {
        return null;
      }
    },
    10 * 60_000,
  ),
);

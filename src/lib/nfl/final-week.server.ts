/** Server-only: the week 18 check (scripts/nfl/final-week.mjs, hourly): who has anything to play for, and who's resting. */
import type { FinalWeekFile } from "@/lib/nfl/final-week";
import { SEASON } from "@/lib/shared/espn-core.server";

const TTL_MS = 10 * 60_000;
let cache: { at: number; file: FinalWeekFile | null } | null = null;

/** This season's file; null before the last two weeks (or if GitHub can't be reached and nothing is kept). */
export async function fetchFinalWeek(): Promise<FinalWeekFile | null> {
  // the file exists from week 17 on: late December to the end of the season
  const month = new Date().getUTCMonth();
  if (month > 1 && month < 11) return null;
  if (cache && Date.now() - cache.at < TTL_MS) return cache.file;
  let file = cache?.file ?? null;
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/nfl/final-week-${SEASON}.json`,
      { signal: AbortSignal.timeout(5_000) },
    );
    if (res.ok) file = (await res.json()) as FinalWeekFile;
  } catch {
    // keep the last one
  }
  cache = { at: Date.now(), file };
  return file;
}

/** ESPN event id → which side is resting. */
export function restingSides(file: FinalWeekFile | null): Map<string, "home" | "away" | "both"> {
  const out = new Map<string, "home" | "away" | "both">();
  for (const t of Object.values(file?.teams ?? {})) {
    if (!t.resting || !t.espnId) continue;
    out.set(t.espnId, out.has(t.espnId) ? "both" : t.home ? "home" : "away");
  }
  return out;
}

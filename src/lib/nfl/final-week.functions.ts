import { createServerFn } from "@tanstack/react-start";
import type { FinalWeekFile } from "./final-week";
import { fetchFinalWeek } from "./final-week.server";

/** The week 18 check: who has anything to play for, and who's resting. */
export const getFinalWeek = createServerFn({ method: "GET" }).handler(
  (): Promise<FinalWeekFile | null> => fetchFinalWeek(),
);

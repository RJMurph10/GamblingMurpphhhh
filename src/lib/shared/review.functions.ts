import { createServerFn } from "@tanstack/react-start";
import type { ReviewReport } from "./review";
import type { LiveFile } from "./live-check";
import type { LiveRecords } from "./star-tiers";

const file = async (name: string) => {
  const res = await fetch(
    `https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/review/${name}.json`,
    { signal: AbortSignal.timeout(5000) },
  );
  return res.ok ? await res.json() : null;
};

/** The daily win and loss review; null until its first run. */
export const getReview = createServerFn({ method: "GET" }).handler(
  async (): Promise<ReviewReport | null> => {
    try {
      return (await file("report")) as ReviewReport | null;
    } catch {
      return null;
    }
  },
);

/** Each rule's live record, for stars lost on live results. */
export const getLiveRecords = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveRecords | null> => {
    try {
      return ((await file("live")) as LiveFile | null)?.rules ?? null;
    } catch {
      return null;
    }
  },
);

/** The whole file: records, line moves and what shopping for the best price is worth (the Live record page). */
export const getLiveFile = createServerFn({ method: "GET" }).handler(
  async (): Promise<LiveFile | null> => {
    try {
      return (await file("live")) as LiveFile | null;
    } catch {
      return null;
    }
  },
);

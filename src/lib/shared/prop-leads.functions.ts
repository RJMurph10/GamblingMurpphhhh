import { createServerFn } from "@tanstack/react-start";
import type { LeadsFile } from "./prop-leads";
import { atScheduledStart } from "./snapshots.server";

/** The tracked prop leads' picks and results; null until the first run is published. */
export const getPropLeads = createServerFn({ method: "GET" }).handler(
  async (): Promise<LeadsFile | null> => {
    try {
      const res = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/leads/props.json",
      );
      if (!res.ok) return null;
      const file = (await res.json()) as LeadsFile;
      // rescheduled games at their new times
      const picks = await Promise.all(
        (["nfl", "nba", "mlb"] as const).map((l) =>
          atScheduledStart(
            l,
            file.picks.filter((p) => p.league === l),
          ),
        ),
      );
      return { ...file, picks: picks.flat() };
    } catch {
      return null;
    }
  },
);

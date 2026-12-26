import { createServerFn } from "@tanstack/react-start";
import type { LeadsFile } from "./prop-leads";

/** The tracked prop leads' picks and results; null until the first run is published. */
export const getPropLeads = createServerFn({ method: "GET" }).handler(
  async (): Promise<LeadsFile | null> => {
    try {
      const res = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/leads/props.json",
      );
      return res.ok ? ((await res.json()) as LeadsFile) : null;
    } catch {
      return null;
    }
  },
);

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { ModelPropsFile } from "./model-props";

/** A league's model props: picks and results; null until the first run is published. */
export const getModelProps = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ league: z.enum(["nba", "nhl"]) }).parse(data))
  .handler(async ({ data }): Promise<ModelPropsFile | null> => {
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/${data.league}/model-props.json`,
      );
      if (!res.ok) return null;
      const file = (await res.json()) as ModelPropsFile;
      if (data.league !== "nba") return file;
      // the best sportsbook for each upcoming pick, from the morning pull (scripts/line-history/nba-reb-slate.mjs)
      const best = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/nba/prop-best.json",
      )
        .then((r) => (r.ok ? (r.json() as Promise<{ best?: ModelPropsFile["best"] }>) : null))
        .catch(() => null);
      return best?.best ? { ...file, best: best.best } : file;
    } catch {
      return null;
    }
  });

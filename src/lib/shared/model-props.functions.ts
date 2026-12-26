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
      return res.ok ? ((await res.json()) as ModelPropsFile) : null;
    } catch {
      return null;
    }
  });

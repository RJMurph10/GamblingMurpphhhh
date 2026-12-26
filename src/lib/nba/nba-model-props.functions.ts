import { createServerFn } from "@tanstack/react-start";
import type { ModelPropsFile } from "./nba-model-props";

/** The NBA model props' picks and results; null until the first run is published. */
export const getNbaModelProps = createServerFn({ method: "GET" }).handler(
  async (): Promise<ModelPropsFile | null> => {
    try {
      const res = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/nba/model-props.json",
      );
      return res.ok ? ((await res.json()) as ModelPropsFile) : null;
    } catch {
      return null;
    }
  },
);

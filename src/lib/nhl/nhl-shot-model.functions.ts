import { createServerFn } from "@tanstack/react-start";

export interface ShotForecast {
  id: string;
  day: string;
  start: string;
  home: string;
  away: string;
  /** Home win chance. */
  win: number;
  plain: number;
  goals: number;
  played: number;
  playoff: boolean;
}
export interface ShotModelFile {
  updated: string;
  /** Last day of games it has learned from. */
  through: string;
  games: ShotForecast[];
}

/** The shot-quality model's next few days (scripts/model-props/nhl_games.py, hourly); null until it has run. */
export const getShotModel = createServerFn({ method: "GET" }).handler(
  async (): Promise<ShotModelFile | null> => {
    try {
      const res = await fetch(
        "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/nhl/shot-model.json",
      );
      return res.ok ? ((await res.json()) as ShotModelFile) : null;
    } catch {
      return null;
    }
  },
);

/** The week 18 check's file (scripts/nfl/final-week.mjs) and how its teams read. */

export interface FinalWeekTeam {
  espnId: string | null;
  opp: string | null;
  home: boolean;
  /** Seeds it can still get, best first; 0 = misses the playoffs. */
  seeds: number[];
  /** Before week 17 is done: its chance of having nothing / only a small seed change to play for. */
  nothing?: number;
  small?: number;
  /** Once only week 18 is left. */
  ifWin?: number[];
  ifLose?: number[];
  stakes?: "none" | "small" | "real";
  /** Its own spread now and what this season's spreads say it should be (negative = favored). */
  line?: number | null;
  should?: number;
  /** Points worse (-) or better (+) than it should be. */
  move?: number | null;
  /** Its usual quarterback, and the one the books or the depth chart name. */
  qb?: string | null;
  named?: string | null;
  resting?: boolean;
  why?: "line" | "quarterback" | "line and quarterback" | null;
}

export interface FinalWeekFile {
  updatedAt: string;
  season: number;
  week: number;
  /** Every earlier week is finished, so what each team can still get is exact. */
  settled: boolean;
  teams: Record<string, FinalWeekTeam>;
}

/** "1", "2 to 4", "5 to 7 or out". */
export function seedText(seeds: number[]): string {
  const inn = seeds.filter((s) => s > 0);
  if (!inn.length) return "Out";
  const lo = Math.min(...inn);
  const hi = Math.max(...inn);
  const gaps = hi - lo + 1 !== inn.length;
  const list =
    lo === hi
      ? `${lo}`
      : gaps
        ? inn.join(", ")
        : hi === lo + 1
          ? `${lo} or ${hi}`
          : `${lo} to ${hi}`;
  return seeds.includes(0) ? `${list} or out` : list;
}

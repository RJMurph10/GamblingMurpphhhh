/**
 * ★ NFL QB passing-yards overs: built by scripts/nfl/qb_stars.py (GitHub Actions, daily in season) into
 * props-site/nfl/qb-stars-<season>.json. ★ = the QB model's median projection is 12%+ above DraftKings' line
 * (8%+ until December 26, 2026).
 * Research (research/props/nfl_qb_bets.py), single book at the opening line: 2024 85-50 (+7.4%), 2025 45-37
 * (+2.2%), and 28-15 in 2026 weeks 1–9, which the rule had never seen.
 */
export const QB_STAR_EDGE = 0.12;
/** The bar until December 26, 2026. Picks between the two went 87-85 (-14.2u) since 2024, down in every band. */
export const OLD_QB_STAR_EDGE = 0.08;
export const QB_EDGE_FROM = "2026-12-27";

/** [date, game, player, team, opening line, over price, projection, passing yards, result] */
export type QbStarPick = [
  string,
  string,
  string,
  string,
  number,
  number | null,
  number,
  number,
  "win" | "loss" | "push",
];
/** [date, game, player, team, line, over price, projection, edge, earlier NFL starts (newer builds)] */
export type QbStarUpcoming = [
  string,
  string,
  string,
  string,
  number,
  number | null,
  number,
  number,
  number?,
];

export interface QbStarsFile {
  season: number;
  updated: string;
  /** minStarts: no ★ on a QB with fewer earlier NFL starts (his first start). */
  rule: { edge: number; minStarts?: number; stat: string; side: string };
  /** wins, losses, pushes, units (1u at the listed price, −110 when ESPN shows none) */
  record: [number, number, number, number];
  picks: QbStarPick[];
  upcoming: QbStarUpcoming[];
}

/** Was this projection a ★ on its game's date? Earlier picks keep the bar they were posted under. */
export const isQbStar = (date: string, edge: number) =>
  edge >= (date < QB_EDGE_FROM ? OLD_QB_STAR_EDGE : QB_STAR_EDGE);

/** The file with picks since the change held to the new bar (the job still saves everything over 8%). */
export function withQbBar(f: QbStarsFile): QbStarsFile {
  const picks = f.picks.filter((p) => isQbStar(p[0], p[6] / p[4] - 1));
  if (picks.length === f.picks.length) return f;
  const record: QbStarsFile["record"] = [0, 0, 0, 0];
  for (const p of picks) {
    if (p[8] === "push") record[2] += 1;
    else if (p[8] === "loss") {
      record[1] += 1;
      record[3] -= 1;
    } else {
      const price = p[5] ?? -110;
      record[0] += 1;
      record[3] += price > 0 ? price / 100 : 100 / -price;
    }
  }
  record[3] = Math.round(record[3] * 100) / 100;
  return { ...f, picks, record };
}

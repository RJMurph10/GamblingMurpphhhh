/**
 * Shared pieces of the pregame models on the Markets tab (NFL: src/lib/nfl/pregame-model.ts, NBA:
 * src/lib/nba/pregame-model.ts): the no-vig win chance, the outcome tables (every final margin /
 * total by line), and the view the panel draws.
 *
 * Pure functions (browser- and server-safe), no network.
 */

/** One game's current lines (or our projection), home perspective. */
export interface PregameLines {
  /** Points the HOME team is favored by (negative = home is the underdog). */
  homeFavoredBy: number | null;
  total: number | null;
  homeMoneyline: number | null;
  awayMoneyline: number | null;
  /** The home win chance when already worked out across books (otherwise from the two moneylines). */
  homeWin?: number | null;
}

const implied = (ml: number) => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

/** The home team's no-vig win chance from both moneylines (null without both). */
export function noVigHome(homeMl: number | null, awayMl: number | null): number | null {
  if (homeMl == null || awayMl == null) return null;
  const h = implied(homeMl);
  const a = implied(awayMl);
  return h / (h + a);
}

/** The outcome tables' file shape. */
export interface OutcomeTables {
  seasons: (number | string)[];
  games: number;
  margin: { lines: number[]; rows: number[][] };
  total: { lines: number[]; rows: number[][] };
}

export interface Outcome {
  /** Home margin (margin table) or total points. */
  value: number;
  p: number;
}

/** Every final home margin / total and its chance, for a spread (home favored by) or total line. */
export function outcomes(tables: OutcomeTables, kind: "margin" | "total", line: number): Outcome[] {
  const t = tables[kind];
  // nearest tabulated line (half points); beyond the table, the end row moved by the difference
  let i = 0;
  for (let j = 1; j < t.lines.length; j++) {
    if (Math.abs(t.lines[j] - line) < Math.abs(t.lines[i] - line)) i = j;
  }
  const shift = Math.round(line - t.lines[i]);
  const [lo, ...ps] = t.rows[i];
  return ps.map((p, k) => ({ value: lo + k + shift, p }));
}

/**
 * Sets the two sides of the posted line to the same chance by tilting the whole distribution gently
 * toward the shorter side (each chance × e^(θ·(outcome − line)), renormalized), so the shape stays
 * smooth and key numbers stay where they are. Left alone, the tables lean 52/48 at some lines (e.g.
 * against −6.5 NFL favorites), and on NFL 2010-2026 that lean did worse than a flat 50/50 (log loss
 * 0.6942 vs 0.6931): the market prices the posted line. Alternate lines stay as calibrated as before,
 * and win chances from the spread improve (0.6087 vs 0.6098).
 */
export function balance(rows: Outcome[], line: number): Outcome[] {
  const tilted = (theta: number) => {
    const w = rows.map((r) => r.p * Math.exp(theta * (r.value - line)));
    const sum = w.reduce((a, b) => a + b, 0);
    return rows.map((r, i) => ({ value: r.value, p: w[i] / sum }));
  };
  const s0 = split(rows, line);
  if (!s0.above || !s0.below) return rows;
  let lo = -1;
  let hi = 1;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const s = split(tilted(mid), line);
    if (s.above > s.below) hi = mid;
    else lo = mid;
  }
  return tilted((lo + hi) / 2);
}

/** Chance the outcome lands above, on, and below a line. */
export function split(rows: Outcome[], line: number) {
  let above = 0;
  let on = 0;
  let below = 0;
  for (const r of rows) {
    if (r.value > line) above += r.p;
    else if (r.value < line) below += r.p;
    else on += r.p;
  }
  return { above, on, below };
}

export interface PregameView {
  /** "posted": nflverse's current line; "projected": no line yet, our projection. */
  source: "posted" | "projected";
  homeFavoredBy: number | null;
  total: number | null;
  homeMoneyline: number | null;
  awayMoneyline: number | null;
  /** Home win chance, ties excluded (a tie is under half a percent). */
  homeWin: number | null;
  /** "moneyline" when it comes from the no-vig price, "spread" when from the margin table. */
  winFrom: "moneyline" | "spread" | null;
  margins: Outcome[];
  totals: Outcome[];
}

/** Everything the Markets tab shows for one upcoming game. */
export function pregameView(
  tables: OutcomeTables,
  posted: PregameLines | undefined,
  projected: { homeFavoredBy: number; total: number } | undefined,
): PregameView | null {
  const hasPosted = posted && (posted.homeFavoredBy != null || posted.total != null);
  const source = hasPosted ? "posted" : projected ? "projected" : null;
  if (!source) return null;
  const spread = hasPosted ? (posted!.homeFavoredBy ?? null) : projected!.homeFavoredBy;
  const total = hasPosted ? (posted!.total ?? null) : projected!.total;
  const margins = spread != null ? balance(outcomes(tables, "margin", spread), spread) : [];
  const totals = total != null ? balance(outcomes(tables, "total", total), total) : [];
  const nv = hasPosted
    ? (posted!.homeWin ?? noVigHome(posted!.homeMoneyline, posted!.awayMoneyline))
    : null;
  let homeWin: number | null = nv;
  let winFrom: PregameView["winFrom"] = nv != null ? "moneyline" : null;
  if (homeWin == null && margins.length) {
    const s = split(margins, 0);
    homeWin = s.above / (s.above + s.below);
    winFrom = "spread";
  }
  return {
    source,
    homeFavoredBy: spread,
    total,
    homeMoneyline: hasPosted ? posted!.homeMoneyline : null,
    awayMoneyline: hasPosted ? posted!.awayMoneyline : null,
    homeWin,
    winFrom,
    margins,
    totals,
  };
}

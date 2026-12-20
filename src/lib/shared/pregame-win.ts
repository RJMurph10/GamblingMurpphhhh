/**
 * Each league's pregame win-chance formula, fitted on past closing lines and results and tested season
 * by season against ESPN's Matchup Predictor (claude/pregame-models.md). `sp` = points the home team is
 * favored by.
 * - Men's college basketball: the no-vig moneyline, stretched a little (the market is slightly
 *   underconfident): 0.525 log loss vs ESPN's 0.539 on 11,172 games, better in 2/2 seasons.
 * - Women's college basketball: a curve on the spread (0.467 vs ESPN 0.462 on 1,777 games; ESPN is
 *   slightly better here, on thin women's markets).
 * - College football: a curve on the spread (0.524 vs ESPN 0.533 on 2,998 games, better in 4/4 seasons);
 *   the moneyline did worse than the spread.
 * - NHL: the no-vig moneyline (ESPN has no NHL predictor).
 */
import { noVigHome, type PregameLines } from "./pregame";
import type { PregameLeague } from "./pregame-tables";

const sig = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));

type Win = { p: number; from: "moneyline" | "spread" } | null;

const market = (l: PregameLines, a: number, b: number): Win => {
  const nv = l.homeWin ?? noVigHome(l.homeMoneyline, l.awayMoneyline);
  return nv == null ? null : { p: sig(a + b * logit(nv)), from: "moneyline" };
};
const spread = (l: PregameLines, a: number, b: number): Win =>
  l.homeFavoredBy == null ? null : { p: sig(a + (b * l.homeFavoredBy) / 10), from: "spread" };

export const LEAGUE_WIN: Partial<Record<PregameLeague, (l: PregameLines) => Win>> = {
  cbb: (l) => market(l, 0.014, 1.124) ?? spread(l, 0.016, 1.568),
  wcbb: (l) => spread(l, -0.011, 1.478) ?? market(l, -0.006, 1.016),
  cfb: (l) => spread(l, -0.002, 1.184) ?? market(l, 0, 1),
  nhl: (l) => market(l, 0, 1),
  clax: (l) => market(l, 0, 1),
};

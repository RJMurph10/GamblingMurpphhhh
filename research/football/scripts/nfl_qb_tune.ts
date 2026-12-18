/**
 * NFL QB adjustment tuning (Dec 18, 2026): replays the site's model (pastSeasonRuns) on nflverse
 * 2012–2026 under QB setting variants and scores each season:
 *  - err: mean |model margin − actual margin| (the model's own ratings-only line, QB adjustment in)
 *  - ATS: the model's spread pick at the closing line, all games and games with a QB change
 * Run: tsx --tsconfig tsconfig.json research/football/scripts/nfl_qb_tune.ts
 */
import {
  parseGamesCsv,
  parseTeamWeekCsv,
  type PassingByTeamWeek,
} from "@/lib/nfl/nfl-history.server";
import { pastSeasonRuns } from "@/lib/nfl/model-history";
import { QB_SETTINGS } from "@/lib/nfl/qb-ratings";
import { gameScore } from "@/data/shared/games";

const GAMES = "https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv";
const TEAM = (y: number) =>
  `https://github.com/nflverse/nflverse-data/releases/download/stats_team/stats_team_week_${y}.csv`;
const FIRST = 2012;
const LAST = 2026;
const W = 100 / 110;

const ONLY = process.env.ONLY?.split(",");
const VARIANTS: Record<string, Partial<Record<keyof typeof QB_SETTINGS, number>>> = {
  current: {},
  "regular=last4": { usualLastGames: 4 },
  "last4+settled3": { usualLastGames: 4, settledStarts: 3 },
  "last4+settled2": { usualLastGames: 4, settledStarts: 2 },
  "last4+settled3 ppe25": { usualLastGames: 4, settledStarts: 3, pointsPerEpa: 25 },
  "last4+settled3 ppe35": { usualLastGames: 4, settledStarts: 3, pointsPerEpa: 35 },
  "last4+settled3 prior6": { usualLastGames: 4, settledStarts: 3, priorStarts: 6 },
  "last4+settled3 prior20": { usualLastGames: 4, settledStarts: 3, priorStarts: 20 },
  "last4+settled3 max5": { usualLastGames: 4, settledStarts: 3, maxAdjustment: 5 },
  "no QB": { pointsPerEpa: 0 },
};

(async () => {
  const passing: PassingByTeamWeek = new Map();
  for (let y = FIRST; y <= LAST; y++) {
    const r = await fetch(TEAM(y));
    if (r.ok) parseTeamWeekCsv(await r.text(), passing);
  }
  const csv = await (await fetch(GAMES)).text();
  const { games } = parseGamesCsv(csv, FIRST, LAST, passing, {});
  const base = { ...QB_SETTINGS };
  for (const [name, v] of Object.entries(VARIANTS)) {
    if (ONLY && !ONLY.includes(name)) continue;
    Object.assign(QB_SETTINGS as Record<string, number>, base, v);
    const runs = pastSeasonRuns([...games], {});
    const era: Record<
      string,
      {
        e: number;
        n: number;
        w: number;
        l: number;
        cw: number;
        cl: number;
        nc: number;
        ce: number;
        aw?: number;
        al?: number;
      }
    > = {};
    for (const r of runs) {
      const k =
        r.season <= 2017
          ? "2013-17"
          : r.season <= 2021
            ? "2018-21"
            : r.season <= 2025
              ? "2022-25"
              : "2026";
      const a = (era[k] ??= { e: 0, n: 0, w: 0, l: 0, cw: 0, cl: 0, nc: 0, ce: 0 });
      for (const row of r.rows) {
        if (row.game.status !== "final" || !row.modelPrediction) continue;
        const s = gameScore(row.game);
        const err = Math.abs(-row.modelPrediction.homeLine - (s.home - s.away));
        const change = Boolean(row.qb?.home?.change || row.qb?.away?.change);
        a.e += err;
        a.n++;
        if (change) {
          a.ce += err;
          a.nc++;
        }
        // QB-change angle: a 2+ pt starter change → the side the adjustment favors, at the close
        const m = row.qb?.margin ?? 0;
        if (change && Math.abs(m) >= 2 && row.marketHomeLine !== null) {
          const homeCover = s.home - s.away + row.marketHomeLine;
          const d = m > 0 ? homeCover : -homeCover;
          if (d > 0) a.aw = (a.aw ?? 0) + 1;
          else if (d < 0) a.al = (a.al ?? 0) + 1;
        }
        const pick = row.predictions.find((p) => p.market === "spread");
        if (pick?.result === "win") (a.w++, change && a.cw++);
        else if (pick?.result === "loss") (a.l++, change && a.cl++);
      }
    }
    const out = Object.entries(era)
      .sort()
      .map(
        ([k, a]) =>
          `${k} err ${(a.e / a.n).toFixed(3)} ATS ${a.w}-${a.l} ${((100 * a.w) / (a.w + a.l)).toFixed(1)}% | QB-change err ${(a.ce / Math.max(1, a.nc)).toFixed(2)} ATS ${a.cw}-${a.cl} | angle ${a.aw ?? 0}-${a.al ?? 0}`,
      );
    console.log(`\n${name}\n  ${out.join("\n  ")}`);
  }
})();

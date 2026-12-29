/**
 * The WNBA totals model (December 28, 2026; research/wnba/open_model). Each team's scoring and pace, attack and
 * defense, are nudged after every game; so is what closing totals have said about each team. A regression fitted on
 * every season since 2018 turns those, and who played yesterday, into a total. 1.5+ points off the OPENING total is
 * the ★ bet: 2024-2026, each season from weights fitted on the ones before it. Nothing is left by the close.
 *
 * Ratings carry over from season to season, so each season starts from a saved state (src/data/wnba/total-start.json).
 */
import START from "@/data/wnba/total-start.json";
import { etDayKey, hasScore, type WnbaGame } from "./wnba";

/** Team → [attack, defense, pace for, pace against, market total]. */
type TeamState = [number, number, number, number, number];
export interface TotalsState {
  /** League scoring per 100 possessions, home edge in it, pace, home edge in pace, closing total. */
  level: [number, number, number, number, number];
  teams: Record<string, TeamState>;
}
export interface SeasonStart extends TotalsState {
  /** [constant, scoring, pace, points, market, home played yesterday, visitor played yesterday] */
  weights: number[];
}

const STEP = { eff: 0.05, pace: 0.07, market: 0.12, level: 0.004, home: 0.002, marketLevel: 0.02 };
/** Kept over the winter. */
const KEEP = { eff: 0.55, pace: 0.6, market: 0.4 };
/** Games both teams need this season. */
const MIN_GAMES = 3;

/** The latest saved start for a season; none before the first one. */
export function startOf(season: number): SeasonStart | null {
  const all = START as unknown as Record<string, SeasonStart>;
  const y = Object.keys(all)
    .map(Number)
    .filter((s) => s <= season)
    .sort((a, b) => b - a)[0];
  return y ? all[y] : null;
}

export class TotalsWalk {
  level: TotalsState["level"];
  teams = new Map<string, TeamState>();
  private played = new Map<string, number>();
  private last = new Map<string, string>();

  constructor(state?: TotalsState) {
    this.level = state ? [...state.level] : [100, 0, 80, 0, 163];
    for (const [id, t] of Object.entries(state?.teams ?? {}))
      this.teams.set(id, [
        t[0] * KEEP.eff,
        t[1] * KEEP.eff,
        t[2] * KEEP.pace,
        t[3] * KEEP.pace,
        t[4] * KEEP.market,
      ]);
  }

  private team(id: string): TeamState {
    let t = this.teams.get(id);
    if (!t) this.teams.set(id, (t = [0, 0, 0, 0, 0]));
    return t;
  }

  /** What's known before a game: the regression's inputs, and whether both teams have played enough. */
  features(homeId: string, awayId: string, day: string) {
    const h = this.team(homeId);
    const a = this.team(awayId);
    const [eff, , pace, , market] = this.level;
    const s = 2 * eff + h[0] + a[1] + a[0] + h[1];
    const p = 2 * pace + h[2] + a[3] + a[2] + h[3];
    const yesterday = (id: string) => {
      const l = this.last.get(id);
      return l && (Date.parse(day) - Date.parse(l)) / 86_400_000 === 1 ? 1 : 0;
    };
    return {
      x: [1, s, p, (s * p) / 200, market + h[4] + a[4], yesterday(homeId), yesterday(awayId)],
      ready: Math.min(this.played.get(homeId) ?? 0, this.played.get(awayId) ?? 0) >= MIN_GAMES,
    };
  }

  /** Learns one day's finished games, each judged against what was expected that morning. */
  addDay(games: WnbaGame[]) {
    const morning = games.map((g) => {
      const h = this.team(g.home.team.id);
      const a = this.team(g.away.team.id);
      const [eff, effHome, pace, paceHome, market] = this.level;
      return {
        g,
        h,
        a,
        eff: [eff + effHome + h[0] + a[1], eff - effHome + a[0] + h[1]],
        pace: [pace + paceHome + h[2] + a[3], pace - paceHome + a[2] + h[3]],
        market: market + h[4] + a[4],
      };
    });
    for (const m of morning) {
      const poss = m.g.possessions;
      if (poss && poss >= 55 && poss <= 110) {
        const scored = [m.g.home.score as number, m.g.away.score as number];
        for (const [i, o, d, sign] of [
          [0, m.h, m.a, 1],
          [1, m.a, m.h, -1],
        ] as const) {
          const e = (100 * scored[i]) / poss - m.eff[i];
          const p = poss - m.pace[i];
          o[0] += STEP.eff * e;
          d[1] += STEP.eff * e;
          o[2] += STEP.pace * p;
          d[3] += STEP.pace * p;
          this.level[0] += STEP.level * e;
          this.level[1] += STEP.home * sign * e;
          this.level[2] += STEP.level * p;
          this.level[3] += STEP.home * sign * p;
        }
      }
      const close = m.g.odds?.total;
      if (close != null) {
        const e = close - m.market;
        m.h[4] += STEP.market * e;
        m.a[4] += STEP.market * e;
        this.level[4] += STEP.marketLevel * e;
      }
      const day = etDayKey(m.g.date);
      for (const id of [m.g.home.team.id, m.g.away.team.id]) {
        this.played.set(id, (this.played.get(id) ?? 0) + 1);
        this.last.set(id, day);
      }
    }
  }

  state(): TotalsState {
    return { level: [...this.level], teams: Object.fromEntries(this.teams) };
  }
}

/** Runs a season: `see` gets each game's inputs from the days before it. Unfinished games come last. */
export function walkTotals(
  games: WnbaGame[],
  walk: TotalsWalk,
  see: (g: WnbaGame, f: ReturnType<TotalsWalk["features"]>) => void,
) {
  const at = (g: WnbaGame) =>
    see(g, walk.features(g.home.team.id, g.away.team.id, etDayKey(g.date)));
  const byDay = new Map<string, WnbaGame[]>();
  const open: WnbaGame[] = [];
  for (const g of games) {
    if (g.status === "postponed") continue;
    if (g.status !== "final" || !hasScore(g)) open.push(g);
    else {
      const day = etDayKey(g.date);
      byDay.set(day, [...(byDay.get(day) ?? []), g]);
    }
  }
  for (const day of [...byDay.keys()].sort()) {
    const list = byDay.get(day)!;
    list.forEach(at);
    walk.addDay(list);
  }
  open.forEach(at);
}

/** Every game's projected total by id; games it can't judge yet (a team with fewer than three games) are left out. */
export function projectTotals(games: WnbaGame[], season: number): Map<string, number> {
  const out = new Map<string, number>();
  const start = startOf(season);
  if (!start) return out;
  walkTotals(games, new TotalsWalk(start), (g, f) => {
    if (f.ready)
      out.set(
        g.id,
        f.x.reduce((t, v, i) => t + v * start.weights[i], 0),
      );
  });
  return out;
}

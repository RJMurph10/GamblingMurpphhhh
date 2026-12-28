/**
 * NBA and men's college picks at the number that could be bet when they were posted. The models look for games
 * far off the opening line, but the opener is often gone before a pick goes out: 29 NBA ★ totals this season were 20-9 at
 * the opener and 16-13 at the number still there (research/roi/bettable_lines.md). A logged pick is graded at its
 * logged number. A finished game that was never logged counts at the usual distance from the opener (SLIP).
 */
import type { LivePick } from "./live-results";

type Result = "win" | "loss" | "push";
interface Side {
  pick: string;
  line: number;
  result: Result | null;
  clv?: number | null;
}
interface Row {
  game: {
    id: string;
    status: string;
    away: { team: { abbr: string }; score: number | null };
    home: { team: { abbr: string }; score: number | null };
    odds?: { spread?: number | null; total?: number | null } | null;
  };
  spread: Side | null;
  total: Side | null;
  best?: (Side & { rule: string }) | null;
}

const grade = (v: number): Result => (v > 0 ? "win" : v < 0 ? "loss" : "push");
const round = (n: number) => Math.round(n * 10) / 10;

/** Points a total usually moved past the opener before a pick went out. The calendar's past years use the same. */
const SLIP: Partial<Record<string, number>> = { nba: 3, cbb: 0.5 };

export function atPosted<R extends Row>(
  rows: R[],
  picks: LivePick[] | null | undefined,
  league?: string,
): R[] {
  if (!picks?.length) return rows;
  const slip = (league && SLIP[league]) || 0;
  const log = new Map(picks.map((p) => [p.id, p]));
  return rows.map((r) => {
    const g = r.game;
    const t = log.get(`${g.id}-total`);
    const s = log.get(`${g.id}-spread`);
    const done = g.status === "final" && g.away.score !== null && g.home.score !== null;
    const late = done && !t ? slip : 0;
    if (!t && !s && !late) return r;
    const sum = (g.away.score ?? 0) + (g.home.score ?? 0);
    const margin = (g.home.score ?? 0) - (g.away.score ?? 0);
    const total = <T extends Side>(x: T | null | undefined): T | null | undefined => {
      if (!x) return x;
      const dir = x.pick === "over" ? 1 : -1;
      if (!t && !late) return x;
      if (t && (!t.pick.toLowerCase().startsWith(x.pick) || t.line === x.line)) return x;
      const line = t ? t.line : x.line + dir * late;
      const close = g.odds?.total;
      return {
        ...x,
        line,
        result: done ? grade((sum - line) * dir) : x.result,
        clv: close == null ? (x.clv ?? null) : round((close - line) * dir),
      };
    };
    const spread = <T extends Side>(x: T | null): T | null => {
      if (!x || !s || s.line === x.line) return x;
      const home = x.pick === "home";
      if (s.pick.split(" ")[0] !== (home ? g.home : g.away).team.abbr) return x;
      const dir = home ? 1 : -1;
      const close = g.odds?.spread;
      return {
        ...x,
        line: s.line,
        result: done ? grade((margin + s.line) * dir) : x.result,
        clv: close == null ? (x.clv ?? null) : round((s.line - close) * dir),
      };
    };
    return {
      ...r,
      total: total(r.total),
      spread: spread(r.spread),
      // the conference unders aren't graded at the opener
      ...(r.best && r.best.rule === "edge" ? { best: total(r.best) } : {}),
    } as R;
  });
}

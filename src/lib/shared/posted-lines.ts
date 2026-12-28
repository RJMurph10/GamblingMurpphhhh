/**
 * NBA and men's college picks at the number that could be bet when they were posted. The models look for games
 * far off the opening line, but the opener is often gone before a pick goes out: 29 NBA ★ totals this season were 20-9 at
 * the opener and 16-13 at the number still there (research/roi/bettable_lines.md). A logged pick is graded at its
 * logged number; games from before the log, or never logged, stay at the opener.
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

export function atPosted<R extends Row>(rows: R[], picks: LivePick[] | null | undefined): R[] {
  if (!picks?.length) return rows;
  const log = new Map(picks.map((p) => [p.id, p]));
  return rows.map((r) => {
    const g = r.game;
    const t = log.get(`${g.id}-total`);
    const s = log.get(`${g.id}-spread`);
    if (!t && !s) return r;
    const done = g.status === "final" && g.away.score !== null && g.home.score !== null;
    const sum = (g.away.score ?? 0) + (g.home.score ?? 0);
    const margin = (g.home.score ?? 0) - (g.away.score ?? 0);
    const total = <T extends Side>(x: T | null | undefined): T | null | undefined => {
      if (!x || !t || !t.pick.toLowerCase().startsWith(x.pick) || t.line === x.line) return x;
      const dir = x.pick === "over" ? 1 : -1;
      const close = g.odds?.total;
      return {
        ...x,
        line: t.line,
        result: done ? grade((sum - t.line) * dir) : x.result,
        clv: close == null ? (x.clv ?? null) : round((close - t.line) * dir),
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

/**
 * The totals to look for before the books post them. The model's number is known the night before, so the bet is too:
 * over at this number or lower, under at that one or higher, at any book. Openers move within minutes
 * (research/roi/bettable_lines.md), and this is the only way to be there first.
 */
export interface Target {
  id: string;
  when: string;
  away: string;
  home: string;
  /** Our total. */
  model: number;
  /** Null: this sport only has an under rule. */
  over: number | null;
  under: number;
  /** The total on the board now, once there is one. */
  now: number | null;
}

/** Over at `over` or lower, under at `under` or higher: `edge` points off our number, to the half point. */
export const targetsOf = (model: number, edge: number) => ({
  over: Math.floor((model - edge) * 2) / 2,
  under: Math.ceil((model + edge) * 2) / 2,
});

interface RowLike {
  game: {
    id: string;
    date: string;
    status: string;
    away: { team: { abbr: string } };
    home: { team: { abbr: string } };
    odds?: { total?: number | null } | null;
  };
  pred: { total: number };
}

/** Games in the next `hours`, the ones without a total first. `edgeOf` null: no ★ rule for that game. */
export function targetRows<R extends RowLike>(
  rows: R[],
  edgeOf: (r: R) => number | null,
  now: number,
  hours = 48,
): Target[] {
  return rows
    .flatMap((r): Target[] => {
      const t = Date.parse(r.game.date);
      const edge = edgeOf(r);
      if (r.game.status !== "scheduled" || t < now || t - now > hours * 3_600_000 || edge === null)
        return [];
      return [
        {
          id: r.game.id,
          when: r.game.date,
          away: r.game.away.team.abbr,
          home: r.game.home.team.abbr,
          model: Math.round(r.pred.total * 10) / 10,
          ...targetsOf(r.pred.total, edge),
          now: r.game.odds?.total ?? null,
        },
      ];
    })
    .sort(
      (a, b) => Number(a.now !== null) - Number(b.now !== null) || a.when.localeCompare(b.when),
    );
}

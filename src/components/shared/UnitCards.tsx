/**
 * The top of the MLB and NHL dashboards: the units of each rule we bet, one card a rule, then the
 * model's pick on every game, which isn't a bet. Backtests are labeled and never added to posted picks.
 */
import { Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import { recordText, tally, unitsText, winShare, type Tally } from "@/lib/shared/model-tabs";
import { propTally, type PropPick } from "@/lib/shared/prop-picks";
import { trackedStars, type TierRuleId } from "@/lib/shared/star-tiers";

export interface UnitCard {
  name: string;
  /** The picks as posted. */
  posted?: Tally;
  /** What the rule would have done earlier this season, before it went live. */
  backtest?: Tally;
  stars?: number;
  /** For a card that isn't one rule. */
  extra?: string;
}
type Rec = { wins: number; losses: number; pushes: number; units: number };

const graded = (t?: Tally) => !!t && t.w + t.l + t.p > 0;
const roi = (t: Tally) => (t.w + t.l ? (100 * t.u) / (t.w + t.l) : 0);
const roiText = (t: Tally) => {
  const r = roi(t);
  return `ROI ${r < 0 ? "−" : "+"}${Math.abs(r).toFixed(1)}%`;
};
/** A graded record from a league's own model. */
export const tallyOf = (r: Rec): Tally => ({
  ...tally([]),
  w: r.wins,
  l: r.losses,
  p: r.pushes,
  u: r.units,
  n: r.wins + r.losses,
});
export const addTallies = (a: Tally, b: Tally): Tally => ({
  w: a.w + b.w,
  l: a.l + b.l,
  p: a.p + b.p,
  u: a.u + b.u,
  n: a.n + b.n,
});

/** One prop rule's card: its posted picks and its backtest, apart. */
export function propRuleCard(name: string, rule: TierRuleId, picks: PropPick[]): UnitCard {
  const mine = picks.filter((p) => p.rule === rule);
  return {
    name,
    stars: trackedStars(rule),
    posted: propTally(mine.filter((p) => !p.backtest)),
    backtest: propTally(mine.filter((p) => p.backtest)),
  };
}

/** The label, number and note of a card. The backtest leads while there is one; posted picks stay their own number. */
export function unitCardText(c: UnitCard) {
  const back = graded(c.backtest);
  const main = back ? c.backtest! : c.posted;
  const kind = [c.stars ? "★".repeat(c.stars) : "", c.name].filter(Boolean).join(" ");
  const label = [kind, c.stars === 0 ? "tracked" : "", back ? "backtest" : ""]
    .filter(Boolean)
    .join(" · ");
  if (!graded(main))
    return { label, value: "—", note: "Nothing graded yet", tone: "mute" as const };
  const t = main!;
  const s = winShare(t);
  return {
    label,
    value: unitsText(t.u, 2),
    note: [
      recordText(t),
      s === null ? "" : `${s.toFixed(1)}%`,
      roiText(t),
      back && graded(c.posted)
        ? `posted ${recordText(c.posted!)} ${unitsText(c.posted!.u, 2)}`
        : "",
      c.extra ?? "",
    ]
      .filter(Boolean)
      .join(" · "),
    tone: t.u > 0 ? ("win" as const) : t.u < 0 ? ("loss" as const) : ("mute" as const),
  };
}

export function UnitCards({ cards, loading }: { cards: UnitCard[]; loading?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((c) => {
        const t = unitCardText(c);
        return (
          <StatCard
            key={c.name}
            label={t.label}
            value={loading ? "—" : t.value}
            note={loading ? "Loading…" : t.note}
            tone={loading ? "mute" : t.tone}
          />
        );
      })}
    </div>
  );
}

/** The model's pick on every game, by market. */
export function EveryGame({
  rows,
  loading,
  note,
}: {
  rows: { name: string; rec: Rec; week?: string }[];
  loading?: boolean;
  note?: string;
}) {
  return (
    <Panel padded={false} className="mt-3">
      <PanelHeader
        title="Every game"
        aside={<span className="label-mono">Projection · not bets</span>}
      />
      <ul className="divide-y divide-line/5">
        {rows.map(({ name, rec, week }) => {
          const t = tallyOf(rec);
          const s = winShare(t);
          return (
            <li key={name} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
              <p className="text-sm">
                {name}
                {week && !loading ? (
                  <span className="ml-2 font-mono text-[10px] text-faint">{week}</span>
                ) : null}
              </p>
              <p className="shrink-0 text-right font-mono text-[13px] tabular-nums">
                {loading || s === null ? (
                  "—"
                ) : (
                  <>
                    {recordText(t)} <span className="text-mute">{s.toFixed(1)}%</span>{" "}
                    <span className={t.u > 0 ? "text-win" : t.u < 0 ? "text-loss" : "text-mute"}>
                      {unitsText(t.u, 2)}
                    </span>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {note ? (
        <p className="border-t border-line/10 px-4 py-3 text-[11px] text-faint">{note}</p>
      ) : null}
    </Panel>
  );
}

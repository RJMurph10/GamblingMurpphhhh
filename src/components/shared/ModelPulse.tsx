/**
 * The NFL-style model row for a dashboard: the model's winner, totals and cover records for the season,
 * and the ★ best bets in units. Used by the lacrosse dashboards (GamblingCLAX, GamblingPLL).
 */
import { Panel, StatCard } from "@/components/shared/booth";

export interface WLP {
  w: number;
  l: number;
  p?: number;
}

const BREAKEVEN = 0.5238; // −110

function wlp(r: WLP) {
  return `${r.w}-${r.l}${r.p ? `-${r.p}` : ""}`;
}

function rate(r: WLP) {
  return r.w + r.l ? (100 * r.w) / (r.w + r.l) : null;
}

function tone(r: WLP, line = BREAKEVEN): "win" | "loss" | "mute" {
  const x = rate(r);
  return x == null ? "mute" : x / 100 >= line ? "win" : "loss";
}

export function ModelPulseCards({
  season,
  winner,
  ou,
  ats,
  best,
  bestAll,
}: {
  season: string;
  winner: WLP;
  ou: WLP;
  ats: WLP;
  best: { w: number; l: number; u: number; roi: number };
  /** The best bets over every season with lines. */
  bestAll: { w: number; l: number; u: number };
}) {
  const fmt = (r: WLP) => {
    const x = rate(r);
    return x == null ? "—" : x.toFixed(1);
  };
  const units = (u: number) => `${u >= 0 ? "+" : ""}${u.toFixed(1)}u`;
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        label="Win rate · model"
        value={fmt(winner)}
        unit={rate(winner) == null ? undefined : "%"}
        note={`${wlp(winner)} picking winners · ${season}`}
        tone={tone(winner, 0.5)}
      />
      <StatCard
        label="Totals · model"
        value={fmt(ou)}
        unit={rate(ou) == null ? undefined : "%"}
        note={`${wlp(ou)} O/U`}
        tone={tone(ou)}
      />
      <StatCard
        label="Cover % · model"
        value={fmt(ats)}
        unit={rate(ats) == null ? undefined : "%"}
        note={`${wlp(ats)} ATS`}
        tone={tone(ats)}
      />
      <StatCard
        label="Model edge · ★ best bets"
        value={best.w + best.l ? units(best.u) : "—"}
        note={`${best.w}-${best.l} · ROI ${best.roi >= 0 ? "+" : ""}${(100 * best.roi).toFixed(1)}% · all seasons ${bestAll.w}-${bestAll.l} ${units(bestAll.u)}`}
        tone={best.w + best.l ? (best.u >= 0 ? "win" : "loss") : "mute"}
      />
    </div>
  );
}

/** In the cards' place when the model file couldn't be loaded. */
export function ModelPulseError({ onRetry }: { onRetry: () => void }) {
  return (
    <Panel className="mb-6">
      <p className="text-sm">The model&apos;s record didn&apos;t load.</p>
      <button type="button" onClick={onRetry} className="mt-2 text-sm font-semibold text-acc">
        Try again
      </button>
    </Panel>
  );
}

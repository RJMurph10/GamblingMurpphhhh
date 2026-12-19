import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord, UnitTally } from "@/lib/shared/team-record";

const fmtUnits = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const toneOf = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "");

/** Straight up / against the spread / over-under / average vs the spread tiles (NFL, college and NBA team pages). */
export function LineRecordStrip({
  record,
  spreadLabel = "Against the spread",
  unit = "points",
}: {
  record: TeamLineRecord;
  /** "Puck line" for hockey. */
  spreadLabel?: string;
  /** "goals" for hockey. */
  unit?: string;
}) {
  const { su, ats, ou, avgVsSpread } = record;
  const atsN = ats.w + ats.l;
  const ouN = ou.o + ou.u;
  const tiles: { label: string; value: string; sub: string; tone?: string }[] = [
    {
      label: "Straight up",
      value: `${su.w}-${su.l}${su.t ? `-${su.t}` : ""}`,
      sub: "wins – losses",
    },
    {
      label: spreadLabel,
      value: `${ats.w}-${ats.l}${ats.p ? `-${ats.p}` : ""}`,
      sub: atsN ? `${Math.round((100 * ats.w) / atsN)}% covered` : "no lines yet",
      tone: atsN ? (ats.w > ats.l ? "text-win" : ats.w < ats.l ? "text-loss" : "") : "",
    },
    {
      label: "Over / under",
      value: `${ou.o}-${ou.u}${ou.p ? `-${ou.p}` : ""}`,
      sub: ouN ? `${Math.round((100 * ou.o) / ouN)}% overs` : "no lines yet",
    },
    {
      label: "Avg vs spread",
      value: avgVsSpread === null ? "—" : `${avgVsSpread > 0 ? "+" : ""}${avgVsSpread.toFixed(1)}`,
      sub: `${unit} per game vs the line`,
      tone:
        avgVsSpread === null
          ? ""
          : avgVsSpread > 0
            ? "text-win"
            : avgVsSpread < 0
              ? "text-loss"
              : "",
    },
  ];
  // units betting 1u on each market every game, at each game's closing price
  const u = record.units;
  const unitTiles: { label: string; t: UnitTally; sub?: string }[] = u
    ? [
        { label: "Moneyline", t: u.ml },
        { label: spreadLabel === "Against the spread" ? "Spread" : spreadLabel, t: u.spread },
        { label: "Overs", t: u.over },
        { label: "Unders", t: u.under },
      ]
    : [];
  const anyUnits = unitTiles.some(({ t }) => t.w + t.l + t.p > 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <Panel key={t.label}>
            <p className="label-mono">{t.label}</p>
            <p className={`mt-1 text-2xl font-semibold tabular-nums ${t.tone ?? ""}`}>{t.value}</p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
              {t.sub}
            </p>
          </Panel>
        ))}
      </div>
      {anyUnits ? (
        <div>
          <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-faint">
            1 unit every game, closing prices
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {unitTiles.map(({ label, t }) => {
              const n = t.w + t.l + t.p;
              return (
                <Panel key={label}>
                  <p className="label-mono">{label}</p>
                  <p className={`mt-1 text-2xl font-semibold tabular-nums ${n ? toneOf(t.u) : ""}`}>
                    {n ? fmtUnits(t.u) : "—"}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
                    {n
                      ? `${t.w}-${t.l}${t.p ? `-${t.p}` : ""} · ${((100 * t.u) / n).toFixed(1)}% ROI`
                      : "no prices saved"}
                  </p>
                </Panel>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

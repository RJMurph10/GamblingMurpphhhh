import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord, UnitTally } from "@/lib/shared/team-record";

const fmtUnits = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const toneOf = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "");

/** One side's result betting 1u every game at the closing prices: "For +5.4u" over "+41.8% ROI". */
interface UnitsLine {
  head: string;
  roi: string;
  tone: string;
}

function unitsLine(t: UnitTally | undefined, side: string): UnitsLine | null {
  const n = t ? t.w + t.l + t.p : 0;
  if (!t || !n) return null;
  const roi = (100 * t.u) / n;
  return {
    head: `${side} ${fmtUnits(t.u)}`,
    roi: `${roi > 0 ? "+" : roi < 0 ? "−" : ""}${Math.abs(roi).toFixed(1)}% ROI`,
    tone: toneOf(t.u),
  };
}

/**
 * Moneyline / spread / total records in one row (every sport's team page). Under each record: units
 * betting 1u every game at the closing prices, both ways (for and against the team on the moneyline and
 * spread, over and under on the total), each with its return.
 */
export function LineRecordStrip({
  record,
  spreadLabel = "Spread",
}: {
  record: TeamLineRecord;
  /** "Puck line" for hockey, "Run line" for baseball. */
  spreadLabel?: string;
  /** Kept for callers; the average-vs-spread box it labeled is gone. */
  unit?: string;
}) {
  const { su, ats, ou, units } = record;
  const atsN = ats.w + ats.l;
  const pair = (a: UnitsLine | null, b: UnitsLine | null, none: string) => (a && b ? [a, b] : none);
  const tiles: { label: string; value: string; lines: UnitsLine[] | string }[] = [
    {
      label: "Moneyline",
      value: `${su.w}-${su.l}${su.t ? `-${su.t}` : ""}`,
      lines: pair(
        unitsLine(units?.ml, "For"),
        unitsLine(units?.mlAgainst, "Against"),
        "no prices saved",
      ),
    },
    {
      label: spreadLabel,
      value: `${ats.w}-${ats.l}${ats.p ? `-${ats.p}` : ""}`,
      lines: pair(
        unitsLine(units?.spread, "For"),
        unitsLine(units?.spreadAgainst, "Against"),
        atsN ? "no prices saved" : "no lines yet",
      ),
    },
    {
      label: "Total",
      value: `${ou.o}-${ou.u}${ou.p ? `-${ou.p}` : ""}`,
      lines: pair(
        unitsLine(units?.over, "Over"),
        unitsLine(units?.under, "Under"),
        ou.o + ou.u ? "no prices saved" : "no lines yet",
      ),
    },
  ];
  return (
    // one row of three on every screen; each side's ROI sits under its units
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((t) => (
        <Panel key={t.label} className="!p-3 sm:!p-4">
          <p className="label-mono truncate">{t.label}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{t.value}</p>
          {typeof t.lines === "string" ? (
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-faint">
              {t.lines}
            </p>
          ) : (
            t.lines.map((l) => (
              <p
                key={l.head}
                className={`mt-1 font-mono text-[10px] leading-tight ${l.tone || "text-faint"}`}
              >
                <span className="block whitespace-nowrap">{l.head}</span>
                <span className="block whitespace-nowrap opacity-80">{l.roi}</span>
              </p>
            ))
          )}
        </Panel>
      ))}
    </div>
  );
}

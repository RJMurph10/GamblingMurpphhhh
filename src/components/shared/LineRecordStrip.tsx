import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord, UnitTally } from "@/lib/shared/team-record";

const fmtUnits = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const toneOf = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "");

/**
 * One side's result betting 1u every game at the closing prices, on one line: "Against −8.1u · −62.3% ROI"
 * on wider screens, "Vs −8.1u (−62%)" on a phone (three boxes across leave ~90px).
 */
interface UnitsLine {
  full: string;
  short: string;
  tone: string;
}

const signed = (v: number, digits: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;

function unitsLine(t: UnitTally | undefined, side: string, shortSide: string): UnitsLine | null {
  const n = t ? t.w + t.l + t.p : 0;
  if (!t || !n) return null;
  const roi = (100 * t.u) / n;
  return {
    full: `${side} ${fmtUnits(t.u)} · ${signed(roi, 1)}% ROI`,
    short: `${shortSide} ${fmtUnits(t.u)} (${signed(Math.round(roi), 0)}%)`,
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
        unitsLine(units?.ml, "For", "For"),
        unitsLine(units?.mlAgainst, "Against", "Vs"),
        "no prices saved",
      ),
    },
    {
      label: spreadLabel,
      value: `${ats.w}-${ats.l}${ats.p ? `-${ats.p}` : ""}`,
      lines: pair(
        unitsLine(units?.spread, "For", "For"),
        unitsLine(units?.spreadAgainst, "Against", "Vs"),
        atsN ? "no prices saved" : "no lines yet",
      ),
    },
    {
      label: "Total",
      value: `${ou.o}-${ou.u}${ou.p ? `-${ou.p}` : ""}`,
      lines: pair(
        unitsLine(units?.over, "Over", "O"),
        unitsLine(units?.under, "Under", "U"),
        ou.o + ou.u ? "no prices saved" : "no lines yet",
      ),
    },
  ];
  return (
    // one row of three on every screen; each side on one line (shorter wording on a phone)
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
                key={l.full}
                title={l.full}
                className={`mt-1 whitespace-nowrap font-mono text-[9px] leading-tight sm:text-[10px] ${l.tone || "text-faint"}`}
              >
                <span className="sm:hidden">{l.short}</span>
                <span className="hidden sm:inline">{l.full}</span>
              </p>
            ))
          )}
        </Panel>
      ))}
    </div>
  );
}

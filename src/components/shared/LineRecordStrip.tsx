import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord } from "@/lib/shared/team-record";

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
  return (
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
  );
}

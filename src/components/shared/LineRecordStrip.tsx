import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord, UnitTally } from "@/lib/shared/team-record";

const fmtUnits = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const toneOf = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "");

/** "+2.3u · +17.3% ROI" for 1 unit a game at the closing prices, or null with no priced games. */
function unitsLine(
  t: UnitTally | undefined,
  prefix = "",
): { text: string; tone: string; units: boolean } | null {
  const n = t ? t.w + t.l + t.p : 0;
  if (!t || !n) return null;
  const roi = (100 * t.u) / n;
  return {
    text: `${prefix}${fmtUnits(t.u)} · ${roi > 0 ? "+" : ""}${roi.toFixed(1)}% ROI`,
    tone: toneOf(t.u),
    units: true,
  };
}

/**
 * Straight up / against the spread / over-under / average vs the spread tiles (every sport's team page).
 * Under each record: units betting 1u every game at the closing prices, both ways (for and against the
 * team on the moneyline and spread, over and under on the total), and the return on those bets.
 */
export function LineRecordStrip({
  record,
  spreadLabel = "Spread",
  unit = "points",
}: {
  record: TeamLineRecord;
  /** "Puck line" for hockey. */
  spreadLabel?: string;
  /** "goals" for hockey. */
  unit?: string;
}) {
  const { su, ats, ou, avgVsSpread, units } = record;
  const atsN = ats.w + ats.l;
  // both sides: betting the team ("For") and betting against it ("Against") every game
  const ml = unitsLine(units?.ml, "For ");
  const mlAgainst = unitsLine(units?.mlAgainst, "Against ");
  const spread = unitsLine(units?.spread, "For ");
  const spreadAgainst = unitsLine(units?.spreadAgainst, "Against ");
  const over = unitsLine(units?.over, "Over ");
  const under = unitsLine(units?.under, "Under ");
  const tiles: {
    label: string;
    value: string;
    tone?: string;
    subs: { text: string; tone?: string; units?: boolean }[];
  }[] = [
    {
      label: "Moneyline",
      value: `${su.w}-${su.l}${su.t ? `-${su.t}` : ""}`,
      subs: ml && mlAgainst ? [ml, mlAgainst] : [{ text: "no prices saved" }],
    },
    {
      label: spreadLabel,
      value: `${ats.w}-${ats.l}${ats.p ? `-${ats.p}` : ""}`,
      subs:
        spread && spreadAgainst
          ? [spread, spreadAgainst]
          : [{ text: atsN ? "no prices saved" : "no lines yet" }],
    },
    {
      label: "Total",
      value: `${ou.o}-${ou.u}${ou.p ? `-${ou.p}` : ""}`,
      subs:
        over && under
          ? [over, under]
          : [{ text: ou.o + ou.u ? "no prices saved" : "no lines yet" }],
    },
    {
      label: "Avg vs spread",
      value: avgVsSpread === null ? "—" : `${avgVsSpread > 0 ? "+" : ""}${avgVsSpread.toFixed(1)}`,
      tone:
        avgVsSpread === null
          ? ""
          : avgVsSpread > 0
            ? "text-win"
            : avgVsSpread < 0
              ? "text-loss"
              : "",
      subs: [{ text: `${unit} per game vs the line` }],
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <Panel key={t.label}>
          <p className="label-mono">{t.label}</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${t.tone ?? ""}`}>{t.value}</p>
          {t.subs.map((s) => (
            <p
              key={s.text}
              className={`mt-0.5 font-mono text-[10px] ${
                s.units ? "whitespace-nowrap tracking-tight" : "uppercase tracking-wider"
              } ${s.tone || "text-faint"}`}
            >
              {s.text}
            </p>
          ))}
        </Panel>
      ))}
    </div>
  );
}

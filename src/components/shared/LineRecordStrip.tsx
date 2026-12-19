import { useMemo, useState, type ReactNode } from "react";
import { Panel } from "@/components/shared/booth";
import type { TeamLineRecord, UnitTally } from "@/lib/shared/team-record";

/** One team in a league ranking: its id, how it's shown (logo and name, a link), and its line record. */
export interface RankRow {
  id: string;
  label: ReactNode;
  record: TeamLineRecord;
}

/** The ranking behind the boxes: every team this season, built when a box is first tapped. */
export interface LineRanking {
  currentId: string;
  rows: () => RankRow[];
}

type Market = "ml" | "spread" | "total";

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
  ranking,
}: {
  record: TeamLineRecord;
  /** Tapping a box ranks every team by units on that market (most to least). */
  ranking?: LineRanking;
  /** "Puck line" for hockey, "Run line" for baseball. */
  spreadLabel?: string;
  /** Kept for callers; the average-vs-spread box it labeled is gone. */
  unit?: string;
}) {
  const { su, ats, ou, units } = record;
  const atsN = ats.w + ats.l;
  const pair = (a: UnitsLine | null, b: UnitsLine | null, none: string) => (a && b ? [a, b] : none);
  const [open, setOpen] = useState<Market | null>(null);
  const tiles: { key: Market; label: string; value: string; lines: UnitsLine[] | string }[] = [
    {
      key: "ml",
      label: "Moneyline",
      value: `${su.w}-${su.l}${su.t ? `-${su.t}` : ""}`,
      lines: pair(
        unitsLine(units?.ml, "For", "For"),
        unitsLine(units?.mlAgainst, "Against", "Vs"),
        "no prices saved",
      ),
    },
    {
      key: "spread",
      label: spreadLabel,
      value: `${ats.w}-${ats.l}${ats.p ? `-${ats.p}` : ""}`,
      lines: pair(
        unitsLine(units?.spread, "For", "For"),
        unitsLine(units?.spreadAgainst, "Against", "Vs"),
        atsN ? "no prices saved" : "no lines yet",
      ),
    },
    {
      key: "total",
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
    <div>
      {/* one row of three on every screen; each side on one line (shorter wording on a phone) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {tiles.map((t) => {
          const body = (
            <>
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
            </>
          );
          return ranking ? (
            <button
              key={t.label}
              type="button"
              aria-expanded={open === t.key}
              onClick={() => setOpen(open === t.key ? null : t.key)}
              className="text-left"
            >
              <Panel
                className={`!p-3 transition-shadow hover:glow sm:!p-4 ${open === t.key ? "glow" : ""}`}
              >
                {body}
              </Panel>
            </button>
          ) : (
            <Panel key={t.label} className="!p-3 sm:!p-4">
              {body}
            </Panel>
          );
        })}
      </div>
      {ranking && open ? (
        <LineRankingList
          market={open}
          label={open === "ml" ? "Moneyline" : open === "spread" ? spreadLabel : "Total"}
          ranking={ranking}
        />
      ) : null}
    </div>
  );
}

const unitsOf = (r: TeamLineRecord, key: "ml" | "spread" | "over" | "under") => r.units?.[key];

/**
 * Every team ranked by units on one market, most to least: the moneyline and spread betting the team
 * each game, the total by the over (or the under).
 */
function LineRankingList({
  market,
  label,
  ranking,
}: {
  market: Market;
  label: string;
  ranking: LineRanking;
}) {
  const [side, setSide] = useState<"over" | "under">("over");
  const all = useMemo(() => ranking.rows(), [ranking]);
  const key = market === "total" ? side : market;
  const rows = all
    .map((r) => ({ r, t: unitsOf(r.record, key) }))
    .filter((x) => x.t && x.t.w + x.t.l + x.t.p > 0)
    .sort((a, b) => b.t!.u - a.t!.u);
  const recordText = (r: TeamLineRecord) =>
    market === "ml"
      ? `${r.su.w}-${r.su.l}${r.su.t ? `-${r.su.t}` : ""}`
      : market === "spread"
        ? `${r.ats.w}-${r.ats.l}${r.ats.p ? `-${r.ats.p}` : ""}`
        : // the side ranked first: overs-unders for the over, unders-overs for the under
          `${side === "under" ? `${r.ou.u}-${r.ou.o}` : `${r.ou.o}-${r.ou.u}`}${r.ou.p ? `-${r.ou.p}` : ""}`;
  return (
    <Panel padded={false} className="mt-3">
      <div className="flex items-center justify-between gap-3 border-b border-line/10 px-4 py-3">
        <p className="font-disp text-base font-semibold uppercase tracking-tight">
          {label} ranking
        </p>
        {market === "total" ? (
          <div className="flex gap-1 font-mono text-[10px] uppercase">
            {(["over", "under"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setSide(k)}
                className={`rounded px-2 py-1 ${side === k ? "bg-acc/15 text-acc" : "text-mute"}`}
              >
                {k}
              </button>
            ))}
          </div>
        ) : (
          <span className="label-mono">units, 1u a game</span>
        )}
      </div>
      {rows.length ? (
        <ol className="max-h-[28rem] divide-y divide-line/5 overflow-y-auto">
          {rows.map(({ r, t }, i) => (
            <li
              key={r.id}
              className={`flex items-center gap-3 px-4 py-2 text-sm ${r.id === ranking.currentId ? "bg-acc/10" : ""}`}
            >
              <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-faint">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate">{r.label}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-mute">
                {recordText(r.record)}
              </span>
              <span
                className={`w-16 shrink-0 text-right font-mono text-xs font-semibold tabular-nums ${toneOf(t!.u)}`}
              >
                {fmtUnits(t!.u)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">
          No priced games to rank yet.
        </p>
      )}
    </Panel>
  );
}

/**
 * Every team's line record from a season's games (any league whose games carry home.team / away.team):
 * the games grouped by team, then the league's own record function on each team's games.
 */
export function sideRanking<T extends { id: string }>(
  games: { home: { team: T }; away: { team: T } }[],
  recordOf: (games: never[], team: T) => TeamLineRecord,
  label: (team: T) => ReactNode,
  keep: (team: T, games: number) => boolean = () => true,
): RankRow[] {
  const by = new Map<string, { team: T; games: unknown[] }>();
  for (const g of games)
    for (const t of [g.home.team, g.away.team]) {
      const e = by.get(t.id) ?? { team: t, games: [] };
      e.games.push(g);
      by.set(t.id, e);
    }
  return [...by.values()]
    .filter((e) => keep(e.team, e.games.length))
    .map((e) => ({
      id: e.team.id,
      label: label(e.team),
      record: recordOf(e.games as never[], e.team),
    }));
}

/** A ranking row's label: the logo, then the name. */
export function RankLabel({ logo, name }: { logo: ReactNode; name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span className="shrink-0">{logo}</span>
      <span className="truncate">{name}</span>
    </span>
  );
}

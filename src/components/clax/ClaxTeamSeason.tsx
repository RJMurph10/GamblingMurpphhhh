/**
 * A college lacrosse team's Stats tab, laid out like the NFL team page's: a Team / Players switch; Team is
 * the team's totals against its opponents, Players is each player's season by group (scoring, faceoffs,
 * possession, goalies). Built from the NCAA box scores and play-by-play of the team's games (2022 on;
 * src/lib/clax/clax-pbp.ts).
 */
import { useMemo, useState, type ReactNode } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import type { ClaxGame } from "@/lib/clax/clax";
import {
  CLAX_PBP_FIRST,
  claxTeamSeason,
  useClaxGameFiles,
  type ClaxTotals,
} from "@/lib/clax/clax-pbp";

const per = (v: number, gp: number) => (gp ? (v / gp).toFixed(1) : "—");
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "—");

/** The NFL team page's stat table: a label column, then numbers. */
function StatTable({
  headers,
  rows,
  narrow = false,
}: {
  headers: string[];
  rows: ReactNode[][];
  narrow?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-sm ${narrow ? "" : "min-w-[520px]"}`}>
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            {headers.map((h, i) => (
              <th key={`${h}-${i}`} className="px-3 py-2 font-normal first:px-4 last:px-4">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-line/5">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`px-3 py-2.5 first:px-4 last:px-4 ${j === 0 ? (narrow ? "font-medium" : "whitespace-nowrap font-medium") : "whitespace-nowrap font-mono tabular-nums text-mute"}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <Panel>
      <p className="py-8 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
        {text}
      </p>
    </Panel>
  );
}

/** "39.1%" with "27/69" under it (so both columns fit on a phone). */
const ratio = (m: number, a: number): ReactNode =>
  a ? (
    <span>
      {pct(m, a)}
      <span className="block text-[10px] text-faint">
        {m}/{a}
      </span>
    </span>
  ) : (
    "—"
  );

export function ClaxTeamSeason({
  teamId,
  season,
  games,
}: {
  teamId: string;
  season: number;
  games: ClaxGame[];
}) {
  const { files, loading } = useClaxGameFiles(games);
  const s = useMemo(() => claxTeamSeason(teamId, games, files), [teamId, games, files]);
  const [view, setView] = useState<"team" | "players">("team");
  if (season < CLAX_PBP_FIRST)
    return <Empty text="The NCAA has no college lacrosse stats before 2022" />;
  if (!s.team.gp)
    return (
      <Empty text={loading ? "Loading season statistics…" : "No finished games yet this season."} />
    );
  const t = s.team;
  const o = s.opp;
  const g = t.gp;
  type TRow = [string, (x: ClaxTotals) => ReactNode];
  const teamRows: TRow[] = [
    ["Goals / game", (x) => per(x.goals, x.gp)],
    ["Assists / game", (x) => per(x.assists, x.gp)],
    ["Shots / game", (x) => per(x.shots, x.gp)],
    ["Shots on goal / game", (x) => per(x.sog, x.gp)],
    ["Shooting %", (x) => pct(x.goals, x.shots)],
    ["Man-up", (x) => ratio(x.ppg, x.ppo)],
    ...(t.foTotal ? ([["Faceoffs", (x: ClaxTotals) => ratio(x.fo, x.foTotal)]] as TRow[]) : []),
    ["Ground balls / game", (x) => per(x.gb, x.gp)],
    ...(t.clearTries
      ? ([["Clears", (x: ClaxTotals) => ratio(x.clears, x.clearTries)]] as TRow[])
      : []),
    ["Turnovers / game", (x) => per(x.to, x.gp)],
    ["Caused turnovers / game", (x) => per(x.ct, x.gp)],
    ["Saves / game", (x) => per(x.saves, x.gp)],
    ["Save %", (x) => pct(x.saves, x.saves + x.ga)],
    ["Penalties / game", (x) => per(x.pen, x.gp)],
    ["Penalty minutes / game", (x) => per(x.penSec / 60, x.gp)],
  ];
  const margin = o.to - t.to;
  const name = (n: string, num: number) => (
    <span>
      {num ? (
        <span className="mr-1.5 font-mono text-[10px] font-normal text-faint">{num}</span>
      ) : null}
      {n}
    </span>
  );
  const scorers = [...s.players]
    .filter((p) => p.g + p.a + p.sh > 0)
    .sort((a, b) => b.g + b.a - (a.g + a.a) || b.g - a.g);
  const fo = [...s.players]
    .filter((p) => p.foW + p.foL > 0)
    .sort((a, b) => b.foW + b.foL - (a.foW + a.foL));
  const poss = [...s.players]
    .filter((p) => p.gb + p.to + p.ct + p.pen > 0)
    .sort((a, b) => b.gb - a.gb || b.ct - a.ct);
  return (
    <div className="space-y-5">
      <div
        className="flex gap-1 rounded-lg border border-line/10 bg-panel p-1"
        role="tablist"
        aria-label="Stats view"
      >
        {(["team", "players"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex-1 rounded-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              view === v ? "bg-acc text-black" : "text-mute hover:text-foreground"
            }`}
          >
            {v === "team" ? "Team" : "Players"}
          </button>
        ))}
      </div>
      {view === "team" ? (
        <Panel padded={false}>
          <PanelHeader
            title="Team stats"
            aside={
              <span className="label-mono">
                {g} GP · TO margin {margin > 0 ? `+${margin}` : margin}
              </span>
            }
          />
          <StatTable
            narrow
            headers={["", "Team", "Opponents"]}
            rows={teamRows.map(([label, f]) => [label, f(t), f(o)])}
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          <Panel padded={false}>
            <PanelHeader title="Scoring" aside={<span className="label-mono">{g} GP</span>} />
            <StatTable
              headers={["Player", "GP", "G", "A", "PTS", "SH", "SOG", "SH%", "MU G", "GWG"]}
              rows={scorers.map((p) => [
                name(p.name, p.number),
                p.gp,
                p.g,
                p.a,
                p.g + p.a,
                p.sh,
                p.sog,
                p.sh ? `${Math.round((100 * p.g) / p.sh)}%` : "—",
                p.ppg,
                p.gwg,
              ])}
            />
          </Panel>
          {fo.length ? (
            <Panel padded={false}>
              <PanelHeader title="Faceoffs" />
              <StatTable
                narrow
                headers={["Player", "GP", "W", "L", "FO%"]}
                rows={fo.map((p) => [
                  name(p.name, p.number),
                  p.gp,
                  p.foW,
                  p.foL,
                  pct(p.foW, p.foW + p.foL),
                ])}
              />
            </Panel>
          ) : null}
          <Panel padded={false}>
            <PanelHeader title="Possession" />
            <StatTable
              headers={["Player", "GP", "GB", "TO", "CT", "PEN", "PIM"]}
              rows={poss.map((p) => [
                name(p.name, p.number),
                p.gp,
                p.gb,
                p.to,
                p.ct,
                p.pen,
                p.penSec
                  ? `${Math.floor(p.penSec / 60)}:${String(p.penSec % 60).padStart(2, "0")}`
                  : "—",
              ])}
            />
          </Panel>
          {s.goalies.length ? (
            <Panel padded={false}>
              <PanelHeader title="Goalies" />
              <StatTable
                narrow
                headers={["Player", "GP", "GA", "SV", "GA/G", "SV%"]}
                rows={[...s.goalies]
                  .sort((a, b) => b.saves + b.ga - (a.saves + a.ga))
                  .map((x) => [
                    name(x.name, x.number),
                    x.gp,
                    x.ga,
                    x.saves,
                    per(x.ga, x.gp),
                    pct(x.saves, x.saves + x.ga),
                  ])}
              />
            </Panel>
          ) : null}
        </div>
      )}
      <p className="font-mono text-[10px] text-faint">
        {season} · from the NCAA box scores of {g} games{loading ? " (more loading)" : ""}; faceoffs
        and clears are counted from the play-by-play.
      </p>
    </div>
  );
}

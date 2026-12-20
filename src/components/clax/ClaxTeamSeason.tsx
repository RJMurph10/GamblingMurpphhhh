/**
 * A college lacrosse team's season stats tab, laid out like the PLL team page's: headline cards, the team
 * against its opponents, then every player's and goalie's season line (sortable). Built from the NCAA box
 * scores and play-by-play of the team's games (2022 on; src/lib/clax/clax-pbp.ts).
 */
import { useMemo, useState } from "react";
import { Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import type { ClaxGame } from "@/lib/clax/clax";
import {
  CLAX_PBP_FIRST,
  claxTeamSeason,
  useClaxGameFiles,
  type ClaxSeasonPlayer,
  type ClaxTotals,
} from "@/lib/clax/clax-pbp";

const per = (v: number, gp: number) => (gp ? (v / gp).toFixed(1) : "—");
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "—");

interface Row {
  label: string;
  team: string;
  opp: string;
  /** Which side is better: the team's number is higher (1), lower (-1), or no call (0). */
  better: number;
}

function rows(t: ClaxTotals, o: ClaxTotals): Row[] {
  const cmp = (a: number, b: number, lowerBetter = false) =>
    a === b ? 0 : a > b !== lowerBetter ? 1 : -1;
  const r = (
    label: string,
    a: number,
    b: number,
    show: (x: number, t: ClaxTotals) => string,
    lower = false,
  ) => ({
    label,
    team: show(a, t),
    opp: show(b, o),
    better: cmp(a, b, lower),
  });
  const g = (x: number, s: ClaxTotals) => per(x, s.gp);
  const fo = t.foTotal > 0;
  return [
    r("Goals / game", t.goals, o.goals, g),
    r("Assists / game", t.assists, o.assists, g),
    r("Shots / game", t.shots, o.shots, g),
    r("Shots on goal / game", t.sog, o.sog, g),
    {
      label: "Shooting %",
      team: pct(t.goals, t.shots),
      opp: pct(o.goals, o.shots),
      better: cmp(t.goals / (t.shots || 1), o.goals / (o.shots || 1)),
    },
    {
      label: "Man-up",
      team: t.ppo ? `${t.ppg} of ${t.ppo} (${pct(t.ppg, t.ppo)})` : String(t.ppg),
      opp: o.ppo ? `${o.ppg} of ${o.ppo} (${pct(o.ppg, o.ppo)})` : String(o.ppg),
      better: cmp(t.ppg / (t.ppo || 1), o.ppg / (o.ppo || 1)),
    },
    ...(fo
      ? [
          {
            label: "Faceoff %",
            team: pct(t.fo, t.foTotal),
            opp: pct(o.fo, o.foTotal),
            better: cmp(t.fo, o.fo),
          },
        ]
      : []),
    r("Ground balls / game", t.gb, o.gb, g),
    ...(t.clearTries
      ? [
          {
            label: "Clears",
            team: pct(t.clears, t.clearTries),
            opp: pct(o.clears, o.clearTries),
            better: cmp(t.clears / t.clearTries, o.clears / (o.clearTries || 1)),
          },
        ]
      : []),
    r("Turnovers / game", t.to, o.to, g, true),
    r("Caused turnovers / game", t.ct, o.ct, g),
    r("Saves / game", t.saves, o.saves, g),
    {
      label: "Save %",
      team: pct(t.saves, t.saves + t.ga),
      opp: pct(o.saves, o.saves + o.ga),
      better: cmp(t.saves / (t.saves + t.ga || 1), o.saves / (o.saves + o.ga || 1)),
    },
    r("Penalties / game", t.pen, o.pen, g, true),
  ];
}

type SortKey = "p" | "g" | "a" | "sh" | "sog" | "gb" | "to" | "ct" | "fo" | "gp";
const COLS: [SortKey, string][] = [
  ["gp", "GP"],
  ["p", "P"],
  ["g", "G"],
  ["a", "A"],
  ["sh", "Sh"],
  ["sog", "SOG"],
  ["gb", "GB"],
  ["to", "TO"],
  ["ct", "CT"],
  ["fo", "FO"],
];
const valueOf = (p: ClaxSeasonPlayer, k: SortKey) =>
  k === "p" ? p.g + p.a : k === "fo" ? p.foW + p.foL : p[k];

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
  const [sort, setSort] = useState<SortKey>("p");
  const finished = games.filter((g) => g.status === "final").length;
  if (season < CLAX_PBP_FIRST)
    return (
      <Panel>
        <p className="py-6 text-center font-mono text-xs text-mute">
          The NCAA has no box scores or play-by-play for college lacrosse before 2022.
        </p>
      </Panel>
    );
  if (!s.team.gp)
    return (
      <Panel>
        <p className="py-6 text-center font-mono text-xs text-mute">
          {loading ? "Adding up the box scores…" : "No finished games with stats this season."}
        </p>
      </Panel>
    );
  const t = s.team;
  const o = s.opp;
  const players = [...s.players].sort(
    (a, b) => valueOf(b, sort) - valueOf(a, sort) || b.g + b.a - (a.g + a.a) || b.gb - a.gb,
  );
  const th = "whitespace-nowrap px-2 py-2 font-normal";
  const td = "whitespace-nowrap px-2 py-1.5";
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Goals for / game" value={per(t.goals, t.gp)} note={`${t.gp} games`} />
        <StatCard label="Goals against / game" value={per(o.goals, o.gp)} />
        <StatCard
          label="Faceoff %"
          value={t.foTotal ? pct(t.fo, t.foTotal) : "—"}
          note={t.foTotal ? `${t.fo} of ${t.foTotal}` : undefined}
        />
        <StatCard label="Save %" value={pct(t.saves, t.saves + t.ga)} note={`${t.saves} saves`} />
      </div>

      <Panel padded={false}>
        <PanelHeader
          title="Team stats"
          aside={
            <span className="label-mono">
              {season} · {t.gp} of {finished} games{loading ? " · loading…" : ""}
            </span>
          }
        />
        <div className="flex items-center justify-between border-b border-line/10 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-mute">
          <span className="w-28">Team</span>
          <span />
          <span className="w-28 text-right">Opponents</span>
        </div>
        <div className="divide-y divide-line/5">
          {rows(t, o).map((r) => (
            <div
              key={r.label}
              className="flex items-center px-4 py-2 font-mono text-[12px] tabular-nums"
            >
              <span
                className={`w-28 ${r.better > 0 ? "font-semibold text-foreground" : "text-mute"}`}
              >
                {r.team}
              </span>
              <span className="flex-1 text-center font-sans text-xs text-mute">{r.label}</span>
              <span
                className={`w-28 text-right ${r.better < 0 ? "font-semibold text-foreground" : "text-mute"}`}
              >
                {r.opp}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel padded={false}>
        <PanelHeader
          title="Player stats"
          aside={<span className="label-mono">{season} · tap a column to sort</span>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="sticky left-0 bg-panel px-4 py-2 text-left font-normal">Player</th>
                {COLS.map(([k, label]) => (
                  <th key={k} className={th}>
                    <button
                      type="button"
                      onClick={() => setSort(k)}
                      className={`uppercase ${sort === k ? "text-acc" : "hover:text-foreground"}`}
                    >
                      {label}
                    </button>
                  </th>
                ))}
                <th className={`${th} pr-4`}>Pen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5 font-mono tabular-nums">
              {players.map((p) => (
                <tr key={p.name} className="text-right hover:bg-line/5">
                  <td className="sticky left-0 max-w-[10rem] truncate whitespace-nowrap bg-panel px-4 py-1.5 text-left font-sans font-semibold">
                    {p.number ? (
                      <span className="mr-1.5 font-mono text-[10px] font-normal text-faint">
                        {p.number}
                      </span>
                    ) : null}
                    {p.name}
                  </td>
                  <td className={`${td} text-mute`}>{p.gp}</td>
                  <td className={`${td} font-semibold`}>{p.g + p.a}</td>
                  <td className={td}>{p.g}</td>
                  <td className={td}>{p.a}</td>
                  <td className={td}>{p.sh}</td>
                  <td className={td}>{p.sog}</td>
                  <td className={td}>{p.gb}</td>
                  <td className={td}>{p.to}</td>
                  <td className={td}>{p.ct}</td>
                  <td className={`${td} text-mute`}>
                    {p.foW + p.foL
                      ? `${p.foW}/${p.foW + p.foL} (${Math.round((100 * p.foW) / (p.foW + p.foL))}%)`
                      : ""}
                  </td>
                  <td className={`${td} pr-4 text-mute`}>{p.pen || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {s.goalies.length ? (
        <Panel padded={false}>
          <PanelHeader title="Goalies" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2 text-left font-normal">Goalie</th>
                  <th className={th}>GP</th>
                  <th className={th}>GA</th>
                  <th className={th}>Sv</th>
                  <th className={th}>GA / gm</th>
                  <th className={`${th} pr-4`}>Sv%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5 font-mono tabular-nums">
                {[...s.goalies]
                  .sort((a, b) => b.saves + b.ga - (a.saves + a.ga))
                  .map((g) => (
                    <tr key={g.name} className="text-right hover:bg-line/5">
                      <td className="max-w-[12rem] truncate px-4 py-1.5 text-left font-sans font-semibold">
                        {g.number ? (
                          <span className="mr-1.5 font-mono text-[10px] font-normal text-faint">
                            {g.number}
                          </span>
                        ) : null}
                        {g.name}
                      </td>
                      <td className={`${td} text-mute`}>{g.gp}</td>
                      <td className={td}>{g.ga}</td>
                      <td className={`${td} font-semibold`}>{g.saves}</td>
                      <td className={td}>{per(g.ga, g.gp)}</td>
                      <td className={`${td} pr-4`}>{pct(g.saves, g.saves + g.ga)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      <p className="font-mono text-[10px] text-faint">
        Added up from the NCAA box scores of this season&apos;s games (2022 box scores are counted
        from the play-by-play); faceoffs and clears are counted from the play-by-play.
      </p>
    </div>
  );
}

/**
 * A finished college lacrosse game's stats from the NCAA (src/lib/clax/clax-pbp.ts): team stats laid out
 * like the PLL's (away | stat | home with a bar), each team's box score, and the full play-by-play feed.
 */
import { useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { ClaxRankedLogo } from "@/components/clax/ClaxTables";
import type { ClaxGame } from "@/lib/clax/clax";
import {
  claxPlayStats,
  foOf,
  playKind,
  type ClaxBoxTeam,
  type ClaxGameFile,
  type ClaxPlayKind,
} from "@/lib/clax/clax-pbp";

type Val = number | [number, number] | null;
interface Row {
  key: string;
  section: string;
  label: string;
  away: Val;
  home: Val;
  pct?: boolean;
}

const show = (v: Val, pct?: boolean) =>
  v === null ? "—" : Array.isArray(v) ? `${v[0]} of ${v[1]}` : pct ? `${v}%` : String(v);
const size = (v: Val) => (v === null ? 0 : Array.isArray(v) ? v[0] : v);
const LOWER_BETTER = new Set(["to", "pen", "pim"]);
const pctOf = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

function rows(file: ClaxGameFile): Row[] {
  const a = file.box!.away.team;
  const h = file.box!.home.team;
  const ps = file.plays.length ? claxPlayStats(file.plays, file.box) : null;
  const out: Row[] = [
    { key: "g", section: "Scoring", label: "Goals", away: a.goals, home: h.goals },
    { key: "a", section: "Scoring", label: "Assists", away: a.assists, home: h.assists },
    { key: "sh", section: "Scoring", label: "Shots", away: a.shots, home: h.shots },
    { key: "sog", section: "Scoring", label: "Shots on goal", away: a.sog, home: h.sog },
    {
      key: "shp",
      section: "Scoring",
      label: "Shooting %",
      away: pctOf(a.goals, a.shots),
      home: pctOf(h.goals, h.shots),
      pct: true,
    },
    {
      key: "pp",
      section: "Scoring",
      label: "Man-up",
      away: a.ppo ? [a.ppg, a.ppo] : a.ppg,
      home: h.ppo ? [h.ppg, h.ppo] : h.ppg,
    },
  ];
  if (ps) {
    const fo = ps.faceoffs[0] + ps.faceoffs[1];
    out.push(
      {
        key: "fo",
        section: "Possession",
        label: "Faceoffs",
        away: [ps.faceoffs[0], fo],
        home: [ps.faceoffs[1], fo],
      },
      {
        key: "fop",
        section: "Possession",
        label: "Faceoff %",
        away: pctOf(ps.faceoffs[0], fo),
        home: pctOf(ps.faceoffs[1], fo),
        pct: true,
      },
    );
  }
  out.push({ key: "gb", section: "Possession", label: "Ground balls", away: a.gb, home: h.gb });
  if (ps && ps.clears[0][1] + ps.clears[1][1] > 0)
    out.push({
      key: "cl",
      section: "Possession",
      label: "Clears",
      away: ps.clears[0],
      home: ps.clears[1],
    });
  out.push(
    { key: "to", section: "Possession", label: "Turnovers", away: a.to, home: h.to },
    { key: "ct", section: "Possession", label: "Caused turnovers", away: a.ct, home: h.ct },
    { key: "sv", section: "Goalie", label: "Saves", away: a.saves, home: h.saves },
    {
      key: "svp",
      section: "Goalie",
      label: "Save %",
      // saves over shots on goal faced
      away: pctOf(a.saves, a.saves + a.ga),
      home: pctOf(h.saves, h.saves + h.ga),
      pct: true,
    },
    { key: "pen", section: "Penalties", label: "Penalties", away: a.pen, home: h.pen },
    {
      key: "pim",
      section: "Penalties",
      label: "Penalty time",
      away: a.penSec,
      home: h.penSec,
    },
  );
  return out;
}

/** Team stats: away | stat | home by section, the better side lit, a bar for the split. */
export function ClaxTeamStats({ game, file }: { game: ClaxGame; file: ClaxGameFile }) {
  if (!file.box) return null;
  const all = rows(file);
  const sections = [...new Set(all.map((r) => r.section))];
  return (
    <Panel padded={false}>
      <PanelHeader title="Team stats" />
      <div className="flex items-center justify-between border-b border-line/10 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-mute">
        <span className="flex items-center gap-2">
          <ClaxRankedLogo side={game.away} className="size-5" />
          {game.away.team.abbr}
        </span>
        <span className="flex items-center gap-2">
          {game.home.team.abbr}
          <ClaxRankedLogo side={game.home} className="size-5" />
        </span>
      </div>
      {sections.map((sec) => (
        <div key={sec} className="border-b border-line/10 last:border-b-0">
          <p className="label-mono px-4 pt-3">{sec}</p>
          <div className="divide-y divide-line/5">
            {all
              .filter((r) => r.section === sec)
              .map((r) => {
                const a = size(r.away);
                const h = size(r.home);
                const total = a + h;
                const aLead = LOWER_BETTER.has(r.key) ? a < h : a > h;
                const hLead = LOWER_BETTER.has(r.key) ? h < a : h > a;
                const text = (v: Val) =>
                  r.key === "pim" && typeof v === "number" ? mmss(v) : show(v, r.pct);
                return (
                  <div key={r.key} className="px-4 py-2">
                    <div className="flex items-center font-mono text-[12px] tabular-nums">
                      <span
                        className={`w-20 ${aLead ? "font-semibold text-foreground" : "text-mute"}`}
                      >
                        {text(r.away)}
                      </span>
                      <span className="flex-1 text-center font-sans text-xs text-mute">
                        {r.label}
                      </span>
                      <span
                        className={`w-20 text-right ${hLead ? "font-semibold text-foreground" : "text-mute"}`}
                      >
                        {text(r.home)}
                      </span>
                    </div>
                    {total > 0 && !r.pct ? (
                      <div className="mt-1 flex h-1 gap-0.5 overflow-hidden rounded-full">
                        <div
                          className={aLead ? "bg-acc" : "bg-line/25"}
                          style={{ width: `${(100 * a) / total}%` }}
                        />
                        <div
                          className={hLead ? "bg-acc" : "bg-line/25"}
                          style={{ width: `${(100 * h) / total}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </div>
      ))}
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        {file.box.fromPlays
          ? "Counted from the NCAA play-by-play (the NCAA has no box score for this game)."
          : "The NCAA box score; faceoffs and clears are counted from its play-by-play."}
      </p>
    </Panel>
  );
}

/** One team's box score: skaters by points, then goalies. */
function TeamBox({
  game,
  side,
  team,
  file,
}: {
  game: ClaxGame;
  side: "away" | "home";
  team: ClaxBoxTeam;
  file: ClaxGameFile;
}) {
  const ps = file.plays.length ? claxPlayStats(file.plays, file.box) : null;
  const players = team.players
    .filter((p) => p[2] + p[3] + p[4] + p[6] + p[7] + p[8] + p[9] > 0 || foOf(ps!, p[1]))
    .sort((x, y) => y[2] + y[3] - (x[2] + x[3]) || y[2] - x[2] || y[4] - x[4]);
  const showFo = Boolean(ps && players.some((p) => foOf(ps, p[1])));
  const th = "whitespace-nowrap px-1.5 py-1 text-right font-normal";
  const td = "whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums";
  return (
    <Panel padded={false}>
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <ClaxRankedLogo side={game[side]} className="size-6" />
            {game[side].team.short || game[side].team.name}
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full font-mono text-[12px]">
          <thead className="text-[10px] uppercase tracking-wider text-faint">
            <tr>
              <th className="sticky left-0 bg-panel px-3 py-1 text-left font-normal">Player</th>
              <th className={th}>G</th>
              <th className={th}>A</th>
              <th className={th}>Pts</th>
              <th className={th}>Sh</th>
              <th className={th}>SOG</th>
              <th className={th}>GB</th>
              <th className={th}>TO</th>
              <th className={th}>CT</th>
              {showFo ? <th className={th}>FO</th> : null}
              <th className={`${th} pr-3`}>Pen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {players.map((p) => {
              const fo = ps ? foOf(ps, p[1]) : undefined;
              return (
                <tr key={`${p[0]}-${p[1]}`}>
                  <td className="sticky left-0 max-w-[8.5rem] truncate whitespace-nowrap bg-panel px-3 py-1.5 font-sans text-[13px]">
                    {p[0] || !file.box?.fromPlays ? (
                      <span className="mr-1.5 font-mono text-[10px] text-faint">{p[0]}</span>
                    ) : null}
                    {p[1]}
                  </td>
                  <td className={`${td} ${p[2] ? "font-semibold text-foreground" : "text-mute"}`}>
                    {p[2]}
                  </td>
                  <td className={`${td} text-mute`}>{p[3]}</td>
                  <td className={`${td} font-semibold`}>{p[2] + p[3]}</td>
                  <td className={`${td} text-mute`}>{p[4]}</td>
                  <td className={`${td} text-mute`}>{p[5]}</td>
                  <td className={`${td} text-mute`}>{p[6]}</td>
                  <td className={`${td} text-mute`}>{p[7]}</td>
                  <td className={`${td} text-mute`}>{p[8]}</td>
                  {showFo ? (
                    <td className={`${td} text-mute`}>{fo ? `${fo[0]}-${fo[1]}` : ""}</td>
                  ) : null}
                  <td className={`${td} pr-3 text-mute`}>
                    {p[9] ? `${p[9]} (${mmss(p[10])})` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {team.goalies.length ? (
        <div className="overflow-x-auto border-t border-line/10">
          <table className="w-full font-mono text-[12px]">
            <thead className="text-[10px] uppercase tracking-wider text-faint">
              <tr>
                <th className="px-3 py-1 text-left font-normal">Goalie</th>
                <th className={th}>Min</th>
                <th className={th}>GA</th>
                <th className={th}>Sv</th>
                <th className={`${th} pr-3`}>Sv%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {team.goalies.map((g) => (
                <tr key={`${g[0]}-${g[1]}`}>
                  <td className="max-w-[10rem] truncate px-3 py-1.5 font-sans text-[13px]">
                    {g[0] ? (
                      <span className="mr-1.5 font-mono text-[10px] text-faint">{g[0]}</span>
                    ) : null}
                    {g[1]}
                  </td>
                  <td className={`${td} text-mute`}>{g[2] || "—"}</td>
                  <td className={`${td} text-mute`}>{g[3]}</td>
                  <td className={`${td} font-semibold`}>{g[4]}</td>
                  <td className={`${td} pr-3 text-mute`}>
                    {g[3] + g[4] ? `${Math.round((1000 * g[4]) / (g[3] + g[4])) / 10}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

/** Both teams' box scores (away first, as in the score box). */
export function ClaxBoxScores({ game, file }: { game: ClaxGame; file: ClaxGameFile }) {
  if (!file.box) return null;
  return (
    <div className="space-y-6">
      <TeamBox game={game} side="away" team={file.box.away} file={file} />
      <TeamBox game={game} side="home" team={file.box.home} file={file} />
    </div>
  );
}

const FILTERS = [
  ["all", "All plays"],
  ["goal", "Goals"],
  ["shot", "Shots"],
  ["fo", "Faceoffs"],
  ["to", "Turnovers"],
  ["pen", "Penalties"],
] as const;
type Filter = (typeof FILTERS)[number][0];
const keep = (f: Filter, k: ClaxPlayKind) =>
  f === "all" || f === k || (f === "shot" && k === "goal");
const periodName = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `OT${p - 4}`);

/** Every play by quarter with filters, the running score on goals (as on the PLL page). */
export function ClaxPlayByPlay({ game, file }: { game: ClaxGame; file: ClaxGameFile }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [period, setPeriod] = useState<number | "all">("all");
  const plays = file.plays
    .map((p, i) => ({ p, i, kind: playKind(p[3]) }))
    .filter(({ p }) => !/^End-of-period|at goalie for/i.test(p[3]));
  if (!plays.length) return null;
  const periods = [...new Set(plays.map(({ p }) => p[0]))].sort((a, b) => a - b);
  const shown = plays.filter(
    ({ p, kind }) => keep(filter, kind) && (period === "all" || p[0] === period),
  );
  const chip = (on: boolean) =>
    `rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wider ring-1 ${on ? "bg-acc/10 text-acc ring-acc/25" : "bg-panel2 text-mute ring-line/10 hover:text-acc"}`;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Play-by-play"
        aside={<span className="label-mono">{plays.length} plays</span>}
      />
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFilter(v)}
              aria-pressed={filter === v}
              className={chip(filter === v)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {(["all", ...periods] as (number | "all")[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              aria-pressed={period === p}
              className={chip(period === p)}
            >
              {p === "all" ? "Whole game" : periodName(p)}
            </button>
          ))}
        </div>
        <ul className="max-h-[640px] divide-y divide-line/5 overflow-y-auto">
          {shown.map(({ p, i, kind }, n) => {
            const side = p[2] === 1 ? game.home : p[2] === 0 ? game.away : null;
            const goal = kind === "goal";
            const newPeriod = n === 0 || shown[n - 1].p[0] !== p[0];
            return (
              <li key={i}>
                {newPeriod && period === "all" ? (
                  <div className="bg-panel2 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-faint">
                    {p[0] <= 4 ? `Quarter ${p[0]}` : periodName(p[0])}
                  </div>
                ) : null}
                <div className="flex items-center gap-3 px-2 py-2 text-sm">
                  <span className="w-14 shrink-0 font-mono text-[10px] uppercase tracking-wider text-faint">
                    {periodName(p[0])} {p[1]}
                  </span>
                  {side ? (
                    <ClaxRankedLogo side={side} className="size-5 shrink-0" />
                  ) : (
                    <span className="size-5 shrink-0" />
                  )}
                  <span className={`min-w-0 flex-1 ${goal ? "font-semibold" : "text-mute"}`}>
                    {goal ? (
                      <span className="mr-2 rounded bg-acc/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-acc">
                        Goal
                      </span>
                    ) : null}
                    {p[3]}
                  </span>
                  {p[4] !== null && p[5] !== null ? (
                    <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums">
                      {p[5]}–{p[4]}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="font-mono text-[10px] text-faint">
          Play-by-play as the NCAA publishes it on its game center.
        </p>
      </div>
    </Panel>
  );
}

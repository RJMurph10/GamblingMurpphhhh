import { useMemo } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { NllHeadshot, NllPlayerLink } from "@/components/nll/NllPlayerBits";
import type { NllTeam } from "@/lib/nll/nll";
import { ageOn, gaa, nllTeamByCode, savePct, type NllPlayerRow } from "@/lib/nll/nll-players";
import { useNllPlayers } from "@/lib/nll/use-nll";

const GROUPS: [string, string][] = [
  ["F", "Forwards"],
  ["T", "Transition"],
  ["D", "Defense"],
  ["G", "Goalies"],
];

/** A team's players for a season: photo, number, size, age and regular-season line, by position. */
export function NllRoster({
  season,
  team,
  teams,
}: {
  season: number;
  team: NllTeam;
  teams?: NllTeam[];
}) {
  const q = useNllPlayers(season);
  const roster = useMemo(
    () =>
      (q.data?.players ?? [])
        .filter((p) => nllTeamByCode(teams, p.t)?.id === team.id)
        .sort((a, b) => b.pts - a.pts || b.gp - a.gp || (b.gk?.secs ?? 0) - (a.gk?.secs ?? 0)),
    [q.data, teams, team.id],
  );
  if (q.isLoading)
    return <p className="py-6 text-center font-mono text-xs text-mute">Loading roster…</p>;
  if (!roster.length)
    return (
      <p className="py-6 text-center font-mono text-xs text-mute">No roster for this season.</p>
    );
  const groups = GROUPS.map(
    ([pos, label]) => [label, roster.filter((p) => (p.pos ?? "F") === pos)] as const,
  ).concat([["Other", roster.filter((p) => !GROUPS.some(([g]) => g === (p.pos ?? "F")))]]);
  return (
    <>
      {groups
        .filter(([, ps]) => ps.length)
        .map(([label, ps]) => (
          <Panel key={label} padded={false}>
            <PanelHeader title={label} aside={<span className="label-mono">{ps.length}</span>} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                    <th className="px-4 py-2 text-left font-normal">Player</th>
                    <th className="px-2 py-2 text-right font-normal">Ht</th>
                    <th className="px-2 py-2 text-right font-normal">Age</th>
                    <th className="px-2 py-2 text-right font-normal">GP</th>
                    {label === "Goalies"
                      ? ["W-L", "SV%", "GAA"].map((h) => (
                          <th key={h} className="px-2 py-2 text-right font-normal">
                            {h}
                          </th>
                        ))
                      : ["G", "A", "PTS", "LB"].map((h) => (
                          <th key={h} className="px-2 py-2 text-right font-normal">
                            {h}
                          </th>
                        ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/5">
                  {ps.map((p) => (
                    <Row key={p.id} p={p} goalie={label === "Goalies"} />
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ))}
    </>
  );
}

function Row({ p, goalie }: { p: NllPlayerRow; goalie: boolean }) {
  const td = "px-2 py-1.5 text-right font-mono tabular-nums text-mute";
  const age = ageOn(p.dob);
  return (
    <tr className="hover:bg-line/5">
      <td className="px-4 py-1.5">
        <span className="flex items-center gap-2">
          <NllHeadshot src={p.img} name={p.n} className="size-8" />
          <span className="w-6 font-mono text-[11px] text-faint">{p.no ? `#${p.no}` : ""}</span>
          <NllPlayerLink id={p.id} name={p.n} className="truncate font-medium" />
        </span>
      </td>
      <td className={td}>{p.ht ?? "—"}</td>
      <td className={td}>{age ?? "—"}</td>
      <td className={td}>{goalie ? (p.gk?.gp ?? 0) : p.gp}</td>
      {goalie ? (
        <>
          <td className={td}>{p.gk ? `${p.gk.w}-${p.gk.l}` : "—"}</td>
          <td className={`${td} font-semibold text-foreground`}>
            {p.gk ? savePct(p.gk.sv, p.gk.ga) : "—"}
          </td>
          <td className={td}>{p.gk ? gaa(p.gk.ga, p.gk.secs) : "—"}</td>
        </>
      ) : (
        <>
          <td className={td}>{p.g}</td>
          <td className={td}>{p.a}</td>
          <td className={`${td} font-semibold text-foreground`}>{p.pts}</td>
          <td className={td}>{p.lb}</td>
        </>
      )}
    </tr>
  );
}

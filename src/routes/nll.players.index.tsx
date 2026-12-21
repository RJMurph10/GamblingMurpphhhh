import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { NllSourceNote } from "@/components/nll/NllBits";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { NllCodeLogo, NllHeadshot, NllPlayerLink } from "@/components/nll/NllPlayerBits";
import { nllSeasonLabel, nllSeasonOf } from "@/lib/nll/nll";
import {
  gaa,
  NLL_PLAYER_SEASONS,
  nllGoalieLeaders,
  nllLeaders,
  savePct,
  type NllLeaderStat,
} from "@/lib/nll/nll-players";
import { useNllAllTeams, useNllPlayers } from "@/lib/nll/use-nll";

export const Route = createFileRoute("/nll/players/")({
  head: () => ({ meta: [{ title: "Players — GamblingNLL" }] }),
  component: NllPlayersPage,
});

const BOARDS: [NllLeaderStat | "gk", string][] = [
  ["pts", "Points"],
  ["g", "Goals"],
  ["a", "Assists"],
  ["sog", "Shots"],
  ["lb", "Loose balls"],
  ["ct", "Caused TO"],
  ["blk", "Blocks"],
  ["pim", "PIM"],
  ["gk", "Goalies"],
];

function NllPlayersPage() {
  const [season, setSeason] = useState(nllSeasonOf());
  const [board, setBoard] = useState<NllLeaderStat | "gk">("pts");
  const [perGame, setPerGame] = useState(false);
  const [team, setTeam] = useState<string>("");
  const [search, setSearch] = useState("");
  const q = useNllPlayers(season);
  // logos from every season ESPN lists, so moved or folded teams keep theirs
  const teams = useNllAllTeams();
  const all = useMemo(() => q.data?.players ?? [], [q.data]);
  const codes = useMemo(
    () =>
      [
        ...new Set(
          all
            .filter((p) => p.gp)
            .map((p) => p.t)
            .filter(Boolean) as string[],
        ),
      ].sort(),
    [all],
  );
  const list = useMemo(() => {
    const pool = all.filter(
      (p) =>
        (!team || p.t === team) &&
        (!search || p.n.toLowerCase().includes(search.trim().toLowerCase())),
    );
    return (board === "gk" ? nllGoalieLeaders(pool) : nllLeaders(pool, board, perGame)).slice(
      0,
      50,
    );
  }, [all, board, perGame, team, search]);
  const label = BOARDS.find(([k]) => k === board)?.[1];

  return (
    <>
      <PageTitle eyebrow="National Lacrosse League" title="Players" />
      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={[...NLL_PLAYER_SEASONS]
          .sort((a, b) => b - a)
          .map((y) => ({ value: String(y), label: `${nllSeasonLabel(y)} Season` }))}
      />
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/5 px-4 py-3">
          <div className="flex flex-wrap gap-1">
            {BOARDS.map(([k, l]) => (
              <button
                key={k}
                onClick={() => setBoard(k)}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${board === k ? "bg-acc text-black" : "text-mute hover:bg-line/5 hover:text-foreground"}`}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {board !== "gk" ? (
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-mute">
                <input
                  type="checkbox"
                  checked={perGame}
                  onChange={(e) => setPerGame(e.target.checked)}
                />
                Per game
              </label>
            ) : null}
            <select
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              className="rounded-md border border-line/10 bg-transparent px-2 py-1 font-mono text-[11px]"
            >
              <option value="">All teams</option>
              {codes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a player"
              className="w-36 rounded-md border border-line/10 bg-transparent px-2 py-1 text-xs"
            />
          </div>
        </div>
        {q.isLoading ? (
          <p className="py-8 text-center font-mono text-xs text-mute">Loading players…</p>
        ) : !list.length ? (
          <p className="py-8 text-center font-mono text-xs text-mute">
            {q.data ? "No players match." : "No player stats for this season yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="w-8 px-4 py-2 text-left font-normal">#</th>
                  <th className="px-2 py-2 text-left font-normal">Player</th>
                  <th className="px-2 py-2 text-right font-normal">GP</th>
                  {board === "gk"
                    ? ["W-L", "SV", "GA", "SV%", "GAA"].map((h) => (
                        <th key={h} className="px-2 py-2 text-right font-normal">
                          {h}
                        </th>
                      ))
                    : ["G", "A", "PTS", "SOG", "LB", "CT"].map((h) => (
                        <th key={h} className="px-2 py-2 text-right font-normal">
                          {h}
                        </th>
                      ))}
                  {board !== "gk" ? (
                    <th className="px-4 py-2 text-right font-normal text-acc">
                      {label}
                      {perGame ? " /g" : ""}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {list.map((p, i) => (
                  <tr key={p.id} className="hover:bg-line/5">
                    <td className="px-4 py-1.5 font-mono text-[11px] text-faint">{i + 1}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-2">
                        <NllHeadshot src={p.img} name={p.n} className="size-7" />
                        <NllCodeLogo teams={teams} code={p.t} className="size-4" />
                        <NllPlayerLink id={p.id} name={p.n} className="truncate font-medium" />
                        {p.pos ? (
                          <span className="font-mono text-[10px] text-faint">{p.pos}</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                      {board === "gk" ? p.gk?.gp : p.gp}
                    </td>
                    {board === "gk" && p.gk ? (
                      <>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                          {p.gk.w}-{p.gk.l}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                          {p.gk.sv}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                          {p.gk.ga}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                          {savePct(p.gk.sv, p.gk.ga)}
                        </td>
                        <td className="px-4 py-1.5 text-right font-mono tabular-nums text-mute">
                          {gaa(p.gk.ga, p.gk.secs)}
                        </td>
                      </>
                    ) : (
                      <>
                        {(["g", "a", "pts", "sog", "lb", "ct"] as const).map((k) => (
                          <td
                            key={k}
                            className="px-2 py-1.5 text-right font-mono tabular-nums text-mute"
                          >
                            {p[k]}
                          </td>
                        ))}
                        <td className="px-4 py-1.5 text-right font-mono font-semibold tabular-nums">
                          {perGame && board !== "gk"
                            ? (p[board] / p.gp).toFixed(2)
                            : board !== "gk"
                              ? p[board]
                              : ""}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="mt-3 font-mono text-[10px] text-faint">
        Regular season. Stats and photos from the NLL's own stats feed, refreshed every morning.
        {board === "gk" ? " Goalies with at least a third of the leader's minutes." : ""}
        {perGame ? " Per game needs 5+ games." : ""}
      </p>
      <NllSourceNote />
    </>
  );
}

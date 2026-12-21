import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { NllSourceNote } from "@/components/nll/NllBits";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { NllCodeLogo, NllHeadshot } from "@/components/nll/NllPlayerBits";
import { nllSeasonLabel, nllSeasonOf, type NllTeam } from "@/lib/nll/nll";
import {
  ageOn,
  gaa,
  isGoalieRow,
  nllTeamByCode,
  posName,
  savePct,
  type NllLogGame,
} from "@/lib/nll/nll-players";
import { useNllAllTeams, useNllPlayer } from "@/lib/nll/use-nll";

export const Route = createFileRoute("/nll/players/$playerId")({
  head: () => ({ meta: [{ title: "Player — GamblingNLL" }] }),
  component: NllPlayerPage,
});

const SK = ["g", "a", "pts", "sog", "lb", "to", "ct", "blk", "pim"] as const;
const SK_LABEL: Record<(typeof SK)[number], string> = {
  g: "G",
  a: "A",
  pts: "PTS",
  sog: "SOG",
  lb: "LB",
  to: "TO",
  ct: "CT",
  blk: "BLK",
  pim: "PIM",
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const th = "px-2 py-2 text-right font-normal";
const td = "px-2 py-1.5 text-right font-mono tabular-nums text-mute";

/** Totals of a set of games (used for playoff rows, which the season file leaves out). */
function sumGames(gs: NllLogGame[]) {
  const t = {
    gp: gs.length,
    w: 0,
    l: 0,
    sv: 0,
    ga: 0,
    secs: 0,
    ...Object.fromEntries(SK.map((k) => [k, 0])),
  } as Record<string, number>;
  for (const g of gs) {
    for (const k of SK) t[k] += g[k];
    t.sv += g.sv;
    t.ga += g.ga;
    t.secs += g.secs;
    if (g.secs && g.for > g.against) t.w++;
    else if (g.secs) t.l++;
  }
  return t;
}

function NllPlayerPage() {
  const { playerId } = Route.useParams();
  const id = Number(playerId);
  const q = useNllPlayer(id);
  // logos from every season ESPN lists, so moved or folded teams keep theirs
  const teams = useNllAllTeams();
  const seasons = useMemo(() => q.data ?? [], [q.data]);
  const latest = seasons[seasons.length - 1];
  const [pick, setPick] = useState<number | null>(null);
  const logSeason = pick ?? latest?.season ?? nllSeasonOf();

  if (!latest)
    return (
      <Panel>
        <p className="py-8 text-center font-mono text-xs text-mute">
          {q.isLoading ? "Loading player…" : "Player not found."}
        </p>
      </Panel>
    );

  // bio from the newest season that has one
  const bio = [...seasons].reverse().find((s) => s.row.img || s.row.ht)?.row ?? latest.row;
  const p = latest.row;
  const goalie = seasons.some((s) => isGoalieRow(s.row));
  const team = nllTeamByCode(teams, p.t);
  const age = ageOn(bio.dob);
  const facts = [
    posName(p.pos),
    bio.no ? `#${bio.no}` : null,
    bio.ht ? `${bio.ht}${bio.wt ? ` · ${bio.wt} lb` : ""}` : null,
    age != null ? `Age ${age}` : null,
    bio.home ? bio.home : null,
    bio.shoots ? `Shoots ${bio.shoots}` : null,
  ].filter(Boolean);
  const cur = latest.row;
  const cards: [string, string | number][] =
    goalie && cur.gk
      ? [
          ["GP", cur.gk.gp],
          ["W-L", `${cur.gk.w}-${cur.gk.l}`],
          ["SV%", savePct(cur.gk.sv, cur.gk.ga)],
          ["GAA", gaa(cur.gk.ga, cur.gk.secs)],
        ]
      : [
          ["GP", cur.gp],
          ["G", cur.g],
          ["A", cur.a],
          ["PTS", cur.pts],
          ["PTS/G", cur.gp ? (cur.pts / cur.gp).toFixed(2) : "—"],
        ];
  const log = seasons.find((s) => s.season === logSeason)?.games ?? [];

  return (
    <div className="space-y-4">
      <Panel className="p-4 sm:p-6">
        <div className="flex items-center gap-4">
          <NllHeadshot src={bio.img} name={p.n} className="size-20 sm:size-24" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-semibold sm:text-3xl">{p.n}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mute">
              {team ? (
                <Link
                  to="/nll/teams/$teamId"
                  params={{ teamId: team.id }}
                  className="flex items-center gap-1.5 hover:text-acc"
                >
                  <NllCodeLogo teams={teams} code={p.t} className="size-5" />
                  {team.name}
                </Link>
              ) : (
                <span className="flex items-center gap-1.5">
                  <NllCodeLogo teams={teams} code={p.t} className="size-5" />
                  {p.t}
                </span>
              )}
            </div>
            <p className="mt-1 font-mono text-[11px] text-faint">{facts.join(" · ")}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-5">
          {cards.map(([l, v]) => (
            <div key={l} className="rounded-lg bg-line/5 px-3 py-2 text-center">
              <div className="font-mono text-lg font-semibold tabular-nums">{v}</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{l}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 font-mono text-[10px] text-faint">
          {nllSeasonLabel(latest.season)} regular season
        </p>
      </Panel>

      <Panel padded={false}>
        <PanelHeader title="By season" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 text-left font-normal">Season</th>
                <th className="px-2 py-2 text-left font-normal">Team</th>
                <th className={th}>GP</th>
                {goalie
                  ? ["W-L", "SV", "GA", "SV%", "GAA", "MIN"].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))
                  : SK.map((k) => (
                      <th key={k} className={th}>
                        {SK_LABEL[k]}
                      </th>
                    ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {seasons.flatMap((s) => {
                const po = s.games.filter((g) => g.playoffs);
                const teamsPlayed = [
                  ...new Set(s.games.filter((g) => !g.playoffs).map((g) => g.team)),
                ];
                const rows: {
                  key: string;
                  label: string;
                  codes: string[];
                  t: Record<string, number>;
                }[] = [];
                const r = s.row;
                rows.push({
                  key: `${s.season}`,
                  label: nllSeasonLabel(s.season),
                  codes: teamsPlayed.length ? teamsPlayed : [r.t ?? ""],
                  t: goalie
                    ? {
                        gp: r.gk?.gp ?? 0,
                        w: r.gk?.w ?? 0,
                        l: r.gk?.l ?? 0,
                        sv: r.gk?.sv ?? 0,
                        ga: r.gk?.ga ?? 0,
                        secs: r.gk?.secs ?? 0,
                      }
                    : ({ gp: r.gp, ...Object.fromEntries(SK.map((k) => [k, r[k]])) } as Record<
                        string,
                        number
                      >),
                });
                if (po.length)
                  rows.push({
                    key: `${s.season}-po`,
                    label: `${nllSeasonLabel(s.season)} playoffs`,
                    codes: [...new Set(po.map((g) => g.team))],
                    t: sumGames(po),
                  });
                return rows.map((row) => (
                  <tr key={row.key}>
                    <td className="whitespace-nowrap px-4 py-1.5 font-mono text-xs">{row.label}</td>
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-1">
                        {row.codes.map((c) => (
                          <NllCodeLogo key={c} teams={teams} code={c} className="size-5" />
                        ))}
                      </span>
                    </td>
                    <td className={td}>{row.t.gp}</td>
                    {goalie ? (
                      <>
                        <td className={td}>
                          {row.t.w}-{row.t.l}
                        </td>
                        <td className={td}>{row.t.sv}</td>
                        <td className={td}>{row.t.ga}</td>
                        <td className={`${td} font-semibold text-foreground`}>
                          {savePct(row.t.sv, row.t.ga)}
                        </td>
                        <td className={td}>{gaa(row.t.ga, row.t.secs)}</td>
                        <td className={td}>{Math.round(row.t.secs / 60)}</td>
                      </>
                    ) : (
                      SK.map((k) => (
                        <td
                          key={k}
                          className={`${td} ${k === "pts" ? "font-semibold text-foreground" : ""}`}
                        >
                          {row.t[k]}
                        </td>
                      ))
                    )}
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {seasons.length > 1 ? (
        <SeasonSelect
          value={String(logSeason)}
          onChange={(v) => setPick(Number(v))}
          options={seasons
            .map((s) => s.season)
            .sort((a, b) => b - a)
            .map((y) => ({ value: String(y), label: `${nllSeasonLabel(y)} Season` }))}
        />
      ) : null}
      <Panel padded={false}>
        <PanelHeader
          title="Game log"
          aside={<span className="label-mono">{nllSeasonLabel(logSeason)}</span>}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 text-left font-normal">Date</th>
                <th className="px-2 py-2 text-left font-normal">Game</th>
                {goalie
                  ? ["MIN", "SV", "GA", "SV%"].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))
                  : SK.map((k) => (
                      <th key={k} className={th}>
                        {SK_LABEL[k]}
                      </th>
                    ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {[...log].reverse().map((g) => (
                <LogRow key={g.match} g={g} teams={teams} goalie={goalie} />
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <NllSourceNote />
    </div>
  );
}

function LogRow({ g, teams, goalie }: { g: NllLogGame; teams?: NllTeam[]; goalie: boolean }) {
  // away score logo @ logo home score; his team's score in bold
  const away = g.home
    ? { code: g.opp, s: g.against, us: false }
    : { code: g.team, s: g.for, us: true };
  const home = g.home
    ? { code: g.team, s: g.for, us: true }
    : { code: g.opp, s: g.against, us: false };
  const d = new Date(g.date);
  return (
    <tr>
      <td className="whitespace-nowrap px-4 py-1.5 font-mono text-[11px] text-mute">
        {d.toLocaleDateString("en-US", { month: "numeric", day: "numeric" })}
        {g.playoffs ? <span className="ml-1 text-acc">PO</span> : null}
      </td>
      <td className="whitespace-nowrap px-2 py-1.5">
        <span className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
          <span className={away.us ? "font-semibold" : "text-mute"}>{away.s}</span>
          <NllCodeLogo teams={teams} code={away.code} className="size-5" />
          <span className="text-faint">@</span>
          <NllCodeLogo teams={teams} code={home.code} className="size-5" />
          <span className={home.us ? "font-semibold" : "text-mute"}>{home.s}</span>
          {g.ot ? <span className="text-[10px] text-faint">OT</span> : null}
        </span>
      </td>
      {goalie ? (
        g.secs ? (
          <>
            <td className={td}>{mmss(g.secs)}</td>
            <td className={`${td} font-semibold text-foreground`}>{g.sv}</td>
            <td className={td}>{g.ga}</td>
            <td className={td}>{savePct(g.sv, g.ga)}</td>
          </>
        ) : (
          <td colSpan={4} className={td}>
            —
          </td>
        )
      ) : (
        SK.map((k) => (
          <td key={k} className={`${td} ${k === "pts" ? "font-semibold text-foreground" : ""}`}>
            {g[k]}
          </td>
        ))
      )}
    </tr>
  );
}

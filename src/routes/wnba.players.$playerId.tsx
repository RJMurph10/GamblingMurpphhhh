/**
 * A WNBA player's page, laid out like the PLL's: name and club, a bio line, the season picker, four stat
 * cards, then the game log (date, the matchup with both logos and the winning score in bold, her line).
 * From ESPN's athlete bio and game log (regular season and playoffs).
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { WnbaLogo } from "@/components/wnba/WnbaBits";
import type { WnbaPlayerGame } from "@/lib/wnba/wnba";
import { useWnbaPlayer } from "@/lib/wnba/use-wnba";

export const Route = createFileRoute("/wnba/players/$playerId")({
  head: () => ({ meta: [{ title: "Player — GamblingWNBA" }] }),
  component: WnbaPlayerPage,
});

const n = (v: string | undefined) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
/** "8-15" → [8, 15]. */
const made = (v: string | undefined): [number, number] => {
  const [m, a] = String(v ?? "")
    .split("-")
    .map(Number);
  return [m || 0, a || 0];
};
const pct = (m: number, a: number) => (a ? `${((100 * m) / a).toFixed(1)}%` : "—");
const per = (v: number, gp: number) => (gp ? (v / gp).toFixed(1) : "—");
const FG = "fieldGoalsMade-fieldGoalsAttempted";
const THREE = "threePointFieldGoalsMade-threePointFieldGoalsAttempted";
const FT = "freeThrowsMade-freeThrowsAttempted";

function Matchup({ g }: { g: WnbaPlayerGame }) {
  const done = g.homeScore != null && g.awayScore != null;
  const cls = (mine: number | null, theirs: number | null) =>
    done && mine! > theirs! ? "font-semibold text-foreground" : "text-mute";
  const team = (id: string, abbr: string) => ({ id, abbr, logo: "", name: abbr });
  return (
    <Link to="/wnba/games/$gameId" params={{ gameId: g.id }} className="block hover:text-acc">
      <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
        <span className="flex items-center justify-end gap-1.5">
          <span className={`w-7 text-right ${cls(g.awayScore, g.homeScore)}`}>
            {done ? g.awayScore : ""}
          </span>
          <WnbaLogo team={team(g.awayId, g.awayAbbr)} className="size-5" />
        </span>
        <span className="font-sans text-[11px] text-faint">@</span>
        <span className="flex items-center gap-1.5">
          <WnbaLogo team={team(g.homeId, g.homeAbbr)} className="size-5" />
          <span className={`w-7 text-left ${cls(g.homeScore, g.awayScore)}`}>
            {done ? g.homeScore : ""}
          </span>
        </span>
      </span>
    </Link>
  );
}

function WnbaPlayerPage() {
  const { playerId } = Route.useParams();
  const [picked, setPicked] = useState<number | undefined>(undefined);
  const q = useWnbaPlayer(playerId, picked);
  const p = q.data;
  const games = useMemo(() => p?.log ?? [], [p]);
  const t = useMemo(() => {
    const z = { gp: 0, min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0 };
    const sh = { fg: [0, 0], three: [0, 0], ft: [0, 0] };
    for (const g of games) {
      if (g.type !== "reg") continue;
      z.gp += 1;
      z.min += n(g.stats.minutes);
      z.pts += n(g.stats.points);
      z.reb += n(g.stats.totalRebounds);
      z.ast += n(g.stats.assists);
      z.stl += n(g.stats.steals);
      z.blk += n(g.stats.blocks);
      z.to += n(g.stats.turnovers);
      for (const [k, key] of [
        ["fg", FG],
        ["three", THREE],
        ["ft", FT],
      ] as const) {
        const [m, a] = made(g.stats[key]);
        sh[k][0] += m;
        sh[k][1] += a;
      }
    }
    return { ...z, sh };
  }, [games]);
  if (q.isLoading)
    return (
      <Panel>
        <p className="py-8 text-center font-mono text-xs text-mute">Loading…</p>
      </Panel>
    );
  if (!p?.name)
    return (
      <Panel>
        <p className="py-8 text-center font-mono text-xs text-mute">
          ESPN has no page for this player right now.{" "}
          <Link to="/wnba/players" className="text-acc">
            All players →
          </Link>
        </p>
      </Panel>
    );
  const team = p.teamId ? { id: p.teamId, abbr: "", logo: "", name: p.teamName ?? "" } : undefined;
  const bits = [
    p.jersey ? `#${p.jersey}` : null,
    p.position ?? null,
    p.experience ?? null,
    [p.height, p.weight].filter(Boolean).join(" · ") || null,
    p.age ? `Age ${p.age}` : null,
    p.college ?? null,
    p.hometown ?? null,
    p.draft ?? null,
  ].filter(Boolean);
  const rows = [...games].reverse();
  const playoffs = games.some((g) => g.type === "post");
  return (
    <>
      <PageTitle
        eyebrow={`WNBA ${p.season}${p.teamName ? ` · ${p.teamName}` : ""}`}
        title={p.name}
        leading={
          team ? (
            <Link to="/wnba/teams/$teamId" params={{ teamId: team.id }}>
              <WnbaLogo team={team} className="size-12 shrink-0 sm:size-14" />
            </Link>
          ) : undefined
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-mute">
        {bits.map((b, i) => (
          <span key={i}>{b}</span>
        ))}
      </div>
      {p.seasons.length > 1 ? (
        <SeasonSelect
          value={String(p.season)}
          onChange={(v) => setPicked(Number(v))}
          options={p.seasons.map((y) => ({ value: String(y), label: `${y} Season` }))}
        />
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Points per game"
          value={per(t.pts, t.gp)}
          note={`${t.gp} games · ${per(t.min, t.gp)} minutes`}
        />
        <StatCard
          label="Rebounds per game"
          value={per(t.reb, t.gp)}
          note={`${per(t.blk, t.gp)} blocks · ${per(t.stl, t.gp)} steals`}
        />
        <StatCard
          label="Assists per game"
          value={per(t.ast, t.gp)}
          note={`${per(t.to, t.gp)} turnovers`}
        />
        <StatCard
          label="Field goal %"
          value={pct(t.sh.fg[0], t.sh.fg[1])}
          note={`3P ${pct(t.sh.three[0], t.sh.three[1])} · FT ${pct(t.sh.ft[0], t.sh.ft[1])}`}
        />
      </div>

      <Panel padded={false} className="mt-6">
        <PanelHeader
          title="Game log"
          aside={<span className="label-mono">{games.length} games</span>}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 text-left font-normal">Date</th>
                <th className="px-2 py-2 text-center font-normal">Game</th>
                {["Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TO", "FG", "3PT", "FT"].map((h) => (
                  <th key={h} className="px-2 py-2 font-normal last:pr-4">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5 font-mono tabular-nums">
              {rows.map((g) => {
                const [mm, dd] = g.date.slice(5, 10).split("-").map(Number);
                const s = g.stats;
                return (
                  <tr key={g.id} className="text-right hover:bg-line/5">
                    <td className="px-4 py-1.5 text-left text-mute">
                      {mm}/{dd}
                      {g.type === "post" ? (
                        <span className="ml-1 text-[9px] uppercase text-faint">PO</span>
                      ) : null}
                    </td>
                    <td className="px-2 py-1.5">
                      <Matchup g={g} />
                    </td>
                    <td className="px-2 py-1.5 text-mute">{s.minutes ?? "—"}</td>
                    <td className="px-2 py-1.5 font-semibold">{s.points ?? "—"}</td>
                    <td className="px-2 py-1.5">{s.totalRebounds ?? "—"}</td>
                    <td className="px-2 py-1.5">{s.assists ?? "—"}</td>
                    <td className="px-2 py-1.5">{s.steals ?? "—"}</td>
                    <td className="px-2 py-1.5">{s.blocks ?? "—"}</td>
                    <td className="px-2 py-1.5">{s.turnovers ?? "—"}</td>
                    <td className="px-2 py-1.5">{s[FG] ?? "—"}</td>
                    <td className="px-2 py-1.5">{s[THREE] ?? "—"}</td>
                    <td className="px-2 py-1.5 pr-4">{s[FT] ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-2 font-mono text-[10px] text-faint">
          From ESPN&apos;s game log. The cards are regular-season averages
          {playoffs ? "; playoff games are marked PO" : ""}.
        </p>
      </Panel>
    </>
  );
}

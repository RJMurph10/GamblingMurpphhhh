/**
 * A men's college lacrosse player's page (owner, Dec 20): name, number, position and school, the season
 * dropdown (the seasons his team's box scores have him, 2022 on), his season line, then every game. Built
 * from the NCAA box scores of his team's games; faceoffs from the play-by-play.
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { claxSeasons, hasScore } from "@/lib/clax/clax";
import { CLAX_PBP_FIRST, claxPlayerGames, useClaxGameFiles } from "@/lib/clax/clax-pbp";
import { useClaxSeason, useClaxShownSeason } from "@/lib/clax/use-clax";

export const Route = createFileRoute("/clax/players/$teamId/$player")({
  validateSearch: (search: Record<string, unknown>): { season?: number } => ({
    season: Number(search.season) || undefined,
  }),
  head: () => ({ meta: [{ title: "Player — GamblingCLAX" }] }),
  component: ClaxPlayerPage,
});

const POS: Record<string, string> = {
  A: "Attack",
  M: "Midfield",
  MF: "Midfield",
  D: "Defense",
  LSM: "Long-stick midfield",
  SSDM: "Short-stick defensive midfield",
  DM: "Defensive midfield",
  FO: "Faceoff",
  G: "Goalie",
  GK: "Goalie",
};

const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "—");

function Box({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="glass p-3">
      <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</div>
      <div className="mt-1 font-disp text-2xl font-semibold tabular-nums">{value}</div>
      {sub ? <div className="font-mono text-[10px] text-mute">{sub}</div> : null}
    </div>
  );
}

function ClaxPlayerPage() {
  const { teamId, player } = Route.useParams();
  const { season: asked } = Route.useSearch();
  const shown = useClaxShownSeason();
  const [picked, setSeason] = useState<number | null>(null);
  const season = picked ?? asked ?? shown.season;
  const { data, isLoading } = useClaxSeason(season);
  const games = useMemo(
    () =>
      data.games.filter(
        (g) =>
          (g.home.team.id === teamId || g.away.team.id === teamId) &&
          g.status === "final" &&
          hasScore(g),
      ),
    [data.games, teamId],
  );
  const { files, loading } = useClaxGameFiles(games);
  const p = useMemo(
    () => claxPlayerGames(teamId, player, games, files),
    [teamId, player, games, files],
  );
  const team = games[0]
    ? games[0].home.team.id === teamId
      ? games[0].home.team
      : games[0].away.team
    : undefined;
  const t = useMemo(() => {
    const z = {
      g: 0,
      a: 0,
      sh: 0,
      sog: 0,
      gb: 0,
      to: 0,
      ct: 0,
      foW: 0,
      foL: 0,
      sv: 0,
      ga: 0,
      gk: 0,
    };
    for (const x of p?.log ?? []) {
      z.g += x.g;
      z.a += x.a;
      z.sh += x.sh;
      z.sog += x.sog;
      z.gb += x.gb;
      z.to += x.to;
      z.ct += x.ct;
      z.foW += x.foW;
      z.foL += x.foL;
      if (x.saves != null) {
        z.sv += x.saves;
        z.ga += x.ga ?? 0;
        z.gk += 1;
      }
    }
    return z;
  }, [p]);
  const gp = p?.log.length ?? 0;
  const goalie = t.gk > 0 && t.gk >= gp / 2;
  const faceoff = t.foW + t.foL >= Math.max(20, 3 * gp);
  const fallbackName = player
    .split("-")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        {team ? <CbbLogo team={team} className="size-14 shrink-0 sm:size-16" /> : null}
        <div className="min-w-0">
          <PageTitle
            eyebrow={
              p?.number
                ? `#${p.number}${p.pos ? ` · ${POS[p.pos] ?? p.pos}` : ""}`
                : "Men's college lacrosse"
            }
            title={p?.name ?? fallbackName}
            under={
              team ? (
                <Link
                  to="/clax/teams/$teamId"
                  params={{ teamId }}
                  className="font-mono text-sm text-mute hover:text-acc"
                >
                  {team.name}
                </Link>
              ) : undefined
            }
          />
        </div>
      </div>
      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={claxSeasons()
          .filter((y) => y >= CLAX_PBP_FIRST)
          .map((y) => ({ value: String(y), label: `${y} Season` }))}
      />
      {!p ? (
        <Panel>
          <p className="py-8 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
            {isLoading || loading
              ? "Loading…"
              : season < CLAX_PBP_FIRST
                ? "The NCAA has no college lacrosse stats before 2022"
                : `No ${season} games for this player with this team.`}
          </p>
        </Panel>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {goalie ? (
              <>
                <Box label="Games" value={t.gk} />
                <Box label="Saves" value={t.sv} sub={`${(t.sv / t.gk).toFixed(1)} a game`} />
                <Box label="Save %" value={pct(t.sv, t.sv + t.ga)} />
                <Box label="GA / game" value={(t.ga / t.gk).toFixed(1)} sub={`${t.ga} allowed`} />
              </>
            ) : faceoff ? (
              <>
                <Box label="Games" value={gp} />
                <Box
                  label="Faceoff %"
                  value={pct(t.foW, t.foW + t.foL)}
                  sub={`${t.foW}-${t.foL}`}
                />
                <Box label="Ground balls" value={t.gb} sub={`${(t.gb / gp).toFixed(1)} a game`} />
                <Box label="Points" value={t.g + t.a} sub={`${t.g} G · ${t.a} A`} />
              </>
            ) : (
              <>
                <Box label="Games" value={gp} />
                <Box
                  label="Points"
                  value={t.g + t.a}
                  sub={`${((t.g + t.a) / gp).toFixed(1)} a game`}
                />
                <Box label="Goals" value={t.g} sub={`${t.sh ? pct(t.g, t.sh) : "—"} shooting`} />
                <Box label="Assists" value={t.a} />
                <Box label="Ground balls" value={t.gb} />
                <Box label="Caused TO" value={t.ct} />
                <Box label="Turnovers" value={t.to} />
                <Box label="Shots on goal" value={t.sog} sub={`of ${t.sh} shots`} />
              </>
            )}
          </div>
          <Panel padded={false}>
            <PanelHeader title="Game log" aside={<span className="label-mono">{season}</span>} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                    {[
                      "Date",
                      "Opponent",
                      "Result",
                      ...(goalie ? ["SV", "GA", "SV%"] : ["G", "A", "PTS", "SH", "GB", "TO", "CT"]),
                      ...(faceoff ? ["FO"] : []),
                    ].map((h) => (
                      <th key={h} className="px-3 py-2 font-normal first:px-4 last:px-4">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/5">
                  {[...p.log].reverse().map((x) => {
                    const opp = x.home ? x.game.away.team : x.game.home.team;
                    const us = x.home ? x.game.home.score! : x.game.away.score!;
                    const them = x.home ? x.game.away.score! : x.game.home.score!;
                    const cells = goalie
                      ? [
                          x.saves ?? "—",
                          x.ga ?? "—",
                          pct(x.saves ?? 0, (x.saves ?? 0) + (x.ga ?? 0)),
                        ]
                      : [x.g, x.a, x.g + x.a, x.sh, x.gb, x.to, x.ct];
                    return (
                      <tr key={x.game.id} className="hover:bg-line/5">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-mute">
                          {x.game.date.slice(5, 10).replace("-", "/")}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <Link
                            to="/clax/games/$gameId"
                            params={{ gameId: x.game.id }}
                            className="hover:text-acc"
                          >
                            {x.home ? "vs" : "@"} {opp.short}
                          </Link>
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2.5 font-mono text-xs ${us > them ? "text-win" : "text-loss"}`}
                        >
                          {us > them ? "W" : "L"} {us}-{them}
                        </td>
                        {cells.map((c, i) => (
                          <td
                            key={i}
                            className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mute last:px-4"
                          >
                            {c}
                          </td>
                        ))}
                        {faceoff ? (
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-mute last:px-4">
                            {x.foW + x.foL ? `${x.foW}-${x.foL}` : "—"}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
          <p className="font-mono text-[10px] text-faint">
            From the NCAA box scores of {gp} {season} games with {team?.short ?? "his team"}
            {loading ? " (more loading)" : ""}; faceoffs are counted from the play-by-play.
          </p>
        </div>
      )}
    </>
  );
}

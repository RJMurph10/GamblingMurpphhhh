import { useEffect, useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, Panel, StatCard } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NllLogo, NllSourceNote } from "@/components/nll/NllBits";
import { NllDashGames } from "@/components/nll/NllDashGames";
import { NllTeamTrends } from "@/components/nll/NllTeamTrends";
import { NllRoster } from "@/components/nll/NllRoster";
import { getNllSeason } from "@/lib/nll/nll.functions";
import {
  homeArena,
  nllLineRecord,
  nllSeasonLabel,
  nllSeasonOf,
  nllStandings,
  teamOf,
} from "@/lib/nll/nll";
import { NLL_SEASONS, useNllLines } from "@/lib/nll/use-nll";

export const Route = createFileRoute("/nll/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team — GamblingNLL" }] }),
  component: NllTeamPage,
});

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

function NllTeamPage() {
  const { teamId } = Route.useParams();
  // every season (cached and shared with the other NLL pages), to offer only the seasons this team played
  const qs = useQueries({
    queries: NLL_SEASONS.map((season) => ({
      queryKey: ["nll-season", season],
      queryFn: () => getNllSeason({ data: { season } }),
      staleTime: 5 * 60_000,
    })),
  });
  const played = NLL_SEASONS.filter((_, i) => qs[i].data?.teams.some((t) => t.id === teamId));
  const [season, setSeason] = useState(nllSeasonOf());
  // open on the team's latest season once we know which it played
  useEffect(() => {
    if (played.length && !played.includes(season)) setSeason(played[played.length - 1]);
  }, [played.join(","), season]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = qs[NLL_SEASONS.indexOf(season)]?.data;
  const loading = qs.some((q) => q.isLoading);
  const linesQ = useNllLines(season);
  const team = teamOf(data, teamId) ?? qs.map((q) => teamOf(q.data, teamId)).find(Boolean);
  const table = useMemo(() => (data ? nllStandings(data) : []), [data]);
  const rank = table.findIndex((r) => r.team.id === teamId) + 1;
  const row = table[rank - 1];
  const games = useMemo(
    () => (data?.games ?? []).filter((g) => g.home.teamId === teamId || g.away.teamId === teamId),
    [data, teamId],
  );
  const finals = games.filter((g) => g.status === "final" && g.phase === "regular");
  const split = (side: "home" | "away") => {
    const gs = finals.filter((g) => g[side].teamId === teamId);
    const other = side === "home" ? "away" : "home";
    const w = gs.filter((g) => (g[side].score ?? 0) > (g[other].score ?? 0)).length;
    return `${w}-${gs.length - w}`;
  };
  const n = row ? row.w + row.l : 0;
  const arena = data ? homeArena(data, teamId) : undefined;
  const record = useMemo(
    () =>
      data
        ? nllLineRecord(data, linesQ.data, teamId)
        : {
            su: { w: 0, l: 0, t: 0 },
            ats: { w: 0, l: 0, p: 0 },
            ou: { o: 0, u: 0, p: 0 },
            avgVsSpread: null,
          },
    [data, linesQ.data, teamId],
  );
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: teamId,
      rows: () =>
        (data?.teams ?? []).map((t) => ({
          id: t.id,
          label: <RankLabel logo={<NllLogo team={t} className="size-5" />} name={t.name} />,
          record: nllLineRecord(data!, linesQ.data, t.id),
        })),
    }),
    [data, linesQ.data, teamId],
  );
  const [tab, setTab] = useState("schedule");
  const seasons = played.length ? played : [season];
  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        {team ? <NllLogo team={team} className="size-14 shrink-0 sm:size-16" /> : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle eyebrow="NLL" title={team?.name ?? (loading ? "Loading…" : "Team")} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {row ? `${row.w}-${row.l}` : ""}
            </span>
          </div>
        </div>
      </div>
      {!loading && !played.length ? (
        <Panel>
          <p className="py-8 text-center font-mono text-xs text-mute">
            This team isn&apos;t on any NLL schedule from 2023-24 on.
          </p>
        </Panel>
      ) : (
        <>
          <SeasonSelect
            value={String(season)}
            onChange={(v) => {
              setSeason(Number(v));
              setTab("schedule");
            }}
            options={[...seasons]
              .reverse()
              .map((s) => ({ value: String(s), label: `${nllSeasonLabel(s)} Season` }))}
          />
          <LineRecordStrip record={record} ranking={ranking} />
          <Tabs value={tab} onValueChange={setTab} className="mt-6">
            <TabsList className="w-full justify-start overflow-x-auto rounded-none border-b border-line/10 bg-transparent p-0">
              <TabsTrigger value="schedule" className={tabClass}>
                Schedule
              </TabsTrigger>
              <TabsTrigger value="stats" className={tabClass}>
                Stats
              </TabsTrigger>
              <TabsTrigger value="roster" className={tabClass}>
                Roster
              </TabsTrigger>
            </TabsList>
            <TabsContent value="schedule" className="mt-5 space-y-4">
              <NllDashGames
                title="Schedule"
                stacked
                games={games}
                season={data}
                lines={linesQ.data}
                emptyText={loading ? "Loading…" : "No games this season."}
                aside={<span className="label-mono">{games.length} games</span>}
              />
              <NllSourceNote />
            </TabsContent>
            <TabsContent value="stats" className="mt-5 space-y-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard
                  label="Standing"
                  value={rank ? `${rank} of ${table.length}` : "—"}
                  note="regular season"
                />
                <StatCard label="Goals for / game" value={n ? (row!.gf / n).toFixed(1) : "—"} />
                <StatCard label="Goals against / game" value={n ? (row!.ga / n).toFixed(1) : "—"} />
                <StatCard
                  label="Home / away"
                  value={`${split("home")} / ${split("away")}`}
                  note={arena}
                />
              </div>
              {data ? <NllTeamTrends season={data} teamId={teamId} lines={linesQ.data} /> : null}
            </TabsContent>
            <TabsContent value="roster" className="mt-5">
              {team ? <NllRoster season={season} team={team} teams={data?.teams} /> : null}
            </TabsContent>
          </Tabs>
        </>
      )}
    </>
  );
}

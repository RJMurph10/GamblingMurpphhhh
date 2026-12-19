import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageTitle, StatCard } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PllLogo } from "@/components/pll/PllBits";
import { PllDashGames } from "@/components/pll/PllDashGames";
import { PllDraftClass, PllTeamTrends } from "@/components/pll/PllHistory";
import { PllLeaders, PllRosterPanel } from "@/components/pll/PllPlayers";
import { PllTeamPlayerStats } from "@/components/pll/PllPlayerLink";
import { pllCoaches } from "@/lib/pll/players";
import { pllLineRecord } from "@/lib/pll/lines";
import { isPllClubId, pllConference, standings, teamOf } from "@/lib/pll/pll";
import { currentPllSeason, pllTeamSeasons, usePllLines, usePllSeason } from "@/lib/pll/use-pll";

export const Route = createFileRoute("/pll/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team — GamblingPLL" }] }),
  component: PllTeamPage,
});

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

function PllTeamPage() {
  const { teamId } = Route.useParams();
  const seasons = useMemo(() => pllTeamSeasons(teamId), [teamId]);
  // open on the club's latest season (Chrome's is 2023)
  const latest = seasons.includes(currentPllSeason())
    ? currentPllSeason()
    : (seasons.at(-1) ?? currentPllSeason());
  // once the season's last game (the championship) is played, next season appears first: the same club,
  // an empty schedule until it's out
  const cur = usePllSeason(currentPllSeason());
  const curGames = cur.data?.games ?? [];
  const over = curGames.length > 0 && curGames.every((g) => g.status === "final");
  const nextSeason = over && latest === currentPllSeason() ? currentPllSeason() + 1 : null;
  const [picked, setSeason] = useState<number | null>(null);
  const season = picked ?? nextSeason ?? latest;
  const upcoming = season === nextSeason;
  const q = usePllSeason(upcoming ? currentPllSeason() : season);
  const linesQ = usePllLines();
  const team = teamOf(q.data, teamId);
  const row = useMemo(
    () => (q.data && !upcoming ? standings(q.data).find((r) => r.team.id === teamId) : undefined),
    [q.data, teamId, upcoming],
  );
  const rank = useMemo(
    () => (q.data && !upcoming ? standings(q.data).findIndex((r) => r.team.id === teamId) + 1 : 0),
    [q.data, teamId, upcoming],
  );
  const games = useMemo(
    () =>
      [...(upcoming ? [] : (q.data?.games ?? []))]
        // in date order, like a schedule
        .filter((g) => g.home.teamId === teamId || g.away.teamId === teamId),
    [q.data, teamId, upcoming],
  );
  const n = row ? row.w + row.l : 0;
  const record = useMemo(
    () => pllLineRecord(games, q.data, linesQ.data, teamId),
    [games, q.data, linesQ.data, teamId],
  );
  // tapping a record box ranks every club this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: teamId,
      rows: () =>
        (upcoming ? [] : (q.data?.teams ?? []))
          .filter((t) => isPllClubId(t.id))
          .map((t) => ({
            id: t.id,
            label: <RankLabel logo={<PllLogo team={t} className="size-5" />} name={t.name} />,
            record: pllLineRecord(
              (q.data?.games ?? []).filter((g) => g.home.teamId === t.id || g.away.teamId === t.id),
              q.data,
              linesQ.data,
              t.id,
            ),
          })),
    }),
    [q.data, linesQ.data, teamId, upcoming],
  );
  const [tab, setTab] = useState("schedule");
  const coaches = pllCoaches(teamId, season);
  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        {team ? <PllLogo team={team} className="size-14 shrink-0 sm:size-16" /> : null}
        <div className="min-w-0">
          {/* the club, then its conference (2024 on) with the record beside it */}
          <PageTitle
            title={team?.name ?? (q.isLoading ? "Loading…" : "Team")}
            under={
              <>
                {pllConference(team?.short, season) ? (
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-faint">
                    {pllConference(team?.short, season)}
                  </span>
                ) : null}
                <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                  {row ? `${row.w}-${row.l}` : ""}
                </span>
              </>
            }
          />
        </div>
      </div>
      <SeasonSelect
        value={String(season)}
        onChange={(v) => {
          setSeason(Number(v));
          setTab("schedule");
        }}
        options={[...(nextSeason ? [nextSeason] : []), ...[...seasons].reverse()].map((s) => ({
          value: String(s),
          label: `${s} Season`,
        }))}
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
        <TabsContent value="schedule" className="mt-5">
          <PllDashGames
            title="Schedule"
            stacked
            games={games}
            season={q.data}
            lines={linesQ.data}
            emptyText={
              q.isLoading
                ? "Loading…"
                : upcoming
                  ? `No ${season} games scheduled yet.`
                  : "No games this season."
            }
            aside={<span className="label-mono">{games.length} games</span>}
          />
        </TabsContent>
        <TabsContent value="stats" className="mt-5 space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Standing"
              value={rank ? `${rank} of ${standings(q.data!).length}` : "—"}
              note={coaches.length ? `Coach: ${coaches.join(", ")}` : "regular season"}
            />
            <StatCard label="Goals for / game" value={n ? (row!.gf / n).toFixed(1) : "—"} />
            <StatCard label="Goals against / game" value={n ? (row!.ga / n).toFixed(1) : "—"} />
            <StatCard
              label="Home / away"
              value={row ? `${row.home[0]}-${row.home[1]} / ${row.away[0]}-${row.away[1]}` : "—"}
            />
          </div>
          <PllTeamPlayerStats teamId={teamId} season={season} data={q.data} />
          <PllLeaders season={season} data={q.data} teamId={teamId} />
          <PllTeamTrends games={q.data?.games ?? []} teamId={teamId} />
        </TabsContent>
        <TabsContent value="roster" className="mt-5 space-y-6">
          <PllRosterPanel teamId={teamId} season={season} />
          <PllDraftClass teamId={teamId} season={season} />
        </TabsContent>
      </Tabs>
    </>
  );
}

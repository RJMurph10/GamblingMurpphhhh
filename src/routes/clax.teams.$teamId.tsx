/**
 * A men's college lacrosse team's page, laid out like the other sports': logo and name with the record,
 * the season dropdown, the Moneyline / Spread / Total boxes, then Schedule and Stats tabs (as on the PLL
 * team page).
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { ConferenceMark } from "@/components/shared/ConferenceMark";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { CbbLogo } from "@/components/cbb/CbbBits";
import {
  CollegeSchedule,
  HeaderRank,
  collegeLineRecord,
} from "@/components/shared/CollegeHoopsTeam";
import { claxRecord, claxSeasonOf, claxSeasons, claxStatusText } from "@/lib/clax/clax";
import { useClaxSeason, useClaxShownSeason } from "@/lib/clax/use-clax";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClaxTeamSeason } from "@/components/clax/ClaxTeamSeason";

export const Route = createFileRoute("/clax/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team — GamblingCLAX" }] }),
  component: ClaxTeamPage,
});

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

function ClaxTeamPage() {
  const { teamId } = Route.useParams();
  const current = claxSeasonOf();
  // this season once its full slate is posted, last season until then (or the one picked)
  const shown = useClaxShownSeason();
  const [picked, setSeason] = useState<number | null>(null);
  const season = picked ?? shown.season;
  const [tab, setTab] = useState("schedule");
  const { data, isLoading } = useClaxSeason(season);
  // the team's name, logo and conference from the latest season it played, when this one has no games
  const last = useClaxSeason(current - 1);
  const mine = useMemo(
    () =>
      data.games
        .filter((g) => g.home.team.id === teamId || g.away.team.id === teamId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.games, teamId],
  );
  const fromGames = (games: typeof data.games) => {
    const g = games.find((x) => x.home.team.id === teamId || x.away.team.id === teamId);
    return g ? (g.home.team.id === teamId ? g.home.team : g.away.team) : undefined;
  };
  const team = fromGames(mine) ?? fromGames(last.data.games);
  const record = useMemo(() => collegeLineRecord(mine, teamId), [mine, teamId]);
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: teamId,
      rows: () =>
        sideRanking(
          data.games,
          (gs, t) => collegeLineRecord(gs, t.id),
          (t) => <RankLabel logo={<CbbLogo team={t} className="size-5" />} name={t.name} />,
          // Division I schools (a non-D-I opponent plays one or two games)
          (_t, n) => n >= 6,
        ),
    }),
    [data.games, teamId],
  );
  const wl = claxRecord(mine, teamId);
  // the latest rank on the team's games (the poll rank the NCAA showed at game time)
  const rank = [...mine]
    .reverse()
    .map((g) => (g.home.team.id === teamId ? g.home.rank : g.away.rank))
    .find((r) => r != null);

  if (!team)
    return (
      <>
        <PageTitle eyebrow="Men's college lacrosse" title="Team" />
        <Panel>
          <p className="py-6 text-center font-mono text-xs text-mute">
            {isLoading || last.isLoading ? "Loading team…" : "That team has no saved games."}{" "}
            <Link to="/clax/teams" className="text-acc">
              All teams →
            </Link>
          </p>
        </Panel>
      </>
    );

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <HeaderRank rank={rank} />
        <CbbLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {/* the school, then its conference logo (ACC, Big Ten…) with the record beside it */}
            <PageTitle
              title={team.name}
              under={
                <>
                  <ConferenceMark key={team.confId || "D-I"} name={team.confId || ""} />
                  <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                    {wl.w + wl.l ? `${wl.w}-${wl.l}` : ""}
                  </span>
                </>
              }
            />
          </div>
        </div>
      </div>

      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={claxSeasons().map((y) => ({ value: String(y), label: `${y} Season` }))}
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
        </TabsList>
        <TabsContent value="schedule" className="mt-5">
          <Panel padded={false}>
            <PanelHeader
              title="Schedule"
              aside={<span className="label-mono">{season} · NCAA</span>}
            />
            <CollegeSchedule
              team={team}
              games={mine}
              loading={isLoading}
              emptyText={season === current ? `No ${season} games scheduled yet.` : undefined}
              gamePath="/clax/games/$gameId"
              Logo={CbbLogo}
              statusText={claxStatusText}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          {tab === "stats" ? <ClaxTeamSeason teamId={teamId} season={season} games={mine} /> : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

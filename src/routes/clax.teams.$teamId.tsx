/**
 * A men's college lacrosse team's page, laid out like the other sports': logo and name with the record,
 * the season dropdown, the Moneyline / Spread / Total boxes, then the schedule.
 */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { CbbLogo } from "@/components/cbb/CbbBits";
import {
  CollegeSchedule,
  HeaderRank,
  collegeLineRecord,
} from "@/components/shared/CollegeHoopsTeam";
import { claxRecord, claxSeasonOf, claxSeasons, claxStatusText } from "@/lib/clax/clax";
import { useClaxSeason } from "@/lib/clax/use-clax";

export const Route = createFileRoute("/clax/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team — GamblingCLAX" }] }),
  component: ClaxTeamPage,
});

function ClaxTeamPage() {
  const { teamId } = Route.useParams();
  const current = claxSeasonOf();
  const [season, setSeason] = useState(current);
  const { data, isLoading } = useClaxSeason(season);
  // before this season's schedule is out, open on last season
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (opened || isLoading) return;
    setOpened(true);
    if (
      season === current &&
      !data.games.some((g) => g.home.team.id === teamId || g.away.team.id === teamId)
    )
      setSeason(current - 1);
  }, [opened, isLoading, season, current, data.games, teamId]);

  const mine = useMemo(
    () =>
      data.games
        .filter((g) => g.home.team.id === teamId || g.away.team.id === teamId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.games, teamId],
  );
  const team =
    data.teams.find((t) => t.id === teamId) ??
    (mine[0]
      ? mine[0].home.team.id === teamId
        ? mine[0].home.team
        : mine[0].away.team
      : undefined);
  const record = useMemo(() => collegeLineRecord(mine, teamId), [mine, teamId]);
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
            {isLoading ? "Loading team…" : "No games for this team in this season."}{" "}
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
            <PageTitle eyebrow="Men's college lacrosse" title={team.name} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {wl.w + wl.l ? `${wl.w}-${wl.l}` : ""}
            </span>
          </div>
        </div>
      </div>

      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={claxSeasons().map((y) => ({ value: String(y), label: `${y} Season` }))}
      />

      <LineRecordStrip record={record} />

      <div className="mt-6">
        <Panel padded={false}>
          <PanelHeader
            title="Schedule"
            aside={<span className="label-mono">{season} · NCAA</span>}
          />
          <CollegeSchedule
            team={team}
            games={mine}
            loading={isLoading}
            gamePath="/clax/games/$gameId"
            Logo={CbbLogo}
            statusText={claxStatusText}
          />
        </Panel>
      </div>
    </>
  );
}

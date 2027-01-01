/**
 * A women's college basketball team's page, laid out like the NBA team page: logo and name with the record,
 * the Moneyline / Spread / Total boxes, then Schedule, Stats and Roster tabs.
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { pastHoopsConference } from "@/lib/shared/past-hoops-conference";
import { PastHoopsRoster, PastHoopsStats, homeRoad } from "@/components/shared/PastHoops";
import { usePastTeam, type PastHoopsTeam } from "@/lib/shared/past-teams";
import { ConferenceMark } from "@/components/shared/ConferenceMark";
import { WcbbEmpty, WcbbLogo } from "@/components/wcbb/WcbbBits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  WCBB_PAST_SEASONS,
  buildWcbbStandings,
  recordText,
  statusText,
  type WcbbStandingRow,
} from "@/lib/wcbb/wcbb";
import { schoolName } from "@/lib/cbb/cbb";
import { buildRatings, ratingRows } from "@/lib/wcbb/wcbb-model";
import {
  CollegeSchedule,
  HeaderRank,
  collegeLineRecord,
  withFullSchedule,
} from "@/components/shared/CollegeHoopsTeam";
import {
  useWcbbPastTeamSeason,
  useWcbbRoster,
  useWcbbSchedule,
  useWcbbTeamSchedule,
} from "@/lib/wcbb/use-wcbb";
import { SeasonSelect } from "@/components/shared/SeasonSelect";

export const Route = createFileRoute("/wcbb/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team — GamblingWCBB" }] }),
  component: WcbbTeamPage,
});

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

const ordinal = (n: number) =>
  `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Panel>
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums">{value}</p>
      {sub ? <p className="mt-1 text-xs text-mute">{sub}</p> : null}
    </Panel>
  );
}

function WcbbTeamPage() {
  const { teamId } = Route.useParams();
  const {
    games,
    teams,
    conferences,
    rankings,
    isLoading,
    season: current,
  } = useWcbbSchedule(60_000);
  // the season picker: this season from ESPN, past seasons from the saved closing lines
  const [season, setSeason] = useState("");
  const shown = season || current;
  const past = Boolean(season) && season !== current;
  const pastQ = useWcbbPastTeamSeason(shown, teamId, past);
  // this season: every game on the team's ESPN schedule (the season's games only reach next week)
  const fullQ = useWcbbTeamSchedule(teamId, !past);
  const mineOnly = (g: { home: { team: { id: string } }; away: { team: { id: string } } }) =>
    g.home.team.id === teamId || g.away.team.id === teamId;
  const team = teams.get(teamId);
  const [tab, setTab] = useState("schedule");
  // a past season's stats and roster are saved files; this season's are ESPN's
  const pastTeam = usePastTeam<PastHoopsTeam>("wcbb", shown, teamId, past && tab !== "schedule");
  const standings = useMemo(() => buildWcbbStandings(games, [...teams.values()]), [games, teams]);
  const ratings = useMemo(() => {
    const d1 = new Set(
      [...teams.values()].filter((t) => t.confId && conferences.has(t.confId)).map((t) => t.id),
    );
    return ratingRows(buildRatings(games.filter((g) => g.status === "final")), d1);
  }, [games, teams, conferences]);

  const mine = useMemo(
    () =>
      (past ? pastQ.games : withFullSchedule(games.filter(mineOnly), fullQ.data, rankings))
        .filter((g) => g.home.team.id === teamId || g.away.team.id === teamId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [past, pastQ.games, games, fullQ.data, rankings, teamId],
  );
  const record = useMemo(() => collegeLineRecord(mine, teamId), [mine, teamId]);
  // tapping a record box ranks every Division I team this season by units on it (this season only:
  // a past season is saved team by team)
  const ranking = useMemo(
    () =>
      past
        ? undefined
        : {
            currentId: teamId,
            rows: () =>
              sideRanking(
                games,
                (gs, t) => collegeLineRecord(gs, t.id),
                (t) => (
                  <RankLabel logo={<WcbbLogo team={t} className="size-5" />} name={schoolName(t)} />
                ),
                (t) => Boolean(t.confId && conferences.has(t.confId)),
              ),
          },
    [past, games, teamId, conferences],
  );

  if (!team) {
    return (
      <>
        <PageTitle eyebrow="Women's college basketball" title="Team" />
        <WcbbEmpty>
          {isLoading ? "Loading team…" : "That team wasn't found."}{" "}
          <Link to="/wcbb/teams" className="text-acc">
            All teams →
          </Link>
        </WcbbEmpty>
      </>
    );
  }

  const row = standings.get(teamId);
  const conf = conferences.get(team.confId);
  const ap = rankings[teamId];
  const rating = ratings.find((r) => r.teamId === teamId);
  const confStand = [...standings.values()]
    .filter((r) => r.team.confId === team.confId)
    .sort(
      (a, b) =>
        b.conf.wins - b.conf.losses - (a.conf.wins - a.conf.losses) ||
        b.overall.wins - a.overall.wins,
    );
  const confRank = confStand.findIndex((r) => r.teamId === teamId) + 1;
  // short like the NFL's "AFC East", so the logo stays beside the name on a phone
  // the conference's logo (SEC, Big Ten, ACC...) where ESPN has one, else its name
  const confName = conf?.short ?? conf?.name ?? "Division I";
  // a past season shows the conference the school was in then
  const shownConf = past ? pastHoopsConference(pastQ.games, teamId) : confName;
  const eyebrow = (
    <ConferenceMark key={shownConf} name={shownConf} full={past ? undefined : conf?.name} />
  );

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <HeaderRank rank={past ? pastQ.finalRank : ap} />
        <WcbbLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {/* the school, then its conference logo with the record beside it */}
            <PageTitle
              title={schoolName(team)}
              under={
                <>
                  {eyebrow}
                  <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                    {!past && row
                      ? recordText(row.overall)
                      : record.su.w + record.su.l
                        ? `${record.su.w}-${record.su.l}`
                        : ""}
                  </span>
                </>
              }
            />
          </div>
        </div>
      </div>

      <SeasonSelect
        value={shown}
        onChange={(v) => {
          setSeason(v === current ? "" : v);
          setTab("schedule");
        }}
        options={[current, ...WCBB_PAST_SEASONS.filter((y) => y !== current)]
          .filter(Boolean)
          .map((y) => ({ value: y, label: `${y} Season` }))}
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
          <Panel padded={false}>
            <PanelHeader
              title="Schedule"
              aside={
                <span className="label-mono">
                  {past ? `${shown} · closing lines` : `${shown} · ESPN`}
                </span>
              }
            />
            <CollegeSchedule
              team={team}
              games={mine}
              loading={past ? pastQ.isLoading : isLoading}
              gamePath="/wcbb/games/$gameId"
              Logo={WcbbLogo}
              statusText={statusText}
            />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          {past ? (
            <PastHoopsStats
              data={pastTeam.team}
              loading={pastTeam.isLoading}
              split={homeRoad(mine, (t) => t.id === teamId)}
              note={`${shown} · every game`}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatsTiles
                row={row}
                confShort={conf?.short}
                confRank={confRank}
                rating={rating}
                ratedOf={ratings.length}
              />
            </div>
          )}
        </TabsContent>
        <TabsContent value="roster" className="mt-5">
          {past ? (
            <PastHoopsRoster data={pastTeam.team} loading={pastTeam.isLoading} season={shown} />
          ) : (
            <Panel padded={false}>
              <PanelHeader
                title="Roster"
                aside={<span className="label-mono">ESPN · current roster</span>}
              />
              <Roster teamId={teamId} />
            </Panel>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function StatsTiles({
  row,
  confShort,
  confRank,
  rating,
  ratedOf,
}: {
  row: WcbbStandingRow | undefined;
  confShort?: string;
  confRank: number;
  rating: ReturnType<typeof ratingRows>[number] | undefined;
  ratedOf: number;
}) {
  const gp = row ? row.overall.wins + row.overall.losses : 0;
  const diff = row && gp ? row.ppg - row.oppPpg : 0;
  return (
    <>
      <Metric
        label="Home / road / neutral"
        value={row ? `${recordText(row.home)} · ${recordText(row.road)}` : "—"}
        sub={row ? `Neutral ${recordText(row.neutral)}` : undefined}
      />
      <Metric
        label={confShort ?? "Conference"}
        value={row ? recordText(row.conf) : "0-0"}
        sub={
          row && row.conf.wins + row.conf.losses
            ? `${ordinal(confRank)} in conference`
            : "Conference play starts later"
        }
      />
      <Metric
        label="Last 10"
        value={
          row ? `${row.last.filter(Boolean).length}-${row.last.filter((w) => !w).length}` : "—"
        }
        sub={row?.streak ? `Streak ${row.streak}` : undefined}
      />
      <Metric label="Points / game" value={gp && row ? row.ppg.toFixed(1) : "—"} />
      <Metric
        label="Opp. points / game"
        value={gp && row ? row.oppPpg.toFixed(1) : "—"}
        sub="fewer is better"
      />
      <Metric
        label="Scoring margin"
        value={gp ? `${diff >= 0 ? "+" : ""}${diff.toFixed(1)}` : "—"}
      />
      <Metric
        label="Model power rating"
        value={rating ? `#${rating.rank}` : "—"}
        sub={
          rating
            ? `of ${ratedOf} · ${rating.net >= 0 ? "+" : ""}${rating.net.toFixed(1)} per 100 poss.`
            : "Not rated"
        }
      />
      <Metric
        label="Off. / def. / tempo"
        value={rating ? `${rating.offense.toFixed(0)} / ${rating.defense.toFixed(0)}` : "—"}
        sub={rating ? `tempo ${rating.tempo.toFixed(1)}` : undefined}
      />
    </>
  );
}

function Roster({ teamId }: { teamId: string }) {
  const roster = useWcbbRoster(teamId);
  if (!roster.data?.length)
    return (
      <p className="px-4 py-6 text-center font-mono text-xs text-mute">
        {roster.isLoading ? "Loading roster…" : "Roster unavailable."}
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">#</th>
            <th className="px-2 py-2 font-normal">Player</th>
            <th className="px-2 py-2 font-normal">Pos</th>
            <th className="px-2 py-2 font-normal">Ht</th>
            <th className="px-2 py-2 font-normal">Year</th>
            <th className="px-4 py-2 font-normal">Hometown</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {[...roster.data]
            .sort((a, b) => Number(a.jersey ?? 999) - Number(b.jersey ?? 999))
            .map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2 font-mono text-xs text-mute">{p.jersey ?? ""}</td>
                <td className="px-2 py-2">{p.name}</td>
                <td className="px-2 py-2 font-mono text-xs text-mute">{p.position ?? ""}</td>
                <td className="px-2 py-2 font-mono text-xs text-mute">{p.height ?? ""}</td>
                <td className="px-2 py-2 font-mono text-xs text-mute">{p.year ?? ""}</td>
                <td className="px-4 py-2 text-xs text-mute">{p.hometown ?? ""}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

/** Team page body, shared by the NFL and college team routes. */
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import {
  GameRow,
  PageTitle,
  Panel,
  PanelHeader,
  TeamLogo,
  TeamMark,
} from "@/components/shared/booth";
import { gamesByTeam } from "@/data/shared/games";
import { playersByTeam } from "@/data/nfl/players";
import { NFL_CURRENT_SEASON, NFL_PAST_SEASONS, loadPastNflSeason } from "@/data/nfl/past-seasons";
import {
  CFB_CURRENT_SEASON,
  CFB_PAST_SEASONS,
  finalCfbRank,
  loadPastCfbTeamSeason,
  pastCfbConference,
} from "@/data/cfb/past-seasons";
import { LineRecordStrip, RankLabel, type LineRanking } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { collegeSchool, isCollegeId, teamById, type Team } from "@/data/shared/teams";
import { teamLineRecord } from "@/lib/shared/team-record";
import { getCfbPastPlaces, getConferenceTeamOverviewStats } from "@/lib/cfb/cfb.functions";
import { playerRoute, teamKey, teamRoute, useLeague } from "@/lib/shared/league-links";
import { useCfbSchedule, useCfbTop25 } from "@/lib/cfb/use-cfb";
import { HeaderRank } from "@/components/shared/CollegeHoopsTeam";
import { ConferenceMark, isIndependent } from "@/components/shared/ConferenceMark";
import {
  getLiveSchedule,
  getTeamRoster,
  getTeamSeasonStats,
  getTeamOverviewStats,
  getLeagueTeamOverviewStats,
} from "@/lib/shared/espn.functions";
import type { LiveRosterPlayer, TeamSeasonStatRow, TeamOverviewStats, TeamSideTotals } from "@/lib/shared/espn-teams-players.server";
import {
  pastFootballRoster,
  pastFootballStats,
  usePastTeam,
  type PastFootballStats,
  type PastFootballTeam,
} from "@/lib/shared/past-teams";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * A team's page: season metrics with ranks, then schedule / stats / roster tabs.
 * Shared by NFL teams (ranked against all 32) and college teams (ranked within their
 * conference).
 */
export function TeamDetail({ team }: { team: Team }) {
  const college = isCollegeId(team.id);
  // NFL and college team pages hide the season metrics + ranks and the "Live ESPN team data" line
  // (owner's call; kept for later use): the record tiles lead instead.
  const showTeamMetrics = false;
  const key = teamKey(team);
  const [tab, setActiveTab] = useState("schedule");
  // NFL team pages: the season picker under the logo (past seasons: schedule, scores, closing lines)
  // NFL and college football: the season picker (past seasons: schedule, scores, closing lines)
  const currentSeason = college ? CFB_CURRENT_SEASON : NFL_CURRENT_SEASON;
  const [season, setSeason] = useState(currentSeason);
  const past = season !== currentSeason;
  const activeTab = tab;
  // a past season's stats and roster are saved files (scripts/teams/past-teams.py); this season's are ESPN's
  const pastTeam = usePastTeam<PastFootballTeam>(
    college ? "cfb" : "nfl",
    season,
    team.id.replace(/^cfb-/, ""),
    past && activeTab !== "schedule",
  );
  const pastStats = useMemo(
    () => (pastTeam.team ? pastFootballStats(pastTeam.team) : null),
    [pastTeam.team],
  );
  const [selectedRanking, setSelectedRanking] = useState<{ label: string; key: string; higherIsBetter: boolean; compositeMetrics?: [string, boolean][] } | null>(null);
  const fallbackRoster = playersByTeam(team.id);

  const { data: nflGames } = useQuery({
    queryKey: ["live-schedule"],
    queryFn: () => getLiveSchedule(),
    staleTime: 5 * 60 * 1000,
    enabled: !college,
    retry: 1,
  });
  const { games: collegeGames } = useCfbSchedule(5 * 60 * 1000, college);
  const liveGames = college ? collegeGames : nflGames;
  // and where each of its games was played (saved by the CFB places job; empty until it's run)
  const { data: pastPlaces, isLoading: placesLoading } = useQuery({
    queryKey: ["cfb-places", season],
    queryFn: () => getCfbPastPlaces({ data: { season } }),
    staleTime: Infinity,
    enabled: past && college,
    retry: 1,
  });
  const { data: pastGames, isLoading: pastGamesLoading } = useQuery({
    queryKey: college ? ["cfb-past-season-v3", season, team.id, Object.keys(pastPlaces ?? {}).length] : ["nfl-past-season", season],
    queryFn: () => (college ? loadPastCfbTeamSeason(season, team.id, pastPlaces) : loadPastNflSeason(season)),
    staleTime: Infinity,
    enabled: past && (!college || !placesLoading),
  });
  const pastLoading = pastGamesLoading || (college && placesLoading);
  // The live poll (checked every 10 minutes): the page's rank, and the ranks on games not yet final
  // (finished games keep the rank at the time).
  const top25 = useCfbTop25(college);
  const pollRank = new Map(top25.ranks.map((r) => [r.team.id, r.rank]));
  const havePoll = college && pollRank.size > 0;
  const rank = !college
    ? undefined
    : past
      ? finalCfbRank(season, team.id)
      : havePoll
        ? pollRank.get(team.id)
        : team.rank;
  const liveTeamGames = (past ? (pastGames ?? []) : (liveGames ?? []))
    .filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id)
    .map((g) =>
      havePoll && !past && g.status !== "final"
        ? { ...g, awayRank: pollRank.get(g.awayTeamId), homeRank: pollRank.get(g.homeTeamId) }
        : g,
    );
  const { data: overviewStats, isLoading: overviewLoading } = useQuery<TeamOverviewStats>({
    queryKey: ["team-overview-stats", team.id],
    queryFn: () => getTeamOverviewStats({ data: { teamId: team.id } }),
    staleTime: 10 * 60 * 1000,
    enabled: showTeamMetrics,
    retry: 1,
  });
  // NFL teams rank against the league; college teams against their conference.
  const { data: leagueOverviewStats = [], isLoading: rankingsLoading } = useQuery({
    queryKey: college
      ? ["conference-team-overview-stats", team.conference || team.id]
      : ["league-team-overview-stats"],
    queryFn: () =>
      college
        ? getConferenceTeamOverviewStats({ data: { teamId: team.id } })
        : getLeagueTeamOverviewStats(),
    staleTime: 10 * 60 * 1000,
    enabled: showTeamMetrics,
    retry: 1,
  });
  // tapping a record box ranks every team this season by units on it (a past college season is saved
  // team by team, so it has none)
  const ranking: LineRanking | undefined = useMemo(() => {
    const rankGames = past ? (college ? null : (pastGames ?? [])) : (liveGames ?? []);
    if (!rankGames?.length) return undefined;
    return {
      currentId: team.id,
      rows: () => {
        const ids = new Set<string>();
        for (const g of rankGames) {
          ids.add(g.homeTeamId);
          ids.add(g.awayTeamId);
        }
        return [...ids]
          .map((id) => teamById(id))
          // college: FBS teams (the ones in a conference list), not their FCS opponents
          .filter((t): t is Team => Boolean(t) && (!college || Boolean(t!.conference)))
          .map((t) => ({
            id: t.id,
            label: (
              <RankLabel
                logo={<TeamLogo team={t} className="size-5" />}
                name={college ? collegeSchool(t) : `${t.city} ${t.name}`}
              />
            ),
            record: teamLineRecord(rankGames, t.id),
          }));
      },
    };
  }, [past, college, pastGames, liveGames, team.id]);
  const schedule = (liveTeamGames.length || college || past ? liveTeamGames : gamesByTeam(team.id))
    .slice()
    .sort((a, b) => a.week - b.week);

  const { data: seasonStats, isLoading: statsLoading } = useQuery({
    queryKey: ["team-season-stats", key],
    queryFn: () => getTeamSeasonStats({ data: { teamAbbr: key } }),
    staleTime: 10 * 60 * 1000,
    enabled: activeTab === "stats" && !past,
    retry: 1,
  });
  const { data: roster = [], isLoading: rosterLoading } = useQuery<LiveRosterPlayer[]>({
    queryKey: ["team-roster", key],
    queryFn: () => getTeamRoster({ data: { teamAbbr: key } }),
    staleTime: 60 * 60 * 1000,
    enabled: activeTab === "roster" && !past,
    retry: 1,
  });
  // a past season shows the conference the school was in then
  const conference = (past && college ? pastCfbConference(season, team.id) : undefined) ?? {
    id: team.conferenceId,
    name: team.conference,
  };
  const rankScope = college ? `every ${team.conference || "conference"} team` : "all 32 teams";
  let record = team.record;
  if (liveTeamGames.length) {
    // a team's record is its regular season
    const finals = schedule.filter((g) => g.status === "final" && !g.playoffRound);
    let w = 0;
    let l = 0;
    let t = 0;
    for (const g of finals) {
      const homeScore = g.quarters.home.reduce((sum, score) => sum + score, 0);
      const awayScore = g.quarters.away.reduce((sum, score) => sum + score, 0);
      const mine = g.homeTeamId === team.id ? homeScore : awayScore;
      const theirs = g.homeTeamId === team.id ? awayScore : homeScore;
      if (mine > theirs) w++;
      else if (mine < theirs) l++;
      else t++;
    }
    record = { w, l, t };
  }
  return (
    <>
      {/* one row like the NBA page: the logo stays beside the name on a phone (a long name wraps instead) */}
      <div className="mb-4 flex items-center gap-4">
        <HeaderRank rank={rank} />
        <span className="shrink-0">
          <TeamMark team={team} size="lg" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {college ? (
              // college: the school, then its conference logo with the record beside it
              // (nothing for an independent like Notre Dame)
              <PageTitle
                title={collegeSchool(team)}
                under={
                  <>
                    {isIndependent(conference.name) ? null : (
                      <ConferenceMark key={conference.name} name={conference.name} id={conference.id} />
                    )}
                    <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                      {record.w}-{record.l}{record.t ? `-${record.t}` : ""}
                    </span>
                  </>
                }
              />
            ) : (
              <>
                <PageTitle eyebrow={`${team.conference} ${team.division}`} title={`${team.city} ${team.name}`} />
                <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                  {record.w}-{record.l}{record.t ? `-${record.t}` : ""}
                </span>
              </>
            )}
          </div>
          {showTeamMetrics ? (
            <div className="mt-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-faint">
              <TeamLogo team={team} className="size-3.5" />
              Live ESPN team data
            </div>
          ) : null}
        </div>
      </div>

      <SeasonPicker
        season={season}
        seasons={college ? [CFB_CURRENT_SEASON, ...CFB_PAST_SEASONS] : [NFL_CURRENT_SEASON, ...NFL_PAST_SEASONS]}
        onChange={setSeason}
      />

      <LineRecordStrip record={teamLineRecord(schedule.filter((g) => !g.playoffRound), team.id)} ranking={ranking} />

      {showTeamMetrics ? (
      <div className="mt-5 space-y-5">
        <TeamMetricPanel
          title="Offense"
          overallRank={rankingsLoading ? undefined : compositeTeamRank(leagueOverviewStats, team.id, [
            ["ppg", true], ["totalYardsPerGame", true], ["passingYardsPerGame", true],
            ["rushingYardsPerGame", true], ["touchdowns", true], ["passingTouchdowns", true],
            ["rushingTouchdowns", true], ["yardsPerPlay", true], ["turnoversPerGame", false],
          ])}
          gamesPlayed={overviewStats?.gamesPlayed ?? 0}
          loading={overviewLoading}
          teamId={team.id}
          leagueStats={leagueOverviewStats}
          rankingsLoading={rankingsLoading}
          onSelectRanking={setSelectedRanking}
          scopeLabel={rankScope}
          metrics={[
            ["PPG", overviewStats?.ppg, "Points per game", "ppg", true],
            ["TYDS", overviewStats?.totalYardsPerGame, "Total offensive yards per game", "totalYardsPerGame", true],
            ["PYDS", overviewStats?.passingYardsPerGame, "Passing yards per game", "passingYardsPerGame", true],
            ["RUYDS", overviewStats?.rushingYardsPerGame, "Rushing yards per game", "rushingYardsPerGame", true],
            ["TD", overviewStats?.touchdowns, "Total team touchdowns this season", "touchdowns", true],
            ["PTD", overviewStats?.passingTouchdowns, "Total passing touchdowns this season", "passingTouchdowns", true],
            ["RUTD", overviewStats?.rushingTouchdowns, "Total rushing touchdowns this season", "rushingTouchdowns", true],
            ["YPP", overviewStats?.yardsPerPlay, "Yards per offensive play", "yardsPerPlay", true],
            ["TO", overviewStats?.turnoversPerGame, "Turnovers per game", "turnoversPerGame", false],
          ]}
        />
        <TeamMetricPanel
          title="Defense"
          overallRank={rankingsLoading ? undefined : compositeTeamRank(leagueOverviewStats, team.id, [
            ["opponentPpg", false], ["opponentTotalYardsPerGame", false], ["opponentPassingYardsPerGame", false],
            ["opponentRushingYardsPerGame", false], ["opponentTouchdowns", false], ["opponentPassingTouchdowns", false],
            ["opponentRushingTouchdowns", false], ["sacks", true], ["takeawaysPerGame", true],
          ])}
          gamesPlayed={overviewStats?.gamesPlayed ?? 0}
          loading={overviewLoading}
          teamId={team.id}
          leagueStats={leagueOverviewStats}
          rankingsLoading={rankingsLoading}
          onSelectRanking={setSelectedRanking}
          scopeLabel={rankScope}
          metrics={[
            ["OPPG", overviewStats?.opponentPpg, "Opponent points per game", "opponentPpg", false],
            ["OTYDS", overviewStats?.opponentTotalYardsPerGame, "Opponent total yards per game", "opponentTotalYardsPerGame", false],
            ["OPYDS", overviewStats?.opponentPassingYardsPerGame, "Opponent passing yards per game", "opponentPassingYardsPerGame", false],
            ["ORUYDS", overviewStats?.opponentRushingYardsPerGame, "Opponent rushing yards per game", "opponentRushingYardsPerGame", false],
            ["OTD", overviewStats?.opponentTouchdowns, "Total opponent touchdowns this season", "opponentTouchdowns", false],
            ["OPTD", overviewStats?.opponentPassingTouchdowns, "Total opponent passing touchdowns this season", "opponentPassingTouchdowns", false],
            ["ORUTD", overviewStats?.opponentRushingTouchdowns, "Total opponent rushing touchdowns this season", "opponentRushingTouchdowns", false],
            ["SACK", overviewStats?.sacks, "Total sacks this season", "sacks", true],
            ["TWAYS", overviewStats?.takeawaysPerGame, "Takeaways per game", "takeawaysPerGame", true],
          ]}
        />
      </div>
      ) : null}

      {selectedRanking && (
        <RankingModal
          title={selectedRanking.label}
          statKey={selectedRanking.key}
          higherIsBetter={selectedRanking.higherIsBetter}
          compositeMetrics={selectedRanking.compositeMetrics}
          currentTeamId={team.id}
          leagueStats={leagueOverviewStats}
          loading={rankingsLoading}
          seasonLabel={college ? `2026 season · ${team.conference || "conference"}` : "2026 season"}
          onClose={() => setSelectedRanking(null)}
        />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6">
        <TabsList className="w-full justify-start overflow-x-auto rounded-none border-b border-line/10 bg-transparent p-0">
          <TabsTrigger value="schedule" className="rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent">Schedule</TabsTrigger>
          <TabsTrigger value="stats" className="rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent">Stats</TabsTrigger>
          <TabsTrigger value="roster" className="rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent">Roster</TabsTrigger>
        </TabsList>

        <TabsContent value="schedule" className="mt-5">
          <Panel padded={false}>
            <PanelHeader
              title="Schedule"
              aside={
                <span className="label-mono">
                  {past ? `${season} · closing lines` : `${currentSeason} · ESPN`}
                </span>
              }
            />
            {past && pastLoading ? (
              <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">Loading {season} season…</p>
            ) : schedule.length === 0 ? (
              <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">No games available.</p>
            ) : (
              <div className="overflow-x-auto">
                {/* fits a phone: fixed columns, 320px at the narrowest (no sideways scrolling) */}
                <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
                  <thead>
                    <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                      <th className="w-[23%] px-4 py-2 font-normal">Date</th>
                      <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
                      <th className="w-[20%] px-2 py-2 text-right font-normal">Spread</th>
                      <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/5">
                    {schedule.map((g) => (
                      <GameRow
                        key={g.id}
                        game={g}
                        showMarket={true}
                        stacked
                        perspectiveTeamId={team.id}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="stats" className="mt-5">
          {past ? (
            <PastStatsTab
              key={season}
              stats={pastStats}
              loading={pastTeam.isLoading}
              note={college ? `${season} · every game` : `${season} · regular season`}
              missing={(pastTeam.team?.sched ?? 0) - (pastTeam.team?.pg ?? 0)}
            />
          ) : (
            <StatsTab stats={seasonStats} loading={statsLoading} />
          )}
        </TabsContent>

        <TabsContent value="roster" className="mt-5">
          {past ? (
            pastTeam.team || pastTeam.isLoading ? (
              <RosterTab
                roster={pastTeam.team ? pastFootballRoster(pastTeam.team) : []}
                loading={pastTeam.isLoading}
                aside={`${season} season`}
                linked={pastStats?.linked}
              />
            ) : (
              <NoPast>No roster for this season.</NoPast>
            )
          ) : (
          <RosterTab roster={roster.length ? roster : fallbackRoster.map((p) => ({
            id: p.id, name: `${p.firstName} ${p.lastName}`, jersey: String(p.jersey), position: p.position,
          }))} loading={rosterLoading} />
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}


/** NFL and college football team pages: the season shown (this season from ESPN, past seasons with their closing lines). */
function SeasonPicker({ season, seasons, onChange }: { season: number; seasons: number[]; onChange: (season: number) => void }) {
  return (
    <SeasonSelect
      value={String(season)}
      onChange={(v) => onChange(Number(v))}
      options={seasons.map((y) => ({ value: String(y), label: `${y} Season` }))}
    />
  );
}

/** NFL and college team pages: straight-up, against-the-spread and over/under records, and the average margin vs the spread. */
type RankingStatsRow = { teamId: string; teamAbbr: string; teamName: string; stats: TeamOverviewStats };
type MetricTuple = [string, number | undefined, string, string, boolean];

function ordinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1: return `${rank}st`;
    case 2: return `${rank}nd`;
    case 3: return `${rank}rd`;
    default: return `${rank}th`;
  }
}

function rankMedal(rank: number): string {
  if (rank === 1) return "🏆 ";
  if (rank === 2) return "🥈 ";
  if (rank === 3) return "🥉 ";
  return "";
}

function compositeTeamRank(
  rows: RankingStatsRow[],
  currentTeamId: string,
  metrics: [key: string, higherIsBetter: boolean][],
): number | undefined {
  const validRows = rows.filter((row) => row.stats.gamesPlayed > 0);
  if (!validRows.length || !validRows.some((row) => row.teamId === currentTeamId)) return undefined;

  const rankTotals = new Map<string, number>();
  const rankCounts = new Map<string, number>();
  for (const [key, higherIsBetter] of metrics) {
    const ranked = rankedTeams(validRows, key, higherIsBetter);
    for (const row of ranked) {
      rankTotals.set(row.teamId, (rankTotals.get(row.teamId) ?? 0) + row.rank);
      rankCounts.set(row.teamId, (rankCounts.get(row.teamId) ?? 0) + 1);
    }
  }

  const scores = validRows
    .map((row) => ({
      teamId: row.teamId,
      score: (rankTotals.get(row.teamId) ?? 0) / (rankCounts.get(row.teamId) || 1),
    }))
    .filter((row) => rankCounts.get(row.teamId) === metrics.length)
    .sort((a, b) => a.score - b.score);
  const current = scores.find((row) => row.teamId === currentTeamId);
  if (!current) return undefined;
  return scores.findIndex((row) => row.score === current.score) + 1;
}

function rankedCompositeTeams(rows: RankingStatsRow[], metrics: [string, boolean][]) {
  const validRows = rows.filter((row) => row.stats.gamesPlayed > 0);
  const totals = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const [key, higherIsBetter] of metrics) {
    for (const row of rankedTeams(validRows, key, higherIsBetter)) {
      totals.set(row.teamId, (totals.get(row.teamId) ?? 0) + row.rank);
      counts.set(row.teamId, (counts.get(row.teamId) ?? 0) + 1);
    }
  }
  const scores = validRows
    .filter((row) => counts.get(row.teamId) === metrics.length)
    .map((row) => ({ ...row, value: (totals.get(row.teamId) ?? 0) / metrics.length }))
    .sort((a, b) => a.value - b.value || a.teamName.localeCompare(b.teamName));
  let lastValue: number | undefined;
  let rank = 0;
  return scores.map((row, index) => {
    if (lastValue === undefined || row.value !== lastValue) rank = index + 1;
    lastValue = row.value;
    return { ...row, rank };
  });
}

function rankedTeams(rows: RankingStatsRow[], key: string, higherIsBetter: boolean) {
  const valid = rows.filter((row) => Number.isFinite(Number((row.stats as any)[key])) && row.stats.gamesPlayed > 0);
  valid.sort((a, b) => {
    const diff = Number((a.stats as any)[key]) - Number((b.stats as any)[key]);
    return (higherIsBetter ? -diff : diff) || a.teamName.localeCompare(b.teamName);
  });
  let lastValue: number | undefined;
  let rank = 0;
  return valid.map((row, index) => {
    const value = Number((row.stats as any)[key]);
    if (lastValue === undefined || value !== lastValue) rank = index + 1;
    lastValue = value;
    return { ...row, value, rank };
  });
}

function TeamMetricPanel({
  title, overallRank, gamesPlayed, loading, metrics, teamId, leagueStats, rankingsLoading, onSelectRanking,
  scopeLabel = "all 32 teams",
}: {
  scopeLabel?: string;
  title: string;
  overallRank?: number;
  gamesPlayed: number;
  loading: boolean;
  metrics: MetricTuple[];
  teamId: string;
  leagueStats: RankingStatsRow[];
  rankingsLoading: boolean;
  onSelectRanking: (ranking: { label: string; key: string; higherIsBetter: boolean; compositeMetrics?: [string, boolean][] }) => void;
}) {
  const format = (value: number | undefined, label: string) => {
    if (loading || !gamesPlayed || value === undefined || !Number.isFinite(value)) return "—";
    if (label === "YPP") return value.toFixed(1);
    if (["TD", "PTD", "RUTD", "OTD", "OPTD", "ORUTD", "SACK"].includes(label)) return String(Math.round(value));
    return value.toFixed(1);
  };
  return (
    <section className="min-w-0 py-2">
      <h2 className="mb-4 flex items-center justify-center gap-2 font-disp text-lg font-semibold tracking-wide text-ink">
        <button
          type="button"
          title={`Click to view ${scopeLabel} ranked by weighted ${title.toLowerCase()} performance.`}
          onClick={() => onSelectRanking({
            label: `${title} Overall`,
            key: "__composite__",
            higherIsBetter: true,
            compositeMetrics: metrics.map(([, , , statKey, higherIsBetter]) => [statKey, higherIsBetter]),
          })}
          className="rounded px-1 transition-colors hover:text-acc focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc"
        >{title}</button>
        <span className="font-mono text-sm font-medium tabular-nums text-acc">{overallRank === undefined ? "—" : `${rankMedal(overallRank)}${ordinal(overallRank)}`}</span>
      </h2>
      <div className="overflow-x-auto"><div className="grid min-w-[900px] grid-cols-9 gap-y-5">
        {metrics.map(([label, value, description, statKey, higherIsBetter]) => {
          const ranked = rankedTeams(leagueStats, statKey, higherIsBetter);
          const current = ranked.find((row) => row.teamId === teamId);
          return (
            <button key={label} type="button" title={`${description}. Click to view ${scopeLabel} ranked.`}
              onClick={() => onSelectRanking({ label, key: statKey, higherIsBetter })}
              className="min-w-0 rounded-md px-2 py-1 text-center transition-colors hover:bg-panel2/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc">
              <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</div>
              <div className="mt-1 font-disp text-xl font-semibold tabular-nums tracking-tight text-ink">{format(value, label)}</div>
              <div className="mt-0.5 min-h-4 font-mono text-[10px] tabular-nums text-acc">{rankingsLoading || !current ? " " : `${rankMedal(current.rank)}${ordinal(current.rank)}`}</div>
            </button>
          );
        })}
      </div></div>
    </section>
  );
}

function RankingModal({ title, statKey, higherIsBetter, compositeMetrics, currentTeamId, leagueStats, loading, onClose, seasonLabel = "2026 season" }: {
  seasonLabel?: string;
  title: string; statKey: string; higherIsBetter: boolean; compositeMetrics?: [string, boolean][]; currentTeamId: string;
  leagueStats: RankingStatsRow[]; loading: boolean; onClose: () => void;
}) {
  const rows = compositeMetrics?.length
    ? rankedCompositeTeams(leagueStats, compositeMetrics)
    : rankedTeams(leagueStats, statKey, higherIsBetter);
  const format = (value: number) => compositeMetrics?.length
    ? value.toFixed(2)
    : ["touchdowns", "passingTouchdowns", "rushingTouchdowns", "opponentTouchdowns", "opponentPassingTouchdowns", "opponentRushingTouchdowns", "sacks"].includes(statKey)
      ? String(Math.round(value)) : value.toFixed(1);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={`${title} team rankings`} className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-line/20 bg-panel shadow-2xl">
        <header className="flex items-center justify-between border-b border-line/10 px-5 py-4">
          <div><h2 className="font-disp text-xl font-semibold text-ink">{title} Rankings</h2><p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-mute">{seasonLabel} · {compositeMetrics?.length ? "Equal-weight average rank · lower is better" : higherIsBetter ? "Higher is better" : "Lower is better"}</p></div>
          <button type="button" onClick={onClose} aria-label="Close rankings" className="rounded-md px-3 py-2 text-lg text-mute hover:bg-panel2">×</button>
        </header>
        <div className="overflow-y-auto">
          {loading ? <p className="p-6 text-center font-mono text-xs text-mute">Loading league rankings…</p> : rows.length ? rows.map((row) => (
            <div key={row.teamId} className={`grid grid-cols-[3.5rem_2rem_1fr] items-center gap-3 border-b border-line/5 px-5 py-3 ${row.teamId === currentTeamId ? "bg-acc/10 font-semibold" : ""}`}>
              <span className="font-mono text-sm tabular-nums text-acc">{`${rankMedal(row.rank)}${ordinal(row.rank)}`}</span>
              <Link to={teamRoute(row.teamId)} params={{ teamId: row.teamId }} aria-label={`Open ${row.teamName} team page`} className="flex items-center justify-center rounded transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc">{teamById(row.teamId) ? <TeamLogo team={teamById(row.teamId)!} className="size-7" /> : <span className="font-mono text-[10px] text-mute">{row.teamAbbr}</span>}</Link>
              <span className="text-right font-mono text-sm tabular-nums text-ink">{format(row.value)}</span>
            </div>
          )) : <p className="p-6 text-center font-mono text-xs text-mute">Rankings are unavailable until team stats load.</p>}
        </div>
        <footer className="border-t border-line/10 px-5 py-3 font-mono text-[10px] text-mute">Tied teams share the same rank.</footer>
      </section>
    </div>
  );
}

function LoadingPanel({ label = "Loading ESPN data…" }: { label?: string }) {
  return <Panel><p className="py-8 text-center font-mono text-[11px] uppercase tracking-wider text-faint">{label}</p></Panel>;
}

function stat(row: TeamSeasonStatRow, key: string): number {
  return Number(row.stats[key] ?? 0) || 0;
}

/** The Stats tab: team totals (and what opponents did against them) or each player's season. */
function StatsTab({ stats, loading, note }: { stats: any; loading: boolean; note?: string }) {
  const [view, setView] = useState<"team" | "players">("team");
  return (
    <div className="space-y-5">
      <div className="flex gap-1 rounded-lg border border-line/10 bg-panel p-1" role="tablist" aria-label="Stats view">
        {(["team", "players"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex-1 rounded-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              view === v ? "bg-acc text-black" : "text-mute hover:text-foreground"
            }`}
          >
            {v === "team" ? "Team" : "Players"}
          </button>
        ))}
      </div>
      {view === "team" ? <TeamTotals stats={stats} loading={loading} note={note} /> : <SeasonStats stats={stats} loading={loading} note={note} />}
    </div>
  );
}

/** A past season's Stats tab: the same tables, from the saved files. */
function PastStatsTab({ stats, loading, note, missing }: { stats: PastFootballStats | null; loading: boolean; note: string; missing: number }) {
  if (!stats && !loading) return <NoPast>No stats for this season.</NoPast>;
  return (
    <StatsTab
      stats={stats}
      loading={loading}
      note={missing > 0 ? `${note.split(" · ")[0]} · ${missing} ${missing === 1 ? "game has" : "games have"} no box score` : note}
    />
  );
}

function NoPast({ children }: { children: string }) {
  return (
    <Panel>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint">{children}</p>
    </Panel>
  );
}

type Side = TeamSideTotals;

/** Team totals vs opponents: per game, rates and season sums from each game's box score. */
function TeamTotals({ stats, loading, note }: { stats: any; loading: boolean; note?: string }) {
  if (loading || !stats) return <LoadingPanel label="Loading season statistics…" />;
  const t = stats.team as { games: number; for: Side; against: Side } | undefined;
  if (!t?.games)
    return (
      <Panel>
        <p className="font-mono text-[11px] uppercase tracking-wider text-faint">No finished games yet this season.</p>
      </Panel>
    );
  const g = t.games;
  const pg = (n: number) => (n / g).toFixed(1);
  const pct = (m: number, a: number) => (a ? `${Math.round((m / a) * 100)}%` : "—");
  const clock = (sec: number) => {
    if (Number.isNaN(sec)) return "—";
    const avg = Math.round(sec / g);
    return `${Math.floor(avg / 60)}:${String(avg % 60).padStart(2, "0")}`;
  };
  const rows: [string, (x: Side) => string, string?][] = [
    ["Points / game", (x) => pg(x.points)],
    ["Yards / game", (x) => pg(x.totalYards)],
    ["Passing yards / game", (x) => pg(x.passYards)],
    ["Rushing yards / game", (x) => pg(x.rushYards)],
    ["Yards / play", (x) => (x.plays ? (x.totalYards / x.plays).toFixed(1) : "—")],
    ["First downs / game", (x) => pg(x.firstDowns)],
    ["3rd down", (x) => `${pct(x.thirdDownMade, x.thirdDownAtt)} (${x.thirdDownMade}/${x.thirdDownAtt})`],
    ["4th down", (x) => `${pct(x.fourthDownMade, x.fourthDownAtt)} (${x.fourthDownMade}/${x.fourthDownAtt})`],
    // past college seasons: not in the saved box scores
    ...(Number.isNaN(t.for.redZoneAtt)
      ? []
      : ([
          ["Red zone TDs", (x) => `${pct(x.redZoneMade, x.redZoneAtt)} (${x.redZoneMade}/${x.redZoneAtt})`],
        ] as [string, (x: Side) => string][])),
    ["Turnovers", (x) => String(x.turnovers)],
    ["Penalties / game", (x) => `${pg(x.penalties)} (${pg(x.penaltyYards)} yds)`],
    ["Time of possession", (x) => clock(x.possession)],
  ];
  const margin = t.against.turnovers - t.for.turnovers;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Team stats"
        aside={
          <span className="label-mono">
            {g} GP · TO margin {margin > 0 ? `+${margin}` : margin}
          </span>
        }
      />
      <StatTable
        narrow
        headers={["", "Team", "Opponents"]}
        rows={rows.map(([label, f]) => [label, f(t.for), f(t.against)])}
      />
      {note ? <p className="px-4 pb-3 pt-2 text-xs text-mute">{note}</p> : null}
    </Panel>
  );
}

function SeasonStats({ stats, loading, note }: { stats: any; loading: boolean; note?: string }) {
  if (loading || !stats) return <LoadingPanel label="Loading season statistics…" />;
  const passing = stats.offense.passing;
  const rushing = stats.offense.rushing;
  const receiving = stats.offense.receiving;
  const defense = stats.defense;
  const kicking = stats.kicking;
  // a past season: only players still playing have a page to open, and a stat nobody kept is a dash
  const { linked, noTackles } = stats as Partial<PastFootballStats>;
  const shown = (row: TeamSeasonStatRow, k: string) => (linked && row.stats[k] === undefined ? "—" : stat(row, k));
  const name = (row: TeamSeasonStatRow) =>
    linked && !linked.has(row.id) ? row.name : <PlayerLink id={row.id} name={row.name} />;
  const hasFF = !linked || defense.some((r: TeamSeasonStatRow) => r.stats.forcedFumbles !== undefined);
  const defenders = linked
    ? [...defense].sort((a: TeamSeasonStatRow, b: TeamSeasonStatRow) => stat(b, "totalTackles") - stat(a, "totalTackles") || stat(b, "interceptions") - stat(a, "interceptions"))
    : defense;
  return (
    <div className="space-y-5">
      <Panel padded={false}>
        <PanelHeader title="Passing" aside={<span className="label-mono">{note ?? `${stats.gamesPlayed} GP`}</span>} />
        <StatTable headers={["Player", "GP", "C/ATT", "YDS", "AVG", "TD", "INT"]} rows={[...passing].sort((a: TeamSeasonStatRow, b: TeamSeasonStatRow) => stat(b,"passingYards") - stat(a,"passingYards")).map((r: TeamSeasonStatRow) => [name(r), stat(r,"gamesPlayed"), `${stat(r,"completions")}/${stat(r,"passingAttempts")}`, stat(r,"passingYards"), (stat(r,"passingYards") / Math.max(stat(r,"passingAttempts"),1)).toFixed(1), stat(r,"passingTouchdowns"), stat(r,"interceptions")])} />
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel padded={false}>
          <PanelHeader title="Rushing" />
          <StatTable headers={["Player", "GP", "CAR", "YDS", "AVG", "TD"]} rows={[...rushing].sort((a: TeamSeasonStatRow, b: TeamSeasonStatRow) => stat(b,"rushingYards") - stat(a,"rushingYards")).map((r: TeamSeasonStatRow) => [name(r), stat(r,"gamesPlayed"), stat(r,"rushingAttempts"), stat(r,"rushingYards"), (stat(r,"rushingYards") / Math.max(stat(r,"rushingAttempts"),1)).toFixed(1), stat(r,"rushingTouchdowns")])} />
        </Panel>
        <Panel padded={false}>
          <PanelHeader title="Receiving" />
          <StatTable headers={["Player", "GP", "REC", "YDS", "AVG", "TD"]} rows={[...receiving].sort((a: TeamSeasonStatRow, b: TeamSeasonStatRow) => stat(b,"receivingYards") - stat(a,"receivingYards")).map((r: TeamSeasonStatRow) => [name(r), stat(r,"gamesPlayed"), stat(r,"receptions"), stat(r,"receivingYards"), (stat(r,"receivingYards") / Math.max(stat(r,"receptions"),1)).toFixed(1), stat(r,"receivingTouchdowns")])} />
        </Panel>
      </div>
      {noTackles ? (
        defenders.length > 0 && (
          <Panel padded={false}>
            <PanelHeader title="Interceptions" />
            <StatTable narrow headers={["Player", "INT"]} rows={defenders.map((r: TeamSeasonStatRow) => [name(r), stat(r, "interceptions")])} />
            <p className="px-4 pb-3 pt-2 text-xs text-mute">ESPN has no tackles or sacks for this season.</p>
          </Panel>
        )
      ) : (
      <Panel padded={false}>
        <PanelHeader title="Defense" />
        <StatTable headers={["Player", "GP", "TKL", "SOLO", "SACK", "TFL", "PD", "INT", ...(hasFF ? ["FF"] : [])]} rows={defenders.map((r: TeamSeasonStatRow) => [name(r), stat(r,"gamesPlayed"), shown(r,"totalTackles"), shown(r,"soloTackles"), shown(r,"sacks"), shown(r,"tacklesForLoss"), shown(r,"passesDefended"), shown(r,"interceptions"), ...(hasFF ? [shown(r,"forcedFumbles")] : [])])} />
      </Panel>
      )}
      {kicking.length > 0 && <Panel padded={false}>
        <PanelHeader title="Kicking" />
        <StatTable headers={["Player", "GP", "FG", "FGA", "XP", "XPA"]} rows={kicking.map((r: TeamSeasonStatRow) => [name(r), stat(r,"gamesPlayed"), stat(r,"fieldGoalsMade"), stat(r,"fieldGoalAttempts"), stat(r,"extraPointsMade"), stat(r,"extraPointAttempts")])} />
      </Panel>}
    </div>
  );
}

function PlayerLink({ id, name }: { id: string; name: string }) { const league = useLeague(); return <Link to={playerRoute(league)} params={{ playerId: id }} className="hover:text-acc">{name}</Link>; }

function StatTable({ headers, rows, narrow = false }: { headers: string[]; rows: (ReactNode)[][]; narrow?: boolean }) {
  return <div className="overflow-x-auto"><table className={`w-full text-sm ${narrow ? "" : "min-w-[560px]"}`}><thead><tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">{headers.map((h) => <th key={h} className="px-3 py-2 font-normal first:px-4 last:px-4">{h}</th>)}</tr></thead><tbody className="divide-y divide-line/5">{rows.map((row, i) => <tr key={`${String(row[0])}-${i}`} className="hover:bg-line/5">{row.map((cell, j) => <td key={j} className={`px-3 py-2.5 ${j === 0 ? "px-4 font-medium" : "font-mono tabular-nums text-mute"}`}>{cell}</td>)}</tr>)}</tbody></table></div>;
}

function RosterTab({ roster, loading, aside = "ESPN · current roster", linked }: {
  roster: LiveRosterPlayer[];
  loading: boolean;
  aside?: string;
  /** A past season: the players who still have a page to open. */
  linked?: Set<string>;
}) {
  if (loading) return <LoadingPanel label="Loading roster…" />;
  const groups = roster.reduce<Record<string, LiveRosterPlayer[]>>((acc, player) => {
    const key = player.position || "ATH";
    (acc[key] ??= []).push(player);
    return acc;
  }, {});
  return <Panel padded={false}><PanelHeader title="Roster" aside={<span className="label-mono">{aside}</span>} /><div className="grid gap-0 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(groups).map(([position, players]) => <div key={position} className="border-b border-r border-line/5"><div className="border-b border-line/5 px-4 py-2 font-mono text-[10px] uppercase tracking-wider text-faint">{position === "ATH" && linked ? "Position not listed" : position}</div>{players.map((p) => <div key={p.id} className="flex items-center gap-3 border-b border-line/5 px-4 py-3 last:border-0 hover:bg-line/5"><div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-line/10">{p.headshot ? <img src={p.headshot} alt="" className="size-full object-cover" /> : <span className="font-mono text-[10px] text-mute">#{p.jersey ?? "—"}</span>}</div><div className="min-w-0">{linked && !linked.has(p.id) ? <span className="truncate font-medium">{p.name}</span> : <PlayerRouteLink id={p.id} className="truncate font-medium hover:text-acc">{p.name}</PlayerRouteLink>}<div className="font-mono text-[10px] uppercase text-faint">#{p.jersey ?? "—"}{linked && p.position === "ATH" ? "" : ` · ${p.position}`}{p.college ? ` · ${p.college}` : ""}</div></div></div>)}</div>)}</div></Panel>;
}

/** A link to a player's page in the league being viewed. */
function PlayerRouteLink({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const league = useLeague();
  return <Link to={playerRoute(league)} params={{ playerId: id }} className={className}>{children}</Link>;
}

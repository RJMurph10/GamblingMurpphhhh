/**
 * A WNBA team's page, laid out like the NFL, NBA, NHL and MLB team pages: logo and name with the
 * record, the season picker, the straight-up / against-the-spread / over-under / points-vs-the-line
 * tiles, then Schedule, Stats and Roster tabs. Past seasons (ESPN's closing lines, 2021 on) switch the
 * whole page: record, tiles, schedule and stats.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { WnbaLogo } from "@/components/wnba/WnbaBits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WNBA_PAST_SEASONS, loadPastWnbaSeason } from "@/data/wnba/past-seasons";
import { PastHoopsRoster, PastHoopsStats, homeRoad } from "@/components/shared/PastHoops";
import { usePastTeam, type PastHoopsTeam } from "@/lib/shared/past-teams";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import {
  buildWnbaStandings,
  hasScore,
  recordText,
  statusText,
  type WnbaConference,
  type WnbaGame,
  type WnbaPlayerAvg,
  type WnbaStandingRow,
  type WnbaTeamRef,
} from "@/lib/wnba/wnba";
import { buildRatings, ratingRows } from "@/lib/wnba/wnba-model";
import { useWnbaPlayerAverages, useWnbaRoster } from "@/lib/wnba/use-wnba";

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

function Metric({
  label,
  value,
  sub,
  rank,
  of,
}: {
  label: string;
  value: string;
  sub?: string;
  rank?: number | null;
  of?: number;
}) {
  return (
    <Panel>
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-mute">
        {[rank ? `${ordinal(rank)}${of ? ` of ${of}` : ""}` : "", sub].filter(Boolean).join(" · ")}
      </p>
    </Panel>
  );
}

const isHomeOf = (g: WnbaGame, teamId: string) => g.home.team.id === teamId;
const marginOf = (g: WnbaGame, teamId: string) =>
  isHomeOf(g, teamId)
    ? (g.home.score as number) - (g.away.score as number)
    : (g.away.score as number) - (g.home.score as number);
/** The team's own spread (home line flipped for the road team), or null. */
const teamLine = (g: WnbaGame, teamId: string) => {
  const s = g.odds?.spread;
  return s == null ? null : isHomeOf(g, teamId) ? s : -s;
};
function totalResult(g: WnbaGame): "over" | "under" | "push" | null {
  const t = g.odds?.total;
  if (t == null || g.status !== "final" || !hasScore(g)) return null;
  const sum = (g.home.score as number) + (g.away.score as number);
  return sum > t ? "over" : sum < t ? "under" : "push";
}

/** The NFL page's tiles for a WNBA team, from finished regular-season games (like the record). */
export function wnbaLineRecord(games: WnbaGame[], teamId: string): TeamLineRecord {
  const r: TeamLineRecord = {
    su: { w: 0, l: 0, t: 0 },
    ats: { w: 0, l: 0, p: 0 },
    ou: { o: 0, u: 0, p: 0 },
    avgVsSpread: null,
    units: newUnits(),
  };
  const vs: number[] = [];
  for (const g of games) {
    if (g.part !== "reg" || g.status !== "final" || !hasScore(g)) continue;
    if (!isHomeOf(g, teamId) && g.away.team.id !== teamId) continue;
    const margin = marginOf(g, teamId);
    if (margin > 0) r.su.w++;
    else if (margin < 0) r.su.l++;
    const line = teamLine(g, teamId);
    const home = isHomeOf(g, teamId);
    addGameUnits(r.units!, {
      margin,
      points: (g.home.score as number) + (g.away.score as number),
      ml: home ? g.odds?.mlHome : g.odds?.mlAway,
      oppMl: home ? g.odds?.mlAway : g.odds?.mlHome,
      line,
      linePrice: home ? g.odds?.spreadOddsHome : g.odds?.spreadOddsAway,
      oppLinePrice: home ? g.odds?.spreadOddsAway : g.odds?.spreadOddsHome,
      total: g.odds?.total ?? null,
      overPrice: g.odds?.overOdds,
      underPrice: g.odds?.underOdds,
    });
    if (line !== null) {
      const v = margin + line;
      vs.push(v);
      if (v > 0) r.ats.w++;
      else if (v < 0) r.ats.l++;
      else r.ats.p++;
    }
    const ou = totalResult(g);
    if (ou === "over") r.ou.o++;
    else if (ou === "under") r.ou.u++;
    else if (ou === "push") r.ou.p++;
  }
  r.avgVsSpread = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  return r;
}

export function WnbaTeamDetail({
  team: liveTeam,
  games: liveGames,
  teams,
  conferences,
  loading,
}: {
  team: WnbaTeamRef;
  games: WnbaGame[];
  teams: WnbaTeamRef[];
  conferences: Map<string, WnbaConference>;
  loading: boolean;
}) {
  const [tab, setTab] = useState("schedule");
  // the season picker: this season from ESPN, past seasons from the saved closing lines
  const currentSeason = useMemo(
    () => String(new Date(liveGames[0]?.date ?? Date.now()).getFullYear()),
    [liveGames],
  );
  const [season, setSeason] = useState<string | null>(null);
  // once this season's last game is played, next season appears first (empty until its schedule is out)
  const over = liveGames.length > 0 && liveGames.every((g) => g.status === "final" || g.status === "postponed");
  const nextSeason = over ? String(Number(currentSeason) + 1) : null;
  const shown = season ?? nextSeason ?? currentSeason;
  const upcoming = nextSeason !== null && shown === nextSeason;
  const past = !upcoming && shown !== currentSeason;
  // a past season's stats and roster are saved files; this season's are ESPN's
  const pastTeam = usePastTeam<PastHoopsTeam>("wnba", shown, liveTeam.abbr, past && tab !== "schedule");
  const pastQ = useQuery({
    queryKey: ["wnba-past-season", season, teams.length > 0],
    queryFn: () => loadPastWnbaSeason(season!, teams),
    staleTime: Infinity,
    enabled: past,
  });
  const games = upcoming ? [] : past ? (pastQ.data ?? []) : liveGames;
  const busy = upcoming ? false : past ? pastQ.isLoading : loading;
  const team = liveTeam;

  const standings = useMemo(
    () =>
      buildWnbaStandings(
        games.filter((g) => g.part === "reg"),
        teams,
      ),
    [games, teams],
  );
  const teamGames = useMemo(
    () =>
      games
        .filter((g) => g.home.team.id === team.id || g.away.team.id === team.id)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [games, team.id],
  );
  const record = useMemo(() => wnbaLineRecord(teamGames, team.id), [teamGames, team.id]);
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: team.id,
      rows: () =>
        sideRanking(
          games,
          (gs, t) => wnbaLineRecord(gs, t.id),
          (t) => <RankLabel logo={<WnbaLogo team={t} className="size-5" />} name={t.name} />,
        ),
    }),
    [games, team.id],
  );
  const row = standings.get(team.id);
  const conf = conferences.get(team.confId);
  const eyebrow = conf?.name ?? "WNBA";

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <WnbaLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle eyebrow={eyebrow} title={team.name} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {row ? recordText(row.overall) : ""}
            </span>
          </div>
        </div>
      </div>

      <SeasonSelect
        value={shown}
        onChange={(v) => {
          setSeason(v);
          setTab("schedule");
        }}
        options={[
          ...(nextSeason ? [nextSeason] : []),
          currentSeason,
          ...WNBA_PAST_SEASONS.filter((y) => y !== currentSeason),
        ].map(
          (y) => ({ value: y, label: `${y} Season` }),
        )}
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
                  {upcoming
                    ? `${shown} · schedule not out yet`
                    : past
                      ? `${shown} · closing lines`
                      : `${currentSeason} · ESPN`}
                </span>
              }
            />
            <Schedule team={team} games={teamGames} loading={busy} />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          {past ? (
            <PastHoopsStats
              data={pastTeam.team}
              loading={pastTeam.isLoading}
              split={homeRoad(teamGames, (t) => t.id === team.id)}
              note={`${shown} regular season`}
              path="/wnba/players/$playerId"
            />
          ) : (
            <StatsTab
              team={team}
              row={row}
              standings={standings}
              games={games}
              season={Number(season ?? currentSeason)}
            />
          )}
        </TabsContent>
        <TabsContent value="roster" className="mt-5">
          {past ? (
            <PastHoopsRoster
              data={pastTeam.team}
              loading={pastTeam.isLoading}
              season={shown}
              path="/wnba/players/$playerId"
            />
          ) : (
            <Panel padded={false}>
              <PanelHeader
                title="Roster"
                aside={<span className="label-mono">ESPN · current roster</span>}
              />
              <Roster team={team} />
            </Panel>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function rankOf(
  rows: WnbaStandingRow[],
  teamId: string,
  get: (r: WnbaStandingRow) => number,
  higherIsBetter = true,
) {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => (higherIsBetter ? get(b) - get(a) : get(a) - get(b)));
  const i = sorted.findIndex((r) => r.teamId === teamId);
  return i < 0 ? null : i + 1;
}

/** Stats: scoring, the model's ratings and splits, ranked across the league. */
function StatsTab({
  team,
  row,
  standings,
  games,
  season,
}: {
  team: WnbaTeamRef;
  row: WnbaStandingRow | undefined;
  standings: Map<string, WnbaStandingRow>;
  games: WnbaGame[];
  season: number;
}) {
  const [view, setView] = useState<"team" | "players">("team");
  const all = [...standings.values()].filter((r) => r.overall.wins + r.overall.losses > 0);
  const ratings = useMemo(() => {
    const rows = ratingRows(buildRatings(games.filter((g) => g.status === "final")));
    return rows.filter((r) => standings.has(r.teamId));
  }, [games, standings]);
  const mine = ratings.find((r) => r.teamId === team.id);
  const rankBy = (get: (r: (typeof ratings)[number]) => number, high = true) =>
    mine
      ? [...ratings]
          .sort((a, b) => (high ? get(b) - get(a) : get(a) - get(b)))
          .findIndex((r) => r.teamId === team.id) + 1
      : null;
  const gp = row ? row.overall.wins + row.overall.losses : 0;
  const net = row ? row.ppg - row.oppPpg : 0;
  return (
    <div className="space-y-5">
      <div
        className="flex gap-1 rounded-lg border border-line/10 bg-panel p-1"
        role="tablist"
        aria-label="Stats view"
      >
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
      {view === "players" ? (
        <PlayerStats team={team} season={season} />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Points / game"
            value={gp ? row!.ppg.toFixed(1) : "—"}
            rank={gp ? rankOf(all, team.id, (r) => r.ppg) : null}
            of={all.length}
          />
          <Metric
            label="Points allowed / game"
            value={gp ? row!.oppPpg.toFixed(1) : "—"}
            rank={gp ? rankOf(all, team.id, (r) => r.oppPpg, false) : null}
            of={all.length}
            sub="fewer is better"
          />
          <Metric
            label="Point differential"
            value={gp ? `${net >= 0 ? "+" : ""}${net.toFixed(1)}` : "—"}
            rank={gp ? rankOf(all, team.id, (r) => r.ppg - r.oppPpg) : null}
            of={all.length}
            sub="per game"
          />
          <Metric
            label="Model power"
            value={mine ? `${mine.net >= 0 ? "+" : ""}${mine.net.toFixed(1)}` : "—"}
            rank={mine?.rank}
            of={ratings.length}
            sub="per 100 possessions vs average"
          />
          <Metric
            label="Model offense"
            value={mine ? mine.offense.toFixed(1) : "—"}
            rank={rankBy((r) => r.offense)}
            of={ratings.length}
            sub="points per 100 possessions"
          />
          <Metric
            label="Model defense"
            value={mine ? mine.defense.toFixed(1) : "—"}
            rank={rankBy((r) => r.defense, false)}
            of={ratings.length}
            sub="allowed per 100, lower is better"
          />
          <Metric
            label="Tempo"
            value={mine ? mine.tempo.toFixed(1) : "—"}
            rank={rankBy((r) => r.tempo)}
            of={ratings.length}
            sub="possessions per game"
          />
          <Metric
            label="Last 10"
            value={
              row ? `${row.last.filter(Boolean).length}-${row.last.filter((w) => !w).length}` : "—"
            }
            sub={row?.streak}
          />
        </div>
      )}
    </div>
  );
}

/** Per-game averages for the season picked (ESPN keeps every season's), the team's players by points. */
function PlayerStats({ team, season }: { team: WnbaTeamRef; season: number }) {
  const q = useWnbaPlayerAverages(season);
  const roster = useWnbaRoster(team.id);
  const all = q.data ?? [];
  const byTeam = all.filter((p) => p.teamId === team.id || p.teamAbbr === team.abbr);
  // if ESPN's rows carry no team, fall back to the current roster (this season only)
  const ids = new Set((roster.data ?? []).map((p) => p.id));
  const players = (byTeam.length ? byTeam : all.filter((p) => ids.has(p.id))).sort(
    (a, b) => b.pts - a.pts,
  );
  if (!players.length)
    return (
      <Panel>
        <p className="py-6 text-center font-mono text-xs text-mute">
          {q.isLoading ? "Loading player stats…" : "No player stats for this season."}
        </p>
      </Panel>
    );
  const pct = (v: number | null) => (v === null ? "—" : (v * 100).toFixed(1));
  const cols: [string, (p: WnbaPlayerAvg) => string][] = [
    ["GP", (p) => String(p.gp)],
    ["MIN", (p) => p.min.toFixed(1)],
    ["PTS", (p) => p.pts.toFixed(1)],
    ["REB", (p) => p.reb.toFixed(1)],
    ["AST", (p) => p.ast.toFixed(1)],
    ["STL", (p) => p.stl.toFixed(1)],
    ["BLK", (p) => p.blk.toFixed(1)],
    ["FG%", (p) => pct(p.fgPct)],
    ["3P%", (p) => pct(p.fg3Pct)],
  ];
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Players"
        aside={<span className="label-mono">per game · {season} regular season</span>}
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">Player</th>
              {cols.map(([l]) => (
                <th key={l} className="px-2 py-2 text-right font-normal">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {players.map((p) => (
              <tr key={p.id} className="hover:bg-line/5">
                <td className="px-4 py-2.5">
                  <Link
                    to="/wnba/players/$playerId"
                    params={{ playerId: p.id }}
                    className="font-medium hover:text-acc"
                  >
                    {p.name}
                  </Link>
                  <span className="ml-2 font-mono text-[10px] text-faint">{p.position}</span>
                </td>
                {cols.map(([l, f]) => (
                  <td key={l} className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums">
                    {f(p)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

const lineText = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

/** The NFL schedule's columns: date (venue, or time), the matchup with scores, the team's spread, the total. */
function Schedule({
  team,
  games,
  loading,
}: {
  team: WnbaTeamRef;
  games: WnbaGame[];
  loading: boolean;
}) {
  if (!games.length)
    return (
      <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">
        {loading ? "Loading schedule…" : "No games available."}
      </p>
    );
  return (
    <div className="overflow-x-auto">
      {/* fits a phone: fixed columns, 320px at the narrowest (no sideways scrolling) */}
      <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="w-[23%] px-4 py-2 font-normal">Date</th>
            <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
            <th className="w-[20%] whitespace-nowrap px-2 py-2 text-right font-normal">Spread</th>
            <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {games.map((g) => (
            <ScheduleRow key={g.id} game={g} team={team} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ScheduleRow({ game: g, team }: { game: WnbaGame; team: WnbaTeamRef }) {
  const me = isHomeOf(g, team.id) ? g.home.team : g.away.team;
  const final = g.status === "final" && hasScore(g);
  const live = g.status === "live";
  const mine = teamLine(g, team.id);
  let spreadClass = RESULT.none;
  if (final && mine !== null) {
    const v = marginOf(g, team.id) + mine;
    spreadClass = v > 0 ? RESULT.win : v < 0 ? RESULT.loss : RESULT.push;
  }
  const ou = final ? totalResult(g) : null;
  const totalClass = !ou
    ? RESULT.none
    : ou === "push"
      ? RESULT.push
      : ou === "over"
        ? RESULT.win
        : RESULT.loss;
  const d = new Date(g.date);
  const showScore = final || live;
  const where = g.location || g.venue || g.note?.split(" - ")[0];
  return (
    <tr className="hover:bg-line/5">
      <td
        suppressHydrationWarning
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
      >
        {d.getMonth() + 1}/{d.getDate()}
        {live ? (
          <span className="block text-[10px] text-acc">{statusText(g)}</span>
        ) : (
          // the start time under the date; where it's played goes under the matchup
          <span className="block text-[10px] text-faint">
            {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
        )}
      </td>
      <td className="px-2 py-2.5 text-center">
        <Link
          to="/wnba/games/$gameId"
          params={{ gameId: g.id }}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex justify-end">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-7 text-right">{showScore ? g.away.score : ""}</span>
              <WnbaLogo team={g.away.team} className="size-4" />
            </span>
          </span>
          <span className="text-center font-sans font-normal text-mute">@</span>
          <span className="flex justify-start">
            <span className="inline-flex items-center gap-1.5">
              <WnbaLogo team={g.home.team} className="size-4" />
              <span className="w-7 text-left">{showScore ? g.home.score : ""}</span>
            </span>
          </span>
        </Link>
        {where ? (
          <span
            className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
            title={where}
          >
            {where}
          </span>
        ) : null}
      </td>
      <td
        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
      >
        {mine == null ? (
          "—"
        ) : (
          <span className="inline-flex items-center justify-end gap-1">
            <WnbaLogo team={me} className="size-3.5" />
            {lineText(mine)}
          </span>
        )}
      </td>
      <td
        className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
      >
        {g.odds?.total ?? "—"}
      </td>
    </tr>
  );
}

function Roster({ team }: { team: WnbaTeamRef }) {
  const roster = useWnbaRoster(team.id);
  const players = [...(roster.data ?? [])].sort(
    (a, b) => Number(a.jersey ?? 999) - Number(b.jersey ?? 999),
  );
  if (!players.length)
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
            <th className="px-2 py-2 font-normal">Exp</th>
            <th className="px-4 py-2 font-normal">Hometown</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {players.map((p) => (
            <tr key={p.id} className="hover:bg-line/5">
              <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{p.jersey ?? ""}</td>
              <td className="px-2 py-2.5 font-medium">{p.name}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.position ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.height ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.year ?? ""}</td>
              <td className="px-4 py-2.5 text-xs text-mute">{p.hometown ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

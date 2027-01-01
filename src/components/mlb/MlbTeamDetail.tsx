/**
 * An MLB team's page, laid out like the NFL, NBA and NHL team pages: logo and name with the record,
 * the straight-up / run line / over-under / runs-vs-the-line tiles, then Schedule, Stats (Team | Players)
 * and Roster tabs.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { PastNote, PastPlayerTable, PastRoster } from "@/components/shared/PastPlayers";
import {
  MLB_LINES_NOTE,
  MLB_PAST_SEASONS,
  MLB_STATS_THROUGH,
  loadPastMlbSeason,
} from "@/data/mlb/past-seasons";
import { getMlbPlayers } from "@/lib/mlb/mlb.functions";
import { usePastTeam, type PastMlbTeam } from "@/lib/shared/past-teams";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { MlbLogo } from "@/components/mlb/MlbBits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import {
  buildMlbStandings,
  hasScore,
  inningText,
  mlbTeamBetting,
  type MlbBetRecord,
  type MlbGame,
  type MlbStandingRow,
  type MlbTeamRef,
  runLinePrices,
} from "@/lib/mlb/mlb";
import { mlbRatings } from "@/lib/mlb/mlb-model";

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};
const gbText = (gb: number) => (gb % 1 ? gb.toFixed(1) : String(gb));

function Metric({
  label,
  value,
  sub,
  rank,
  of,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  rank?: number | null;
  of?: number;
  tone?: string;
}) {
  return (
    <Panel>
      <p className="label-mono">{label}</p>
      <p className={`mt-1 font-mono text-2xl tabular-nums ${tone ?? ""}`}>{value}</p>
      <p className="mt-1 text-xs text-mute">
        {[rank ? `${ordinal(rank)}${of ? ` of ${of}` : ""}` : "", sub].filter(Boolean).join(" · ")}
      </p>
    </Panel>
  );
}

const isHomeOf = (g: MlbGame, teamId: string) => g.home.team.id === teamId;
const marginOf = (g: MlbGame, teamId: string) =>
  isHomeOf(g, teamId)
    ? (g.home.score as number) - (g.away.score as number)
    : (g.away.score as number) - (g.home.score as number);
/** The team's run line (home line flipped for the road team), or null. */
const teamLine = (g: MlbGame, teamId: string) => {
  const s = g.odds?.spread;
  return s == null || s === 0 ? null : isHomeOf(g, teamId) ? s : -s;
};
function totalResult(g: MlbGame): "over" | "under" | "push" | null {
  const t = g.odds?.total;
  if (t == null || g.status !== "final" || !hasScore(g)) return null;
  const sum = (g.home.score as number) + (g.away.score as number);
  return sum > t ? "over" : sum < t ? "under" : "push";
}

/** The NFL page's tiles for an MLB team, from finished regular-season games (like the record). */
export function mlbLineRecord(games: MlbGame[], teamId: string): TeamLineRecord {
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
    else r.su.t++;
    const line = teamLine(g, teamId);
    const home = isHomeOf(g, teamId);
    // ±1.5 is never near −110: the run line counts only with real, sensible prices
    const rl = runLinePrices(g.odds);
    addGameUnits(r.units!, {
      margin,
      points: (g.home.score as number) + (g.away.score as number),
      ml: home ? g.odds?.mlHome : g.odds?.mlAway,
      oppMl: home ? g.odds?.mlAway : g.odds?.mlHome,
      line: rl ? line : null,
      linePrice: rl ? (home ? rl.home : rl.away) : null,
      oppLinePrice: rl ? (home ? rl.away : rl.home) : null,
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

export function MlbTeamDetail({
  team,
  games,
  standings,
  loading,
}: {
  team: MlbTeamRef;
  games: MlbGame[];
  standings: MlbStandingRow[];
  loading: boolean;
}) {
  const [tab, setTab] = useState("schedule");
  // the season picker: this season from ESPN, past seasons from the saved closing lines
  const currentSeason = useMemo(
    () => String(new Date(games.find((g) => g.part === "reg")?.date ?? Date.now()).getFullYear()),
    [games],
  );
  const [season, setSeason] = useState<string | null>(null);
  const liveGames = games; // this season's games: their team names and logos dress past seasons
  // once this season's last game is played, next season appears first (empty until its schedule is out)
  const over =
    liveGames.length > 0 &&
    liveGames.every((g) => g.status === "final" || g.status === "postponed");
  const nextSeason = over ? String(Number(currentSeason) + 1) : null;
  const shown = season ?? nextSeason ?? currentSeason;
  const upcoming = nextSeason !== null && shown === nextSeason;
  const past = !upcoming && shown !== currentSeason;
  // the players: saved files through MLB_STATS_THROUGH, ESPN's roster and stats after
  const saved = Number(shown) <= MLB_STATS_THROUGH;
  const wantPlayers = tab !== "schedule";
  const file = usePastTeam<PastMlbTeam>("mlb", shown, team.abbr, saved && wantPlayers);
  const liveId = team.id;
  const liveQ = useQuery({
    queryKey: ["mlb-players", liveId, shown],
    queryFn: () => getMlbPlayers({ data: { teamId: liveId, season: Number(shown) } }),
    staleTime: 30 * 60_000,
    enabled: !saved && wantPlayers,
    retry: 1,
  });
  const people = {
    data: saved ? file.team : (liveQ.data ?? null),
    loading: saved ? file.isLoading : liveQ.isLoading,
    season: shown,
  };
  const pastQ = useQuery({
    queryKey: ["mlb-past-season", season, games.length > 0],
    queryFn: () => loadPastMlbSeason(season!, liveGames),
    staleTime: Infinity,
    enabled: past,
  });
  const seasonGames = past ? (pastQ.data ?? []) : games;
  const pastStandings = useMemo(
    () => (past ? buildMlbStandings(pastQ.data ?? []) : []),
    [past, pastQ.data],
  );
  if (upcoming) {
    games = [];
    standings = [];
    loading = false;
  }
  if (past) {
    games = seasonGames;
    standings = pastStandings;
    loading = pastQ.isLoading;
  }
  // a past season's team is matched by abbreviation (this season's id is on the live games only)
  const mineOf = (g: MlbGame) =>
    past
      ? g.home.team.abbr === team.abbr || g.away.team.abbr === team.abbr
      : g.home.team.id === team.id || g.away.team.id === team.id;
  const pastTeam = past
    ? (seasonGames.find((g) => g.home.team.abbr === team.abbr)?.home.team ?? team)
    : team;
  team = pastTeam;
  const row = standings.find((r) => r.teamId === team.id);
  const teamGames = useMemo(
    () => games.filter(mineOf).sort((a, b) => a.date.localeCompare(b.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [games, team.id, past],
  );
  const record = useMemo(() => mlbLineRecord(teamGames, team.id), [teamGames, team.id]);
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: team.id,
      rows: () =>
        sideRanking(
          games,
          (gs, t) => mlbLineRecord(gs, t.id),
          (t) => <RankLabel logo={<MlbLogo team={t} className="size-5" />} name={t.name} />,
        ),
    }),
    [games, team.id],
  );
  // "AL · Central", short like the NFL's "AFC East"
  const eyebrow = row?.division ? row.division.replace(/^(AL|NL)\s+/, "$1 · ") : "MLB";

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <MlbLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle eyebrow={eyebrow} title={team.name} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {row ? `${row.wins}-${row.losses}` : ""}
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
          ...MLB_PAST_SEASONS.filter((y) => y !== currentSeason),
        ].map((y) => ({ value: y, label: `${y} Season` }))}
      />

      <LineRecordStrip record={record} spreadLabel="Run line" unit="runs" ranking={ranking} />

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
                      ? `${shown} · closing lines${MLB_LINES_NOTE[shown] ? ` (${MLB_LINES_NOTE[shown]})` : ""}`
                      : `${currentSeason} · ESPN`}
                </span>
              }
            />
            <Schedule team={team} games={teamGames} loading={loading} />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          <StatsTab
            team={team}
            row={row}
            all={standings.filter((r) => r.division)}
            games={games}
            players={<Players {...people} />}
          />
        </TabsContent>
        <TabsContent value="roster" className="mt-5">
          <Roster {...people} upcoming={upcoming} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function rankOf(
  rows: MlbStandingRow[],
  teamId: string,
  get: (r: MlbStandingRow) => number,
  higherIsBetter = true,
) {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => (higherIsBetter ? get(b) - get(a) : get(a) - get(b)));
  const i = sorted.findIndex((r) => r.teamId === teamId);
  return i < 0 ? null : i + 1;
}

const gp = (r: MlbStandingRow) => r.wins + r.losses;
const perGame = (n: number, r: MlbStandingRow) => (gp(r) ? n / gp(r) : 0);
const rec = (r: MlbBetRecord) => `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""}`;
const units = (u: number) => `${u > 0 ? "+" : ""}${u.toFixed(1)}u`;
const tone = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "");

type PlayersProps = { data: PastMlbTeam | null; loading: boolean; season: string };

/** Batters by plate appearances, then pitchers by innings. */
function Players({ data, loading, season }: PlayersProps) {
  if (!data?.bat.length && !data?.pit.length)
    return (
      <PastNote>{loading ? "Loading player stats…" : `No ${season} player stats yet.`}</PastNote>
    );
  const n = (v: number | null | undefined) => (v == null ? "—" : String(v));
  const avg = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(3).replace(/^0/, ""));
  const two = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2));
  const innings = (outs: number | null | undefined) =>
    outs == null ? "—" : `${Math.floor(outs / 3)}.${outs % 3}`;
  const aside = `${season} regular season`;
  return (
    <div className="space-y-5">
      <PastPlayerTable
        title="Batting"
        aside={aside}
        rows={data.bat}
        roster={data.roster}
        cols={[
          ["GP", (r) => n(r[1])],
          ["AVG", (r) => avg(r[10])],
          ["HR", (r) => n(r[5])],
          ["RBI", (r) => n(r[6])],
          ["R", (r) => n(r[3])],
          ["H", (r) => n(r[4])],
          ["AB", (r) => n(r[2])],
          ["SB", (r) => n(r[9])],
          ["BB", (r) => n(r[7])],
          ["SO", (r) => n(r[8])],
          ["OBP", (r) => avg(r[11])],
          ["SLG", (r) => avg(r[12])],
        ]}
      />
      <PastPlayerTable
        title="Pitching"
        aside={aside}
        rows={data.pit}
        roster={data.roster}
        cols={[
          ["W-L", (r) => `${n(r[3])}-${n(r[4])}`],
          ["ERA", (r) => two(r[9])],
          ["GP", (r) => n(r[1])],
          ["GS", (r) => n(r[2])],
          ["SV", (r) => n(r[5])],
          ["IP", (r) => innings(r[6])],
          ["SO", (r) => n(r[7])],
          ["BB", (r) => n(r[8])],
          ["WHIP", (r) => two(r[10])],
        ]}
      />
    </div>
  );
}

const POSITIONS = "SP RP CP P C 1B 2B 3B SS IF LF CF RF OF DH".split(" ");

function Roster({ data, loading, season, upcoming }: PlayersProps & { upcoming: boolean }) {
  if (!data?.roster.length)
    return <PastNote>{loading ? "Loading roster…" : "Roster unavailable."}</PastNote>;
  const games = new Map<number, number>();
  for (const r of [...data.bat, ...data.pit]) games.set(r[0], Math.max(games.get(r[0]) ?? 0, r[1]));
  return (
    <PastRoster
      roster={data.roster}
      games={games.size ? games : undefined}
      order={(p) => POSITIONS.indexOf(p) + 1 || POSITIONS.length + 1}
      aside={upcoming ? "ESPN · current roster" : `${season} season`}
    />
  );
}

/** Stats: scoring and the model (with league ranks), then the team against the closing lines. */
function StatsTab({
  team,
  row,
  all,
  games,
  players,
}: {
  team: MlbTeamRef;
  row: MlbStandingRow | undefined;
  all: MlbStandingRow[];
  games: MlbGame[];
  players: ReactNode;
}) {
  const [view, setView] = useState<"team" | "players">("team");
  const model = useMemo(() => {
    if (!games.length) return null;
    const r = mlbRatings(games);
    const mine = r.teams.get(team.id);
    if (!mine) return null;
    // the 30 clubs (the All-Star sides aren't in the standings)
    const clubs = new Set(all.map((x) => x.teamId));
    const rows = [...r.teams.entries()].filter(([id]) => clubs.has(id));
    const rank = (get: (x: { off: number; def: number }) => number, high = true) =>
      [...rows]
        .sort(([, a], [, b]) => (high ? get(b) - get(a) : get(a) - get(b)))
        .findIndex(([id]) => id === team.id) + 1;
    return {
      mine,
      of: rows.length,
      offRank: rank((x) => x.off),
      defRank: rank((x) => x.def, false),
      park: r.parks.get(team.id),
    };
  }, [games, team.id, all]);
  const b = useMemo(() => mlbTeamBetting(games, team.id), [games, team.id]);
  const diff = row ? row.runsFor - row.runsAgainst : 0;
  const toggle = (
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
  );
  if (view === "players")
    return (
      <div className="space-y-5">
        {toggle}
        {players}
      </div>
    );
  return (
    <div className="space-y-5">
      {toggle}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="Runs / game"
          value={row && gp(row) ? perGame(row.runsFor, row).toFixed(2) : "—"}
          rank={row ? rankOf(all, team.id, (r) => perGame(r.runsFor, r)) : null}
          of={all.length}
        />
        <Metric
          label="Runs allowed / game"
          value={row && gp(row) ? perGame(row.runsAgainst, row).toFixed(2) : "—"}
          rank={row ? rankOf(all, team.id, (r) => perGame(r.runsAgainst, r), false) : null}
          of={all.length}
          sub="fewer is better"
        />
        <Metric
          label="Run differential"
          value={row ? `${diff > 0 ? "+" : ""}${diff}` : "—"}
          rank={row ? rankOf(all, team.id, (r) => r.runsFor - r.runsAgainst) : null}
          of={all.length}
        />
        <Metric
          label="Win %"
          value={row && gp(row) ? row.pct.toFixed(3).replace(/^0/, "") : "—"}
          rank={row ? rankOf(all, team.id, (r) => r.pct) : null}
          of={all.length}
        />
        <Metric
          label="Model offense"
          value={model ? model.mine.off.toFixed(2) : "—"}
          rank={model?.offRank}
          of={model?.of}
          sub="1.00 = league average"
        />
        <Metric
          label="Model runs allowed"
          value={model ? model.mine.def.toFixed(2) : "—"}
          rank={model?.defRank}
          of={model?.of}
          sub="lower is better"
        />
        <Metric
          label="Park factor"
          value={model?.park ? model.park.toFixed(2) : "—"}
          sub="runs at home vs away"
        />
        <Metric
          label="Games behind"
          value={row ? (row.gb ? gbText(row.gb) : "—") : "—"}
          sub={row ? (row.gb ? "in the division" : "division leader") : undefined}
        />
      </div>

      <Panel padded={false}>
        <PanelHeader
          title="Moneyline record"
          aside={<span className="label-mono">1u a game · closing price</span>}
        />
        <div className="grid grid-cols-3 gap-3 p-4">
          {(
            [
              ["Every game", b.moneyline, ""],
              ["As favorite", b.asFavorite, ""],
              ["As underdog", b.asUnderdog, ""],
            ] as const
          ).map(([label, r, note]) => (
            <div key={label} className="rounded-lg border border-line/10 bg-panel2/20 px-3 py-2">
              <p className="label-mono">{label}</p>
              <p
                className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${tone(r.units)}`}
              >
                {rec(r)}
              </p>
              <p className="mt-0.5 text-[11px] text-mute">
                {units(r.units)}
                {note}
              </p>
            </div>
          ))}
        </div>
        <p className="px-4 pb-3 font-mono text-[10px] text-faint">
          Past results, not a prediction: a team&apos;s record against the line rarely carries
          forward.
        </p>
      </Panel>
    </div>
  );
}

const lineText = (n: number) => (n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

/** The NFL schedule's columns: date (time, or ballpark), the matchup with scores, the team's run line, the total. */
function Schedule({
  team,
  games,
  loading,
}: {
  team: MlbTeamRef;
  games: MlbGame[];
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
            <th className="w-[20%] whitespace-nowrap px-2 py-2 text-right font-normal">Run line</th>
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

function ScheduleRow({ game: g, team }: { game: MlbGame; team: MlbTeamRef }) {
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
  return (
    <tr className="hover:bg-line/5">
      <td
        suppressHydrationWarning
        className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
      >
        {d.getMonth() + 1}/{d.getDate()}
        {live ? (
          <span className="block text-[10px] text-acc">{inningText(g)}</span>
        ) : g.id.startsWith("sbr-") ? null : (
          // the start time under the date (past seasons saved no start time); where it's played goes
          // under the matchup
          <span className="block text-[10px] text-faint">
            {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          </span>
        )}
      </td>
      <td className="px-2 py-2.5 text-center">
        <Link
          to="/mlb/games/$gameId"
          params={{ gameId: g.id }}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex justify-end">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-6 text-right">{showScore ? g.away.score : ""}</span>
              <MlbLogo team={g.away.team} className="size-4" />
            </span>
          </span>
          <span className="text-center font-sans font-normal text-mute">@</span>
          <span className="flex justify-start">
            <span className="relative inline-flex items-center gap-1.5">
              <MlbLogo team={g.home.team} className="size-4" />
              <span className="w-6 text-left">{showScore ? g.home.score : ""}</span>
            </span>
          </span>
        </Link>
        {g.venue ? (
          <span
            className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
            title={g.venue}
          >
            {g.venue}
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
            <MlbLogo team={me} className="size-3.5" />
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

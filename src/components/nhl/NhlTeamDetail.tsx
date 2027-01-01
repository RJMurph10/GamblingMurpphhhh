/**
 * An NHL team's page, laid out like the NFL and NBA team pages: logo and name with the record, the
 * season picker, the straight-up / puck line / over-under tiles, then Schedule, Stats (Team | Players)
 * and Roster tabs.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { PastNote, PastPlayerTable, PastRoster } from "@/components/shared/PastPlayers";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import {
  loadPastNhlSeason,
  nhlLinesNote,
  nhlPastSeasonsOf,
  nhlSeasonLabel,
} from "@/data/nhl/past-seasons";
import { usePastTeam, type PastNhlTeam, type PastPerson } from "@/lib/shared/past-teams";
import { NhlLogo } from "@/components/nhl/NhlBits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import {
  buildStandings,
  canonAbbr,
  divisionOf,
  hasScore,
  nhlHeadshot,
  posGroup,
  statusText,
  teamsFromGames,
  type NhlGame,
  type NhlPlayer,
  type NhlStandingRow,
  type NhlTeamRef,
} from "@/lib/nhl/nhl";
import { buildRatings } from "@/lib/nhl/nhl-model";
import { useNhlPlayerIndex } from "@/lib/nhl/use-nhl";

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

const isHomeOf = (g: NhlGame, teamId: string) => g.home.team.id === teamId;

/** Over / under / push for a finished game with a total. */
export function nhlTotalResult(g: NhlGame): "over" | "under" | "push" | null {
  const t = g.odds?.total;
  if (t == null || !hasScore(g) || g.status !== "final") return null;
  const sum = (g.home.score as number) + (g.away.score as number);
  return sum > t ? "over" : sum < t ? "under" : "push";
}

/** The team's puck line (home line flipped for the road team), or null. */
const teamLine = (g: NhlGame, teamId: string) => {
  const s = g.odds?.spread;
  return s == null ? null : isHomeOf(g, teamId) ? s : -s;
};

/**
 * The NFL page's tiles for an NHL team, from finished regular-season and playoff games: straight up
 * (an overtime or shootout loss is a loss), on the puck line, over/under, and goals vs the line.
 */
export function nhlLineRecord(games: NhlGame[], teamId: string): TeamLineRecord {
  const r: TeamLineRecord = {
    su: { w: 0, l: 0, t: 0 },
    ats: { w: 0, l: 0, p: 0 },
    ou: { o: 0, u: 0, p: 0 },
    avgVsSpread: null,
    units: newUnits(),
  };
  const vs: number[] = [];
  for (const g of games) {
    if (g.part === "pre" || g.status !== "final" || !hasScore(g)) continue;
    const home = isHomeOf(g, teamId);
    if (!home && g.away.team.id !== teamId) continue;
    const margin = home
      ? (g.home.score as number) - (g.away.score as number)
      : (g.away.score as number) - (g.home.score as number);
    if (margin > 0) r.su.w++;
    else if (margin < 0) r.su.l++;
    else r.su.t++;
    const line = teamLine(g, teamId);
    const o = g.odds;
    const plPrice = home ? o?.spreadOddsHome : o?.spreadOddsAway;
    const oppPl = home ? o?.spreadOddsAway : o?.spreadOddsHome;
    addGameUnits(r.units!, {
      margin,
      points: (g.home.score as number) + (g.away.score as number),
      ml: home ? o?.mlHome : o?.mlAway,
      oppMl: home ? o?.mlAway : o?.mlHome,
      // ±1.5 is never near −110: the puck line counts only with its real prices
      line: plPrice == null || oppPl == null ? null : line,
      linePrice: plPrice,
      oppLinePrice: oppPl,
      total: o?.total ?? null,
      overPrice: o?.overOdds,
      underPrice: o?.underOdds,
    });
    if (line !== null) {
      const v = margin + line;
      vs.push(v);
      if (v > 0) r.ats.w++;
      else if (v < 0) r.ats.l++;
      else r.ats.p++;
    }
    const ou = nhlTotalResult(g);
    if (ou === "over") r.ou.o++;
    else if (ou === "under") r.ou.u++;
    else if (ou === "push") r.ou.p++;
  }
  r.avgVsSpread = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  return r;
}

/** Home and road records (W-L-OTL) from finished regular-season games. */
function splits(games: NhlGame[], teamId: string) {
  const out = { home: [0, 0, 0], road: [0, 0, 0] };
  for (const g of games) {
    if (g.part !== "reg" || g.status !== "final" || !hasScore(g)) continue;
    const home = isHomeOf(g, teamId);
    const us = (home ? g.home.score : g.away.score) as number;
    const them = (home ? g.away.score : g.home.score) as number;
    const rec = home ? out.home : out.road;
    const ot = (g.period ?? 3) > 3 || /OT|SO/i.test(g.statusDetail ?? "");
    rec[us > them ? 0 : ot ? 2 : 1]++;
  }
  return { home: out.home.join("-"), road: out.road.join("-") };
}

export function NhlTeamDetail({
  team,
  games: liveGames,
  standings: liveStandings,
  loading: liveLoading,
}: {
  team: NhlTeamRef;
  games: NhlGame[];
  standings: NhlStandingRow[];
  loading: boolean;
}) {
  const [tab, setTab] = useState("schedule");
  // the season picker: this season from ESPN, past seasons from the saved closing lines
  const current = useMemo(
    () => nhlSeasonLabel(liveGames.find((g) => g.part === "reg")?.date ?? Date.now()),
    [liveGames],
  );
  const [picked, setSeason] = useState<string | null>(null);
  const season = picked ?? current;
  const past = season !== current;
  const pastQ = useQuery({
    queryKey: ["nhl-past-season", season, liveGames.length > 0],
    queryFn: () => loadPastNhlSeason(season, teamsFromGames(liveGames)),
    staleTime: Infinity,
    enabled: past,
  });
  const pastStandings = useMemo(
    () => (past ? buildStandings(pastQ.data ?? []).filter((r) => r.gp > 0) : []),
    [past, pastQ.data],
  );
  const games = useMemo(
    () => (past ? (pastQ.data ?? []) : liveGames),
    [past, pastQ.data, liveGames],
  );
  const standings = past ? pastStandings : liveStandings;
  const loading = past ? pastQ.isLoading : liveLoading;
  // a past season's stats and roster are saved files; this season's are ESPN's
  const pastTeam = usePastTeam<PastNhlTeam>(
    "nhl",
    season,
    canonAbbr(team.abbr),
    past && tab !== "schedule",
  );
  const row = standings.find((r) => r.teamId === team.id);
  const division = divisionOf(team.abbr);
  const teamGames = useMemo(
    () =>
      games
        .filter(
          (g) => g.part !== "pre" && (g.home.team.id === team.id || g.away.team.id === team.id),
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [games, team.id],
  );
  const record = useMemo(() => nhlLineRecord(teamGames, team.id), [teamGames, team.id]);
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(
    () => ({
      currentId: team.id,
      rows: () =>
        sideRanking(
          games.filter((g) => g.part !== "pre"),
          (gs, t) => nhlLineRecord(gs, t.id),
          (t) => <RankLabel logo={<NhlLogo team={t} className="size-5" />} name={t.name} />,
        ),
    }),
    [games, team.id],
  );
  const split = useMemo(() => splits(teamGames, team.id), [teamGames, team.id]);

  // short like the NFL's "AFC East", so the logo stays beside the name on a phone
  const eyebrow = [division?.conference, division?.name].filter(Boolean).join(" · ") || "NHL";

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <NhlLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle eyebrow={eyebrow} title={team.name} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {row ? `${row.wins}-${row.losses}-${row.otLosses}` : ""}
            </span>
          </div>
        </div>
      </div>

      <SeasonSelect
        value={season}
        onChange={(v) => {
          setSeason(v);
          setTab("schedule");
        }}
        options={[current, ...nhlPastSeasonsOf(team.abbr).filter((y) => y !== current)].map(
          (y) => ({
            value: y,
            label: `${y} Season`,
          }),
        )}
      />

      <LineRecordStrip record={record} spreadLabel="Puck line" unit="goals" ranking={ranking} />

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
                  {past
                    ? [season, nhlLinesNote(season) || "closing lines"].join(" · ")
                    : `${current} · ESPN`}
                </span>
              }
            />
            <Schedule team={team} games={teamGames} loading={loading} />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          <StatsTab
            key={season}
            team={team}
            row={row}
            all={standings}
            games={games}
            split={split}
            players={
              past ? (
                <PastPlayers data={pastTeam.team} loading={pastTeam.isLoading} season={season} />
              ) : undefined
            }
          />
        </TabsContent>
        <TabsContent value="roster" className="mt-5">
          {past ? (
            <PastNhlRoster data={pastTeam.team} loading={pastTeam.isLoading} season={season} />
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
  rows: NhlStandingRow[],
  teamId: string,
  get: (r: NhlStandingRow) => number,
  higherIsBetter = true,
) {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => (higherIsBetter ? get(b) - get(a) : get(a) - get(b)));
  const i = sorted.findIndex((r) => r.teamId === teamId);
  return i < 0 ? null : i + 1;
}

const perGame = (n: number, gp: number) => (gp ? n / gp : 0);

/** Stats: Team (goals, ranks, model ratings, splits) or Players (skaters and goalies). */
function StatsTab({
  team,
  row,
  all,
  games,
  split,
  players,
}: {
  team: NhlTeamRef;
  row: NhlStandingRow | undefined;
  all: NhlStandingRow[];
  games: NhlGame[];
  split: { home: string; road: string };
  /** A past season's players, in place of this season's. */
  players?: ReactNode;
}) {
  const [view, setView] = useState<"team" | "players">("team");
  const rating = useMemo(() => {
    const r = buildRatings(games);
    if (!r) return null;
    const rows = [...r.teams.values()];
    const mine = r.teams.get(team.id);
    if (!mine) return null;
    const rank = (get: (x: (typeof rows)[number]) => number, high = true) =>
      [...rows]
        .sort((a, b) => (high ? get(b) - get(a) : get(a) - get(b)))
        .findIndex((x) => x.teamId === team.id) + 1;
    return {
      mine,
      of: rows.length,
      attackRank: rank((x) => x.attack),
      defenseRank: rank((x) => x.defense, false),
    };
  }, [games, team.id]);
  const gfpg = row ? perGame(row.goalsFor, row.gp) : 0;
  const gapg = row ? perGame(row.goalsAgainst, row.gp) : 0;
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
      {view === "team" ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric
            label="Goals / game"
            value={row?.gp ? gfpg.toFixed(2) : "—"}
            rank={row?.gp ? rankOf(all, team.id, (r) => perGame(r.goalsFor, r.gp)) : null}
            of={all.length}
          />
          <Metric
            label="Goals against / game"
            value={row?.gp ? gapg.toFixed(2) : "—"}
            rank={
              row?.gp ? rankOf(all, team.id, (r) => perGame(r.goalsAgainst, r.gp), false) : null
            }
            of={all.length}
            sub="fewer is better"
          />
          <Metric
            label="Goal differential"
            value={
              row
                ? `${row.goalsFor - row.goalsAgainst > 0 ? "+" : ""}${row.goalsFor - row.goalsAgainst}`
                : "—"
            }
            rank={row ? rankOf(all, team.id, (r) => r.goalsFor - r.goalsAgainst) : null}
            of={all.length}
          />
          <Metric
            label="Points"
            value={row ? String(row.points) : "—"}
            rank={row ? rankOf(all, team.id, (r) => r.points) : null}
            of={all.length}
            sub={
              row?.gp ? `${((100 * row.points) / (2 * row.gp)).toFixed(1)}% of possible` : undefined
            }
          />
          <Metric
            label="Model attack"
            value={rating ? rating.mine.attack.toFixed(2) : "—"}
            rank={rating?.attackRank}
            of={rating?.of}
            sub="1.00 = league average"
          />
          <Metric
            label="Model defense"
            value={rating ? rating.mine.defense.toFixed(2) : "—"}
            rank={rating?.defenseRank}
            of={rating?.of}
            sub="lower is better"
          />
          <Metric label="Home" value={split.home} sub="W-L-OTL" />
          <Metric label="Road" value={split.road} sub="W-L-OTL" />
        </div>
      ) : (
        (players ?? <PlayerStats team={team} />)
      )}
    </div>
  );
}

/** The team's own puck line text: "-1.5", "+1.5". */
const lineText = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

/** The NFL schedule's columns: date (time, or where), the matchup with scores, the team's puck line, the total. */
function Schedule({
  team,
  games,
  loading,
}: {
  team: NhlTeamRef;
  games: NhlGame[];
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
            <th className="w-[20%] whitespace-nowrap px-2 py-2 text-right font-normal">
              Puck line
            </th>
            <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {games.map((g) => (
            <NhlScheduleRow key={g.id} game={g} team={team} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NhlScheduleRow({ game: g, team }: { game: NhlGame; team: NhlTeamRef }) {
  const isHome = isHomeOf(g, team.id);
  const me = isHome ? g.home.team : g.away.team;
  const final = g.status === "final" && hasScore(g);
  const live = g.status === "live";
  const mine = teamLine(g, team.id);
  let spreadClass = RESULT.none;
  if (final && mine !== null) {
    const margin = isHome
      ? (g.home.score as number) - (g.away.score as number)
      : (g.away.score as number) - (g.home.score as number);
    const v = margin + mine;
    spreadClass = v > 0 ? RESULT.win : v < 0 ? RESULT.loss : RESULT.push;
  }
  const ou = final ? nhlTotalResult(g) : null;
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
          to="/nhl/games/$gameId"
          params={{ gameId: g.id }}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex justify-end">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-6 text-right">{showScore ? g.away.score : ""}</span>
              <NhlLogo team={g.away.team} className="size-4" />
            </span>
          </span>
          <span className="text-center font-sans font-normal text-mute">@</span>
          <span className="flex justify-start">
            <span className="relative inline-flex items-center gap-1.5">
              <NhlLogo team={g.home.team} className="size-4" />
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
            <NhlLogo team={me} className="size-3.5" />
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

function useTeamPlayers(teamId: string) {
  const q = useNhlPlayerIndex();
  const players = useMemo(
    () => (q.data?.players ?? []).filter((p) => p.teamId === teamId),
    [q.data, teamId],
  );
  return { q, players };
}

const POS_ORDER = { F: 0, D: 1, G: 2 } as const;

function Roster({ team }: { team: NhlTeamRef }) {
  const { q, players } = useTeamPlayers(team.id);
  const sorted = useMemo(
    () =>
      [...players].sort(
        (a, b) =>
          POS_ORDER[posGroup(a.position)] - POS_ORDER[posGroup(b.position)] ||
          Number(a.jersey ?? 99) - Number(b.jersey ?? 99),
      ),
    [players],
  );
  if (!sorted.length)
    return (
      <p className="px-4 py-8 text-center font-mono text-xs text-mute">
        {q.isLoading ? "Loading roster…" : "ESPN has no roster for this team."}
      </p>
    );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">#</th>
            <th className="px-2 py-2 font-normal">Player</th>
            <th className="px-2 py-2 font-normal">Pos</th>
            <th className="px-2 py-2 font-normal">Ht</th>
            <th className="px-2 py-2 font-normal">Wt</th>
            <th className="px-2 py-2 font-normal">Age</th>
            <th className="px-4 py-2 font-normal">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {sorted.map((p) => (
            <tr key={p.id} className="hover:bg-line/5">
              <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{p.jersey ?? ""}</td>
              <td className="px-2 py-2.5">
                <PlayerLink player={p} />
              </td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.position}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.height ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.weight ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.age ?? ""}</td>
              <td
                className={`px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider ${p.status ? "text-loss" : "text-faint"}`}
              >
                {p.status ?? "Active"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayerLink({ player: p }: { player: NhlPlayer }) {
  return (
    <Link
      to="/nhl/players/$playerId"
      params={{ playerId: p.id }}
      className="inline-flex items-center gap-2 font-medium hover:text-acc"
    >
      <img
        src={p.headshot || nhlHeadshot(p.id)}
        alt=""
        loading="lazy"
        className="size-7 rounded-full bg-panel2 object-cover"
        onError={(e) => (e.currentTarget.style.visibility = "hidden")}
      />
      {p.name}
    </Link>
  );
}

/** A past player's name, linked when ESPN lists one player by that name now. */
function usePastName() {
  const q = useNhlPlayerIndex();
  return useMemo(() => {
    const ids = new Map<string, string | null>();
    for (const p of q.data?.players ?? []) ids.set(p.name, ids.has(p.name) ? null : p.id);
    return (person: PastPerson) => {
      const id = ids.get(person[1]);
      if (!id) return <span className="font-medium">{person[1]}</span>;
      return (
        <Link
          to="/nhl/players/$playerId"
          params={{ playerId: id }}
          className="font-medium hover:text-acc"
        >
          {person[1]}
        </Link>
      );
    };
  }, [q.data]);
}

type PastProps = { data: PastNhlTeam | null; loading: boolean; season: string };

function PastPlayers({ data, loading, season }: PastProps) {
  const name = usePastName();
  if (!data)
    return <PastNote>{loading ? "Loading player stats…" : "No stats for this season."}</PastNote>;
  const n = (v: number | null | undefined) => (v == null ? "—" : String(v));
  const aside = `${season} regular season`;
  return (
    <div className="space-y-5">
      <PastPlayerTable
        title="Skaters"
        aside={aside}
        rows={data.skaters}
        roster={data.roster}
        name={name}
        cols={[
          ["GP", (r) => n(r[1])],
          ["G", (r) => n(r[2])],
          ["A", (r) => n(r[3])],
          ["PTS", (r) => n(r[4])],
          ["+/-", (r) => (r[5] != null && r[5] > 0 ? `+${r[5]}` : n(r[5]))],
          ["SOG", (r) => n(r[6])],
          ["TOI", (r) => fix(r[7])],
        ]}
      />
      <PastPlayerTable
        title="Goalies"
        aside={aside}
        rows={data.goalies}
        roster={data.roster}
        name={name}
        cols={[
          ["GP", (r) => n(r[1])],
          ["W-L-OT", (r) => `${n(r[2])}-${n(r[3])}-${n(r[4])}`],
          ["SV%", (r) => (r[5] == null ? "—" : r[5].toFixed(3).replace(/^0/, ""))],
          ["GAA", (r) => fix(r[6], 2)],
          ["SO", (r) => n(r[7])],
        ]}
      />
    </div>
  );
}

function PastNhlRoster({ data, loading, season }: PastProps) {
  const name = usePastName();
  if (!data)
    return <PastNote>{loading ? "Loading roster…" : "No roster for this season."}</PastNote>;
  return (
    <PastRoster
      roster={data.roster}
      games={new Map([...data.skaters, ...data.goalies].map((r) => [r[0], r[1]]))}
      order={(p) => POS_ORDER[posGroup(p)]}
      aside={`${season} season`}
      name={name}
    />
  );
}

const fix = (n: number | null | undefined, d = 1) => (n == null ? "—" : n.toFixed(d));

function PlayerStats({ team }: { team: NhlTeamRef }) {
  const { q, players } = useTeamPlayers(team.id);
  const skaters = players
    .filter((p) => p.stats?.gp && posGroup(p.position) !== "G")
    .sort((a, b) => (b.stats?.points ?? 0) - (a.stats?.points ?? 0));
  const goalies = players
    .filter((p) => p.stats?.gp && posGroup(p.position) === "G")
    .sort((a, b) => (b.stats?.gp ?? 0) - (a.stats?.gp ?? 0));
  if (!skaters.length && !goalies.length)
    return (
      <Panel>
        <p className="py-6 text-center font-mono text-xs text-mute">
          {q.isLoading ? "Loading player stats…" : "No player stats are available yet."}
        </p>
      </Panel>
    );
  const season = q.data!.statsSeason;
  const label = `Season totals · ${season - 1}-${String(season).slice(2)}`;
  return (
    <div className="space-y-5">
      <Panel padded={false}>
        <PanelHeader title="Skaters" aside={<span className="label-mono">{label}</span>} />
        <StatTable
          players={skaters}
          cols={[
            ["GP", (s) => String(s.gp)],
            ["G", (s) => String(s.goals ?? "—")],
            ["A", (s) => String(s.assists ?? "—")],
            ["PTS", (s) => String(s.points ?? "—")],
            [
              "+/-",
              (s) => (s.plusMinus == null ? "—" : `${s.plusMinus > 0 ? "+" : ""}${s.plusMinus}`),
            ],
            ["SOG", (s) => String(s.shots ?? "—")],
            ["TOI", (s) => fix(s.toi)],
          ]}
        />
      </Panel>
      {goalies.length ? (
        <Panel padded={false}>
          <PanelHeader title="Goalies" aside={<span className="label-mono">{label}</span>} />
          <StatTable
            players={goalies}
            cols={[
              ["GP", (s) => String(s.gp)],
              ["W-L-OT", (s) => `${s.wins ?? 0}-${s.losses ?? 0}-${s.otLosses ?? 0}`],
              ["SV%", (s) => (s.savePct == null ? "—" : s.savePct.toFixed(3).replace(/^0/, ""))],
              ["GAA", (s) => fix(s.gaa, 2)],
              ["SO", (s) => String(s.shutouts ?? "—")],
            ]}
          />
        </Panel>
      ) : null}
    </div>
  );
}

function StatTable({
  players,
  cols,
}: {
  players: NhlPlayer[];
  cols: [string, (s: NonNullable<NhlPlayer["stats"]>) => string][];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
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
                  to="/nhl/players/$playerId"
                  params={{ playerId: p.id }}
                  className="font-medium hover:text-acc"
                >
                  {p.name}
                </Link>
                <span className="ml-2 font-mono text-[10px] text-faint">{p.position}</span>
              </td>
              {cols.map(([l, f]) => (
                <td key={l} className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums">
                  {f(p.stats!)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

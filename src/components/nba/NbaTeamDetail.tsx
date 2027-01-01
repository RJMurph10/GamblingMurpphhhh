/**
 * An NBA team's page, laid out like the NFL team page: logo and name with the record, the straight-up /
 * ATS / over-under / vs-spread tiles, then Schedule, Stats (Team | Players) and Roster tabs.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { LineRecordStrip, RankLabel, sideRanking } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { NBA_CURRENT_SEASON, NBA_PAST_SEASONS, loadPastNbaSeason } from "@/data/nba/past-seasons";
import { PastHoopsRoster, PastHoopsStats, homeRoad } from "@/components/shared/PastHoops";
import { usePastTeam, type PastHoopsTeam } from "@/lib/shared/past-teams";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import { NbaLogo, statusText } from "@/components/nba/NbaBits";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  atsResult,
  divisionOf,
  hasScore,
  nbaHeadshot,
  ouResult,
  type NbaGame,
  type NbaPlayer,
  type NbaStandingRow,
  type NbaTeamRef,
} from "@/lib/nba/nba";
import { buildRatings, ratingRows } from "@/lib/nba/nba-model";
import { useNbaPlayerIndex, useNbaPrior, useNbaRoster, useNbaSchedule, useNbaStandings, useNbaTeams } from "@/lib/nba/use-nba";

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

function rankOf(rows: NbaStandingRow[], teamId: string, get: (r: NbaStandingRow) => number, higherIsBetter = true) {
  if (!rows.length) return null;
  const sorted = [...rows].sort((a, b) => (higherIsBetter ? get(b) - get(a) : get(a) - get(b)));
  const i = sorted.findIndex((r) => r.teamId === teamId);
  return i < 0 ? null : i + 1;
}

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

function Metric({ label, value, sub, rank, of }: { label: string; value: string; sub?: string; rank?: number | null; of?: number }) {
  return (
    <Panel>
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-mute">{[rank ? `${ordinal(rank)}${of ? ` of ${of}` : ""}` : "", sub].filter(Boolean).join(" · ")}</p>
    </Panel>
  );
}

export function NbaTeamDetail({ team }: { team: NbaTeamRef }) {
  const { games, isLoading } = useNbaSchedule(5 * 60_000);
  const { teams } = useNbaTeams();
  // the season picker: this season from ESPN, past seasons from the saved closing lines
  const [season, setSeason] = useState(NBA_CURRENT_SEASON);
  const past = season !== NBA_CURRENT_SEASON;
  const pastQ = useQuery({
    queryKey: ["nba-past-season", season, teams.length],
    queryFn: () => loadPastNbaSeason(season, teams),
    staleTime: Infinity,
    enabled: past,
  });
  const standings = useNbaStandings();
  const prior = useNbaPrior();
  const row = standings.rows.find((r) => r.teamId === team.id);
  const division = divisionOf(team.abbr);
  const [tab, setTab] = useState("schedule");
  // a past season's stats and roster are saved files; this season's are ESPN's
  const pastTeam = usePastTeam<PastHoopsTeam>("nba", season, team.abbr, past && tab !== "schedule");

  const teamGames = useMemo(
    () =>
      (past ? (pastQ.data ?? []) : games)
        // preseason games are left out (they don't count and books barely price them)
        .filter((g) => g.part !== "pre")
        .filter((g) => (past ? g.home.team.abbr === team.abbr || g.away.team.abbr === team.abbr : g.home.team.id === team.id || g.away.team.id === team.id))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [past, pastQ.data, games, team.id, team.abbr],
  );

  const rating = useMemo(() => {
    const finals = games.filter((g) => g.status === "final" && g.part !== "pre" && hasScore(g));
    const rows = ratingRows(buildRatings(finals, prior));
    return { rows, mine: rows.find((r) => r.teamId === team.id) };
  }, [games, prior, team.id]);

  // Straight up, against the spread and totals, from finished regular-season games (like the NFL tiles).
  const record = useMemo(() => nbaLineRecord(teamGames, team), [teamGames, team]);
  // tapping a record box ranks every team this season by units on it
  const ranking = useMemo(() => {
    const all = (past ? (pastQ.data ?? []) : games).filter((g) => g.part !== "pre");
    const me = all.find((g) => g.home.team.abbr === team.abbr)?.home.team.id ?? team.id;
    return {
      currentId: me,
      rows: () =>
        sideRanking(
          all,
          (gs, t) => nbaLineRecord(gs, t),
          (t) => <RankLabel logo={<NbaLogo team={t} className="size-5" />} name={t.name} />,
        ),
    };
  }, [past, pastQ.data, games, team.abbr, team.id]);

  // short like the NFL's "AFC East", so the logo stays beside the name on a phone
  const eyebrow = [division?.conference, division?.name].filter(Boolean).join(" · ") || "NBA";
  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <NbaLogo team={team} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <PageTitle eyebrow={eyebrow} title={team.name} />
            <span className="font-mono text-sm font-semibold tabular-nums text-mute">
              {!past && row ? `${row.wins}-${row.losses}` : record.su.w + record.su.l ? `${record.su.w}-${record.su.l}` : ""}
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
        options={[NBA_CURRENT_SEASON, ...NBA_PAST_SEASONS].map((y) => ({ value: y, label: `${y} Season` }))}
      />

      <LineRecordStrip record={record} ranking={ranking} />

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList className="w-full justify-start overflow-x-auto rounded-none border-b border-line/10 bg-transparent p-0">
          <TabsTrigger value="schedule" className={tabClass}>Schedule</TabsTrigger>
          <TabsTrigger value="stats" className={tabClass}>Stats</TabsTrigger>
          <TabsTrigger value="roster" className={tabClass}>Roster</TabsTrigger>
        </TabsList>
        <TabsContent value="schedule" className="mt-5">
          <Panel padded={false}>
            <PanelHeader title="Schedule" aside={<span className="label-mono">{past ? `${season} · closing lines` : `${NBA_CURRENT_SEASON} · ESPN`}</span>} />
            <Schedule team={team} games={teamGames} loading={past ? pastQ.isLoading : isLoading} />
          </Panel>
        </TabsContent>
        <TabsContent value="stats" className="mt-5">
          {past ? (
            <PastHoopsStats
              data={pastTeam.team}
              loading={pastTeam.isLoading}
              split={homeRoad(teamGames, (t) => t.abbr === team.abbr)}
              note={`${season} regular season`}
              path="/nba/players/$playerId"
            />
          ) : (
            <StatsTab team={team} row={row} all={standings.rows} rating={rating} />
          )}
        </TabsContent>
        <TabsContent value="roster" className="mt-5">
          {past ? (
            <PastHoopsRoster data={pastTeam.team} loading={pastTeam.isLoading} season={season} path="/nba/players/$playerId" />
          ) : (
            <Panel padded={false}>
              <PanelHeader title="Roster" aside={<span className="label-mono">ESPN · current roster</span>} />
              <Roster team={team} />
            </Panel>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

/** The NFL page's tiles for an NBA team: straight up, ATS, over/under and average margin vs the spread. */
export function nbaLineRecord(games: NbaGame[], team: Pick<NbaTeamRef, "id" | "abbr">): TeamLineRecord {
  const r: TeamLineRecord = { su: { w: 0, l: 0, t: 0 }, ats: { w: 0, l: 0, p: 0 }, ou: { o: 0, u: 0, p: 0 }, avgVsSpread: null, units: newUnits() };
  const vs: number[] = [];
  for (const g of games) {
    if (g.part === "pre" || g.status !== "final" || !hasScore(g)) continue;
    const home = g.home.team.id === team.id || g.home.team.abbr === team.abbr;
    const margin = home ? (g.home.score as number) - (g.away.score as number) : (g.away.score as number) - (g.home.score as number);
    if (margin > 0) r.su.w++;
    else if (margin < 0) r.su.l++;
    else r.su.t++;
    const spread = g.odds?.spread;
    // ESPN's NBA odds keep no spread/total prices: those are graded at −110
    addGameUnits(r.units!, {
      margin,
      points: (g.home.score as number) + (g.away.score as number),
      ml: home ? g.odds?.mlHome : g.odds?.mlAway,
      oppMl: home ? g.odds?.mlAway : g.odds?.mlHome,
      line: spread === null || spread === undefined ? null : home ? spread : -spread,
      total: g.odds?.total ?? null,
    });
    if (spread !== null && spread !== undefined) {
      const mine = home ? spread : -spread;
      const v = margin + mine;
      vs.push(v);
      if (v > 0) r.ats.w++;
      else if (v < 0) r.ats.l++;
      else r.ats.p++;
    }
    const ou = ouResult(g);
    if (ou === "over") r.ou.o++;
    else if (ou === "under") r.ou.u++;
    else if (ou === "push") r.ou.p++;
  }
  r.avgVsSpread = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  return r;
}

/** Stats: Team (scoring, ranks, model rating) or Players (per-game averages), like the NFL team page. */
function StatsTab({
  team,
  row,
  all,
  rating,
}: {
  team: NbaTeamRef;
  row: NbaStandingRow | undefined;
  all: NbaStandingRow[];
  rating: { rows: ReturnType<typeof ratingRows>; mine: ReturnType<typeof ratingRows>[number] | undefined };
}) {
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
      {view === "team" ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Points / game" value={row?.ppg ? row.ppg.toFixed(1) : "—"} rank={row?.ppg ? rankOf(all, team.id, (r) => r.ppg) : null} of={all.length} />
          <Metric label="Opp. points / game" value={row?.oppPpg ? row.oppPpg.toFixed(1) : "—"} rank={row?.oppPpg ? rankOf(all, team.id, (r) => r.oppPpg, false) : null} of={all.length} sub="fewer is better" />
          <Metric label="Scoring margin" value={row?.ppg ? `${row.diff > 0 ? "+" : ""}${row.diff.toFixed(1)}` : "—"} rank={row?.ppg ? rankOf(all, team.id, (r) => r.diff) : null} of={all.length} />
          <Metric
            label="Model net rating"
            value={rating.mine ? `${rating.mine.net > 0 ? "+" : ""}${rating.mine.net.toFixed(1)}` : "—"}
            rank={rating.mine?.rank}
            of={rating.rows.length}
            sub={rating.mine ? `off ${rating.mine.offense.toFixed(1)} · def ${rating.mine.defense.toFixed(1)}` : undefined}
          />
          <Metric label="Home" value={row?.home || "—"} />
          <Metric label="Road" value={row?.road || "—"} />
          <Metric label="Conference record" value={row?.conferenceRecord || "—"} />
          <Metric label="Games behind" value={row?.gamesBehind || "—"} />
        </div>
      ) : (
        <Panel padded={false}>
          <PanelHeader title="Player stats" />
          <PlayerStats team={team} />
        </Panel>
      )}
    </div>
  );
}

/** The team's own spread text: "-4.5", "+3", "PK". */
const teamSpread = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

/** The NFL schedule's columns: date (and where / what), the matchup with scores, the team's spread, the total. */
function Schedule({ team, games, loading }: { team: NbaTeamRef; games: NbaGame[]; loading: boolean }) {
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
            <NbaScheduleRow key={g.id} game={g} team={team} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NbaScheduleRow({ game: g, team }: { game: NbaGame; team: NbaTeamRef }) {
  const isHome = g.home.team.id === team.id || g.home.team.abbr === team.abbr;
  const me = isHome ? g.home.team : g.away.team;
  const final = g.status === "final" && hasScore(g);
  const live = g.status === "live";
  const spread = g.odds?.spread;
  const mine = spread == null ? null : isHome ? spread : -spread;
  const ats = final ? atsResult(g) : null;
  const ou = final ? ouResult(g) : null;
  const spreadClass = !ats ? RESULT.none : ats === "push" ? RESULT.push : ats === (isHome ? "home" : "away") ? RESULT.win : RESULT.loss;
  const totalClass = !ou ? RESULT.none : ou === "push" ? RESULT.push : ou === "over" ? RESULT.win : RESULT.loss;
  const d = new Date(g.date);
  const showScore = final || live;
  // where it's played (the arena), under the matchup; the note ("NBA Cup - Group Play") is on hover
  const under = g.venue || (g.note ? g.note.split(" - ")[0] : "");
  return (
    <tr className="hover:bg-line/5">
      <td suppressHydrationWarning className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute">
        {d.getMonth() + 1}/{d.getDate()}
        {live ? (
          <span className="block text-[10px] text-acc">{statusText(g)}</span>
        ) : (
          // the start time under the date; where it's played goes under the matchup
          <span className="block text-[10px] text-faint">{d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
        )}
      </td>
      <td className="px-2 py-2.5 text-center">
        <Link
          to="/nba/games/$gameId"
          params={{ gameId: g.id }}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex justify-end">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-8 text-right">{showScore ? g.away.score : ""}</span>
              <NbaLogo team={g.away.team} className="size-4" />
            </span>
          </span>
          <span className="text-center font-sans font-normal text-mute">@</span>
          <span className="flex justify-start">
            <span className="relative inline-flex items-center gap-1.5">
              <NbaLogo team={g.home.team} className="size-4" />
              <span className="w-8 text-left">{showScore ? g.home.score : ""}</span>
            </span>
          </span>
        </Link>
        {under ? (
          <span className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint" title={[g.venue, g.note].filter(Boolean).join(" · ")}>
            {under}
          </span>
        ) : null}
      </td>
      <td className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}>
        {mine == null ? (
          "—"
        ) : (
          <span className="inline-flex items-center justify-end gap-1">
            <NbaLogo team={me} className="size-3.5" />
            {teamSpread(mine)}
          </span>
        )}
      </td>
      <td className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}>
        {g.odds?.total ?? "—"}
      </td>
    </tr>
  );
}

function Roster({ team }: { team: NbaTeamRef }) {
  const q = useNbaRoster(team.id);
  const players = (q.data as NbaPlayer[] | undefined) ?? [];
  if (!players.length) return <p className="px-4 py-8 text-center font-mono text-xs text-mute">{q.isLoading ? "Loading roster…" : "ESPN has no roster for this team."}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">#</th>
            <th className="px-2 py-2 font-normal">Player</th>
            <th className="px-2 py-2 font-normal">Pos</th>
            <th className="px-2 py-2 font-normal">Ht</th>
            <th className="px-2 py-2 font-normal">Wt</th>
            <th className="px-2 py-2 font-normal">Age</th>
            <th className="px-2 py-2 font-normal">Exp</th>
            <th className="px-4 py-2 font-normal">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {players.map((p) => (
            <tr key={p.id} className="hover:bg-line/5">
              <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{p.jersey ?? ""}</td>
              <td className="px-2 py-2.5">
                <Link to="/nba/players/$playerId" params={{ playerId: p.id }} className="inline-flex items-center gap-2 font-medium hover:text-acc">
                  <img src={p.headshot || nbaHeadshot(p.id)} alt="" loading="lazy" className="size-7 rounded-full bg-panel2 object-cover" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                  {p.name}
                </Link>
              </td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.position}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.height ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.weight ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.age ?? ""}</td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">{p.experience === 0 ? "R" : (p.experience ?? "")}</td>
              <td className={`px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider ${p.status ? "text-loss" : "text-faint"}`}>{p.status ?? "Active"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlayerStats({ team }: { team: NbaTeamRef }) {
  const q = useNbaPlayerIndex();
  const players = useMemo(
    () =>
      (q.data?.players ?? [])
        .filter((p) => p.teamId === team.id && p.avg)
        .sort((a, b) => (b.avg?.pts ?? 0) - (a.avg?.pts ?? 0)),
    [q.data, team.id],
  );
  if (!players.length) return <p className="px-4 py-8 text-center font-mono text-xs text-mute">{q.isLoading ? "Loading player stats…" : "No player stats are available yet."}</p>;
  const cols: [string, (p: NbaPlayer) => string][] = [
    ["GP", (p) => String(p.avg!.gp)],
    ["MIN", (p) => p.avg!.min.toFixed(1)],
    ["PTS", (p) => p.avg!.pts.toFixed(1)],
    ["REB", (p) => p.avg!.reb.toFixed(1)],
    ["AST", (p) => p.avg!.ast.toFixed(1)],
    ["STL", (p) => p.avg!.stl.toFixed(1)],
    ["BLK", (p) => p.avg!.blk.toFixed(1)],
    ["FG%", (p) => (p.avg!.fgPct === null ? "—" : (p.avg!.fgPct * 100).toFixed(1))],
    ["3P%", (p) => (p.avg!.fg3Pct === null ? "—" : (p.avg!.fg3Pct * 100).toFixed(1))],
  ];
  return (
    <div className="overflow-x-auto">
      <p className="px-4 pt-3 font-mono text-[10px] uppercase tracking-wider text-faint">
        Per-game averages · {q.data!.statsSeason - 1}-{String(q.data!.statsSeason).slice(2)} season
      </p>
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">Player</th>
            {cols.map(([l]) => (
              <th key={l} className="px-2 py-2 text-right font-normal">{l}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {players.map((p) => (
            <tr key={p.id} className="hover:bg-line/5">
              <td className="px-4 py-2.5">
                <Link to="/nba/players/$playerId" params={{ playerId: p.id }} className="font-medium hover:text-acc">{p.name}</Link>
                <span className="ml-2 font-mono text-[10px] text-faint">{p.position}</span>
              </td>
              {cols.map(([l, f]) => (
                <td key={l} className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums">{f(p)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


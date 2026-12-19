import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import { CbaseEmpty, CbaseLogo } from "@/components/cbase/CbaseBits";
import { HeaderRank } from "@/components/shared/CollegeHoopsTeam";
import { ConferenceMark } from "@/components/shared/ConferenceMark";
import { LineRecordStrip } from "@/components/shared/LineRecordStrip";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  signed,
  type CbaseLine,
  type CbaseLinedGame,
  type CbaseTeamPage as CbaseTeamData,
} from "@/lib/cbase/cbase";
import { addGameUnits, newUnits, type TeamLineRecord } from "@/lib/shared/team-record";
import { useCbaseTeam } from "@/lib/cbase/use-cbase";

export const Route = createFileRoute("/cbase/teams/$teamId")({
  validateSearch: (search: Record<string, unknown>): { season?: number } => ({
    season: Number(search.season) || undefined,
  }),
  head: () => ({ meta: [{ title: "Team — GamblingCBASE" }] }),
  component: CbaseTeamPage,
});

const tabClass =
  "rounded-none border-b-2 border-transparent px-5 py-3 data-[state=active]:border-acc data-[state=active]:bg-transparent";

/**
 * Moneyline / run line / total records from every result, with units betting 1u each way at the closing
 * prices (the opener when no close was saved) on the games with lines.
 */
function cbaseLineRecord(data: CbaseTeamData | null | undefined, teamId: string): TeamLineRecord {
  const r: TeamLineRecord = {
    su: { w: 0, l: 0, t: 0 },
    ats: { w: 0, l: 0, p: 0 },
    ou: { o: 0, u: 0, p: 0 },
    avgVsSpread: null,
    units: newUnits(),
  };
  if (!data) return r;
  for (const [, , home, , hr, ar] of data.results) {
    const m = home === teamId ? hr - ar : ar - hr;
    if (m > 0) r.su.w++;
    else if (m < 0) r.su.l++;
    else r.su.t++;
  }
  for (const g of data.lined) {
    const line = g.close ?? g.open;
    if (!line) continue;
    const home = g.home === teamId;
    const margin = home ? g.hr - g.ar : g.ar - g.hr;
    const mine = line.rl == null ? null : home ? line.rl : -line.rl;
    addGameUnits(r.units!, {
      margin,
      points: g.hr + g.ar,
      ml: home ? line.mlH : line.mlA,
      oppMl: home ? line.mlA : line.mlH,
      line: mine,
      linePrice: home ? line.rlH : line.rlA,
      oppLinePrice: home ? line.rlA : line.rlH,
      total: line.tot,
      overPrice: line.ov,
      underPrice: line.un,
    });
    if (mine != null) {
      const v = margin + mine;
      if (v > 0) r.ats.w++;
      else if (v < 0) r.ats.l++;
      else r.ats.p++;
    }
    if (line.tot != null && line.tot > 0) {
      const pts = g.hr + g.ar;
      if (pts > line.tot) r.ou.o++;
      else if (pts < line.tot) r.ou.u++;
      else r.ou.p++;
    }
  }
  return r;
}

function CbaseTeamPage() {
  const { teamId } = Route.useParams();
  const { season } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data, isLoading } = useCbaseTeam(teamId, season);
  const lined = useMemo(() => new Map((data?.lined ?? []).map((g) => [g.id, g])), [data]);
  const record = useMemo(() => cbaseLineRecord(data, teamId), [data, teamId]);
  const [tab, setTab] = useState("schedule");

  if (isLoading) return <CbaseEmpty>Loading the team…</CbaseEmpty>;
  if (!data)
    return (
      <CbaseEmpty>That team isn&apos;t in this season&apos;s college baseball data.</CbaseEmpty>
    );
  const t = data.team;

  return (
    <>
      <div className="mb-4 flex items-center gap-4">
        <HeaderRank rank={t.rank && t.rank <= 25 ? t.rank : undefined} />
        <CbaseLogo team={t} className="size-14 shrink-0 sm:size-16" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            {/* the school, then its conference logo with the record beside it */}
            <PageTitle
              title={t.name}
              under={
                <>
                  <ConferenceMark key={t.conf} name={t.conf.toUpperCase()} full={t.conf} />
                  <span className="font-mono text-sm font-semibold tabular-nums text-mute">
                    {t.w}-{t.l}
                  </span>
                </>
              }
            />
          </div>
        </div>
      </div>
      <SeasonSelect
        value={String(data.season)}
        onChange={(v) => {
          setTab("schedule");
          navigate({ search: { season: Number(v) } });
        }}
        options={[...data.seasons]
          .sort((a, b) => b - a)
          .map((y) => ({ value: String(y), label: `${y} Season` }))}
      />
      <LineRecordStrip record={record} spreadLabel="Run line" />
      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList className="w-full justify-start overflow-x-auto rounded-none border-b border-line/10 bg-transparent p-0">
          <TabsTrigger value="schedule" className={tabClass}>
            Schedule
          </TabsTrigger>
          <TabsTrigger value="stats" className={tabClass}>
            Stats
          </TabsTrigger>
        </TabsList>
        <TabsContent value="stats" className="mt-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Model rank" value={t.rank ? `#${t.rank}` : "—"} />
            <StatCard
              label="Runs per game"
              value={`${(t.rs / Math.max(1, t.w + t.l)).toFixed(1)}–${(t.ra / Math.max(1, t.w + t.l)).toFixed(1)}`}
            />
            <StatCard
              label="Offense / defense"
              value={`${signed(t.off, 1)} / ${signed(t.dfn, 1)}`}
            />
            <StatCard label="Home park" value={`${signed(t.park, 2)} runs`} />
          </div>
        </TabsContent>
        <TabsContent value="schedule" className="mt-5">
          <Panel padded={false}>
            <PanelHeader
              title="Schedule"
              aside={<span className="label-mono">{data.season} · closing lines</span>}
            />
            <CbaseSchedule data={data} teamId={teamId} lined={lined} />
          </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}

/** The team's own run line / spread text: "-1.5", "+1.5", "PK". */
const teamSpread = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const RESULT = {
  win: "text-green-500 font-semibold",
  loss: "text-red-500 font-semibold",
  push: "text-yellow-400 font-semibold",
  none: "text-mute",
};

interface SchedRow {
  key: string;
  start: string;
  /** NCAA game id when the game has a lines page. */
  gameId?: string;
  home: string | null;
  away: string | null;
  homeName: string;
  awayName: string;
  hr?: number;
  ar?: number;
  line?: CbaseLine | null;
  /** The start has a real time (not just the day). */
  timed?: boolean;
}

/** The NBA schedule's columns: date, the matchup with scores, the team's run line, the total. */
function CbaseSchedule({
  data,
  teamId,
  lined,
}: {
  data: CbaseTeamData;
  teamId: string;
  lined: Map<string, CbaseLinedGame>;
}) {
  const town = (r: SchedRow) => (r.home ? data.teams[r.home]?.town : null) ?? "";
  const name = (k: string | null, fallback = "") => (k ? (data.teams[k]?.name ?? k) : fallback);
  const rows: SchedRow[] = [
    ...data.results.map(([id, date, home, away, hr, ar]) => {
      const g = lined.get(id);
      return {
        key: id,
        start: g?.start ?? `${date}T12:00:00`,
        gameId: g ? id : undefined,
        home,
        away,
        homeName: name(home),
        awayName: name(away),
        hr,
        ar,
        line: g ? (g.close ?? g.open) : null,
        timed: Boolean(g),
      };
    }),
    ...data.upcoming.map((u) => ({
      key: `u-${u.espn}`,
      start: u.start,
      home: u.home,
      away: u.away,
      homeName: u.homeName,
      awayName: u.awayName,
      line: u.close ?? u.open ?? null,
      timed: true,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));
  if (!rows.length)
    return (
      <p className="px-4 py-6 font-mono text-[11px] uppercase tracking-wider text-faint">
        No games available.
      </p>
    );
  // the model's top-25 rank at the logo's top-left, like the dashboard
  const Logo = ({ k, label }: { k: string | null; label: string }) => {
    const t = (k && data.teams[k]) || { name: label, conf: "", w: 0, l: 0, rs: 0, ra: 0 };
    const logo = <CbaseLogo team={t} className="size-4" />;
    if (!t.rank || t.rank > 25) return logo;
    return (
      <span className="relative inline-flex" title={`#${t.rank} ${t.name}`}>
        {logo}
        <span className="absolute -left-1.5 -top-1.5 font-mono text-[9px] font-bold leading-none text-acc">
          {t.rank}
        </span>
      </span>
    );
  };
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
          {rows.map((r) => {
            const isHome = r.home === teamId;
            const final = r.hr != null && r.ar != null;
            const margin = final ? (isHome ? r.hr! - r.ar! : r.ar! - r.hr!) : 0;
            const rl = r.line?.rl;
            const mine = rl == null ? null : isHome ? rl : -rl;
            const tot = r.line?.tot ?? null;
            const v = final && mine != null ? margin + mine : null;
            const spreadClass =
              v == null ? RESULT.none : v > 0 ? RESULT.win : v < 0 ? RESULT.loss : RESULT.push;
            const pts = final ? r.hr! + r.ar! : null;
            const totalClass =
              pts == null || tot == null
                ? RESULT.none
                : pts > tot
                  ? RESULT.win
                  : pts < tot
                    ? RESULT.loss
                    : RESULT.push;
            const d = new Date(r.start);
            const matchup = (
              <>
                <span className="flex justify-end">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-6 text-right">{final ? r.ar : ""}</span>
                    <Logo k={r.away} label={r.awayName} />
                  </span>
                </span>
                <span className="text-center font-sans font-normal text-mute">@</span>
                <span className="flex justify-start">
                  <span className="inline-flex items-center gap-1.5">
                    <Logo k={r.home} label={r.homeName} />
                    <span className="w-6 text-left">{final ? r.hr : ""}</span>
                  </span>
                </span>
              </>
            );
            const cls =
              "grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums";
            return (
              <tr key={r.key} className="hover:bg-line/5">
                <td
                  suppressHydrationWarning
                  className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute"
                >
                  {d.getMonth() + 1}/{d.getDate()}
                  {/* the first-pitch time (results without lines saved only the day) */}
                  {r.timed ? (
                    <span className="block text-[10px] text-faint">
                      {d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-2.5 text-center">
                  {r.gameId ? (
                    <Link
                      to="/cbase/games/$gameId"
                      params={{ gameId: r.gameId }}
                      className={`${cls} hover:text-acc`}
                    >
                      {matchup}
                    </Link>
                  ) : (
                    <span className={cls}>{matchup}</span>
                  )}
                  {/* where it's played: the home team's town */}
                  {town(r) ? (
                    <span
                      className="mx-auto block max-w-full truncate text-[10px] font-normal text-faint"
                      title={town(r)}
                    >
                      {town(r)}
                    </span>
                  ) : null}
                </td>
                <td
                  className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spreadClass}`}
                >
                  {mine == null ? "—" : teamSpread(mine)}
                </td>
                <td
                  className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${totalClass}`}
                >
                  {tot ?? "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

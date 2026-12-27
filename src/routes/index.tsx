/**
 * The home page: every league on one page (owner, Dec 20). Top to bottom: a row of every league (tap one
 * for its dashboard), the models graded together with a units chart, a ticker of each league's model
 * (logo, units, mini chart; drag it, tap for its Model page), then a tab per league (by logo) with that
 * league's own dashboard tables: live, upcoming by day and recent games (LeagueGames).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { LEAGUES, type League } from "@/lib/shared/leagues";
import { LEAGUE_LOGOS, leagueHome } from "@/lib/shared/league-logos";
import { useTodayGames, useWeekLeagues } from "@/lib/shared/live-leagues.functions";
import { useHomeModels, type HomeModel } from "@/lib/shared/home-models";
import { PROBES } from "@/components/home/HomeModelProbes";
import { LeagueGames } from "@/components/home/LeagueGames";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Home — every league, every model" },
      {
        name: "description",
        content:
          "Every league's betting models graded together, games live now and today's games across the NFL, NBA, NHL, MLB, college sports and lacrosse.",
      },
    ],
  }),
  component: HomePage,
});

const live = LEAGUES.filter((l) => l.live);
const byId = new Map<string, League>(live.map((l) => [l.id, l]));
const units = (u: number) => `${u > 0 ? "+" : ""}${u.toFixed(1)}u`;
const pct = (w: number, l: number) => (w + l ? `${((100 * w) / (w + l)).toFixed(1)}%` : "—");

function LeagueLogo({ id, className = "size-6" }: { id: string; className?: string }) {
  const src = LEAGUE_LOGOS[id];
  const l = byId.get(id);
  return src ? (
    <img src={src} alt={l?.short ?? id} className={`shrink-0 object-contain ${className}`} />
  ) : (
    <span
      className={`grid shrink-0 place-items-center font-mono text-[9px] text-mute ${className}`}
    >
      {l?.short ?? id}
    </span>
  );
}

/** A league's model page: the NFL's is /model, the rest under their prefix. */
const modelPath = (l: League) => (l.id === "nfl" ? "/model" : `${l.prefix}/model`);

const SAVED = "home-models-v1";

/** The last complete set of league records this browser worked out (none, or from more than a day ago). */
function readSavedModels(): HomeModel[] | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(SAVED) ?? "null") as {
      at: number;
      list: HomeModel[];
    } | null;
    return v && Date.now() - v.at < 86_400_000 && Array.isArray(v.list) ? v.list : null;
  } catch {
    return null;
  }
}

function writeSavedModels(list: HomeModel[]) {
  try {
    window.localStorage.setItem(SAVED, JSON.stringify({ at: Date.now(), list }));
  } catch {
    // storage full or blocked: the next visit just grades again
  }
}

/** Every league's record added up, and one line of total units over time (each league's latest value). */
function combine(ms: HomeModel[]): HomeModel | null {
  if (!ms.length) return null;
  const times = [...new Set(ms.flatMap((m) => (m.points ?? []).map((p) => p[0])))]
    .filter(Boolean)
    .sort((a, b) => a - b);
  const series = [
    0,
    ...times.map((t) =>
      ms.reduce((sum, m) => {
        const upTo = (m.points ?? []).filter((p) => p[0] <= t);
        return sum + (upTo.length ? upTo[upTo.length - 1][1] : 0);
      }, 0),
    ),
  ];
  return {
    league: "all",
    w: ms.reduce((s, m) => s + m.w, 0),
    l: ms.reduce((s, m) => s + m.l, 0),
    p: ms.reduce((s, m) => s + m.p, 0),
    units: ms.reduce((s, m) => s + m.units, 0),
    series,
    source: "live",
    span: "",
  };
}

function Spark({ series, className }: { series: number[]; className: string }) {
  const w = 300;
  const h = 60;
  if (series.length < 2) return <svg className={className} viewBox={`0 0 ${w} ${h}`} />;
  const mn = Math.min(...series);
  const mx = Math.max(...series);
  const pts = series
    .map(
      (v, i) =>
        `${((i / (series.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)).toFixed(1)}`,
    )
    .join(" ");
  const up = series[series.length - 1] >= 0;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Units ${units(series[series.length - 1])}`}
    >
      <polyline
        fill="none"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        className={up ? "stroke-win" : "stroke-loss"}
        points={pts}
      />
    </svg>
  );
}

/** Every league, a tap from its dashboard; it drifts sideways on its own until touched. */
function LeagueRow({ counts, liveIds }: { counts: Map<string, number>; liveIds: Set<string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => {
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: end ? 0 : el.scrollLeft + 96, behavior: "smooth" });
    }, 2500);
    return () => window.clearInterval(t);
  }, [paused]);
  // in season first (games today), then the rest
  const order = [...live].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  return (
    <div
      ref={ref}
      onPointerDown={() => setPaused(true)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="-mx-4 mb-5 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5"
      aria-label="Leagues"
    >
      {order.map((l) => {
        const n = counts.get(l.id) ?? 0;
        return (
          <Link
            key={l.id}
            to={leagueHome(l.id, l.prefix) as "/"}
            className={`glass flex w-[88px] shrink-0 snap-start flex-col items-center gap-1.5 p-2.5 transition-shadow hover:glow ${n ? "" : "opacity-60"}`}
          >
            <span className="relative">
              <LeagueLogo id={l.id} className="h-9 w-12" />
              {liveIds.has(l.id) ? (
                <span className="absolute -right-1 -top-1 size-2.5 animate-pulse rounded-full bg-loss" />
              ) : null}
            </span>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider">
              {l.short}
            </span>
            <span className="font-mono text-[9px] uppercase text-faint">
              {n ? `${n} today` : "off"}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/**
 * Each league's model (logo, units, mini chart): it scrolls on its own, and it can be dragged or swiped
 * (it waits a few seconds after) and tapped for that league's Model page.
 */
function Ticker({ models }: { models: HomeModel[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const hold = useRef(0);
  const drag = useRef<{ x: number; left: number; moved: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      const dt = t - last;
      last = t;
      if (Date.now() > hold.current && !drag.current) {
        el.scrollLeft += dt * 0.03;
        // two copies of the chips: past the first, jump back to the same spot in it
        const half = el.scrollWidth / 2;
        if (el.scrollLeft >= half) el.scrollLeft -= half;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [models.length]);
  if (!models.length) return null;
  const wait = () => {
    hold.current = Date.now() + 4000;
  };
  const chip = (m: HomeModel, k: string) => {
    const l = byId.get(m.league);
    if (!l) return null;
    return (
      <Link
        key={k}
        to={modelPath(l) as "/"}
        draggable={false}
        onClick={(e) => {
          // a drag isn't a tap
          if ((drag.current?.moved ?? 0) > 6) e.preventDefault();
        }}
        className="flex w-[200px] shrink-0 select-none items-center gap-2.5 rounded-xl border border-line/10 bg-panel px-3 py-2 hover:border-acc/40"
      >
        <LeagueLogo id={l.id} className="h-7 w-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold">{l.short}</span>
          <span
            className={`block font-mono text-xs tabular-nums ${m.units >= 0 ? "text-win" : "text-loss"}`}
          >
            {units(m.units)}
          </span>
          <span className="block whitespace-nowrap font-mono text-[9px] uppercase text-faint">
            {m.span ? `${m.span} season` : "this season"}
          </span>
        </span>
        <Spark series={m.series} className="h-8 w-14" />
      </Link>
    );
  };
  return (
    <div
      ref={ref}
      aria-label="Each league's model"
      className="-mx-4 flex cursor-grab gap-2 overflow-x-auto px-4 [scrollbar-width:none] active:cursor-grabbing sm:-mx-5 sm:px-5 [&::-webkit-scrollbar]:hidden"
      onTouchStart={wait}
      onTouchMove={wait}
      onWheel={wait}
      onMouseEnter={() => (hold.current = Number.MAX_SAFE_INTEGER)}
      onMouseLeave={() => {
        drag.current = null;
        wait();
      }}
      onMouseDown={(e) => {
        drag.current = { x: e.clientX, left: ref.current!.scrollLeft, moved: 0 };
      }}
      onMouseMove={(e) => {
        const d = drag.current;
        if (!d || !ref.current) return;
        const dx = e.clientX - d.x;
        d.moved = Math.max(d.moved, Math.abs(dx));
        ref.current.scrollLeft = d.left - dx;
      }}
      onMouseUp={() => {
        // keep the drag distance until the click that follows has read it
        window.setTimeout(() => (drag.current = null), 0);
        wait();
      }}
    >
      {models.map((m) => chip(m, `a-${m.league}`))}
      {models.map((m) => chip(m, `b-${m.league}`))}
    </div>
  );
}

/** League tabs by logo: each league with a game in the list (and how many); one league at a time. */
/** The leagues to look at: logo, plus today's games (or how many are live, with a green dot). */
function LeagueTabs({
  ids,
  value,
  counts,
  liveCounts,
  onChange,
}: {
  ids: string[];
  value: string;
  counts: Map<string, number>;
  liveCounts: Map<string, number>;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto p-0.5" role="tablist" aria-label="League">
      {ids.map((t) => {
        const on = liveCounts.get(t);
        const n = on ?? counts.get(t);
        return (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={value === t}
            aria-label={`${byId.get(t)?.short}${on ? `, ${on} live` : ""}`}
            onClick={() => onChange(t)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ring-1 ${
              value === t
                ? "bg-acc/10 text-acc ring-acc/40"
                : "text-mute ring-line/10 hover:text-foreground"
            }`}
          >
            <LeagueLogo id={t} className="h-5 w-6" />
            {on ? <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" /> : null}
            {n ? <span className="tabular-nums">{n}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function HomePage() {
  const todayQ = useTodayGames();
  const models = useHomeModels();
  const games = useMemo(() => todayQ.data ?? [], [todayQ.data]);
  const liveGames = games.filter((g) => g.state === "in");
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of games) m.set(g.league, (m.get(g.league) ?? 0) + 1);
    return m;
  }, [games]);
  const liveIds = new Set(liveGames.map((g) => g.league));
  const liveCounts = new Map<string, number>();
  for (const g of liveGames) liveCounts.set(g.league, (liveCounts.get(g.league) ?? 0) + 1);
  // one league at a time: any with games today or this week. Opens on one that's live, else playing today
  const weekQ = useWeekLeagues();
  const inWeek = new Set(weekQ.data ?? []);
  const tabs = live.map((l): string => l.id).filter((id) => counts.has(id) || inWeek.has(id));
  const [tab, setTab] = useState<string | null>(null);
  const cur =
    tab && tabs.includes(tab)
      ? tab
      : (tabs.find((id) => liveIds.has(id)) ?? tabs.find((id) => counts.has(id)) ?? tabs[0]);
  // each league's dashboard ★ record, worked out one league after another
  const [done, setDone] = useState<Record<string, HomeModel | null>>({});
  // two leagues at a time, so the whole total is ready sooner
  const waiting = PROBES.filter(([id]) => !(id in done));
  const next = waiting[0];
  const reporters = useMemo(
    () =>
      Object.fromEntries(
        PROBES.map(([id]) => [
          id,
          (m: HomeModel | null) => setDone((d) => (d[id] === m ? d : { ...d, [id]: m })),
        ]),
      ),
    [],
  );
  // a league that takes too long doesn't hold up the rest (its record still shows when it comes)
  useEffect(() => {
    if (!next) return;
    const id = next[0];
    const t = window.setTimeout(() => setDone((d) => (id in d ? d : { ...d, [id]: null })), 25_000);
    return () => window.clearTimeout(t);
  }, [next]);
  const mounted = PROBES.filter(
    ([id]) => id in done || waiting.slice(0, 2).some(([w]) => w === id),
  );
  // the lacrosse models' 2026 season counts like every other league's (seasons, never added across years)
  const list = useMemo(
    () => [
      ...PROBES.map(([id]) => done[id]).filter((m): m is HomeModel => Boolean(m)),
      ...(models.data?.models ?? []),
    ],
    [done, models.data],
  );
  const pending = PROBES.length - Object.keys(done).length;
  // never count up league by league (owner): show the whole total only once every league is in, and
  // until then the last complete total from this browser (so a return visit starts at the real value)
  const complete = pending === 0 && !models.isLoading;
  // read after the first render (the server has no saved copy, and both renders must match)
  const [saved, setSaved] = useState<HomeModel[] | null>(null);
  useEffect(() => setSaved(readSavedModels()), []);
  useEffect(() => {
    if (complete && list.length) writeSavedModels(list);
  }, [complete, list]);
  const shown = complete ? list : saved;
  const combined = useMemo(() => (shown ? combine(shown) : null), [shown]);
  const day = new Date().toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <>
      {mounted.map(([id, Probe]) => (
        <Probe key={id} report={reporters[id]} />
      ))}
      <LeagueRow counts={counts} liveIds={liveIds} />

      <Panel className="mb-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-faint">
          All models · ★ best bets · latest season of each league
          {!complete && shown ? " · updating" : ""}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span
            className={`font-disp text-4xl font-bold tabular-nums ${combined && combined.units < 0 ? "text-loss" : ""}`}
          >
            {combined ? (
              units(combined.units)
            ) : (
              <span className="inline-block h-9 w-40 animate-pulse rounded-lg bg-line/10 align-middle" />
            )}
          </span>
          {combined ? (
            <span className="font-mono text-xs text-mute">
              {combined.w}-{combined.l}
              {combined.p ? `-${combined.p}` : ""} · {pct(combined.w, combined.l)}
            </span>
          ) : null}
        </div>
        {combined ? (
          <Spark series={combined.series} className="mt-2 h-20 w-full" />
        ) : (
          <div className="mt-2 flex h-20 items-center justify-center rounded-lg bg-line/5 font-mono text-[10px] uppercase tracking-wider text-faint">
            Grading every league&apos;s model…
          </div>
        )}
        <p className="mt-2 font-mono text-[10px] text-faint">
          One season per league (the latest), never seasons added together. Each league&apos;s
          record is its dashboard&apos;s &ldquo;Model edge · ★ best bets&rdquo;: ★ picks on games
          and ★ player props, with games from before a rule went live filled in at the lines saved
          then (backtest). College lacrosse and the PLL count their ★ and ★★ picks. 1 unit a pick.
        </p>
        <div className="mt-4">
          <Ticker models={shown ?? []} />
        </div>
      </Panel>

      {cur ? (
        <section className="space-y-4" aria-label="Games">
          <LeagueTabs
            ids={tabs}
            value={cur}
            counts={counts}
            liveCounts={liveCounts}
            onChange={setTab}
          />
          <LeagueGames key={cur} league={cur} />
        </section>
      ) : (
        <Panel>
          <p className="text-center font-mono text-xs text-mute">
            {todayQ.isLoading || weekQ.isLoading
              ? "Loading games…"
              : "No games this week in any league."}
          </p>
        </Panel>
      )}
    </>
  );
}

/**
 * The home page: every league on one page (owner, Dec 20). Top to bottom: a row of every league (tap one
 * for its dashboard), the models graded together with a units chart, a ticker of each league's model
 * (logo, units, mini chart; drag it, tap for its Model page), the games live now and today's games in
 * every league's Recent games layout (no picks, no All tab), each with
 * tabs by league logo. Today is the Eastern date the leagues' schedules use; finished games stay at the
 * bottom of today's list as finals.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { LEAGUES, type League } from "@/lib/shared/leagues";
import { LEAGUE_LOGOS, leagueHome } from "@/lib/shared/league-logos";
import { useTodayGames, type TodayGame } from "@/lib/shared/live-leagues.functions";
import { useHomeModels, type HomeModel } from "@/lib/shared/home-models";
import { PROBES } from "@/components/home/HomeModelProbes";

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

/** A game's page on this site (the college lacrosse pages use the NCAA's ids, so its list). */
function gamePath(g: TodayGame): string {
  if (g.league === "nfl") return `/games/espn-${g.id}`;
  if (g.league === "cfb") return `/cfb/games/cfb-${g.id}`;
  if (g.league === "clax") return "/clax/games";
  return `/${g.league}/games/${g.id}`;
}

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
function LeagueTabs({
  games,
  value,
  onChange,
}: {
  games: TodayGame[];
  value: string;
  onChange: (v: string) => void;
}) {
  const counts = new Map<string, number>();
  for (const g of games) counts.set(g.league, (counts.get(g.league) ?? 0) + 1);
  const tabs = live.map((l) => l.id).filter((id) => counts.has(id));
  return (
    <div className="flex gap-1.5 overflow-x-auto px-4 pb-2" role="tablist" aria-label="League">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={value === t}
          aria-label={byId.get(t)?.short}
          onClick={() => onChange(t)}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ring-1 ${
            value === t
              ? "bg-acc/10 text-acc ring-acc/40"
              : "text-mute ring-line/10 hover:text-foreground"
          }`}
        >
          <LeagueLogo id={t} className="h-5 w-6" />
          <span className="tabular-nums">{counts.get(t)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Spread / total colors like every league's Recent games: neutral before the start, green/red against
 * the line while live or final (a push is yellow once final).
 */
function marketClasses(g: TodayGame): { spread: string; total: string } {
  const neutral = "text-mute";
  if (g.state === "pre" || g.home.score == null || g.away.score == null)
    return { spread: neutral, total: neutral };
  const win = "text-win font-semibold";
  const loss = "text-loss font-semibold";
  const push = g.state === "in" ? loss : "text-yellow-400 font-semibold";
  const a = g.away.score;
  const h = g.home.score;
  let spread = neutral;
  if (g.spread != null && g.spread !== 0) {
    const vs = (g.spread < 0 ? h - a : a - h) - Math.abs(g.spread);
    spread = vs > 0 ? win : vs < 0 ? loss : push;
  }
  let total = neutral;
  if (g.total != null) total = a + h > g.total ? win : a + h < g.total ? loss : push;
  return { spread, total };
}

function TeamLogo({ side }: { side: TodayGame["home"] }) {
  return side.logo ? (
    <img
      src={side.logo}
      alt={side.abbr}
      loading="lazy"
      className="size-5 shrink-0 object-contain"
    />
  ) : (
    <span className="grid size-5 shrink-0 place-items-center font-mono text-[8px] text-mute">
      {side.abbr}
    </span>
  );
}

const lineText = (n: number) => n.toFixed(1).replace(/\.0$/, "");

/** One game in the Recent games layout: time (league under it), matchup with the venue, spread, total. */
function GameRow({ g }: { g: TodayGame }) {
  const scored = g.state !== "pre";
  const { spread, total } = marketClasses(g);
  const time = new Date(g.start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const fav = g.spread == null || g.spread === 0 ? null : g.spread < 0 ? g.home : g.away;
  const score = (n: number | null) => (scored ? (n ?? "") : "");
  return (
    <tr className="hover:bg-line/5">
      <td className="overflow-hidden whitespace-nowrap px-4 py-2.5 font-mono text-mute">
        <span className={`block ${g.state === "in" ? "font-semibold text-acc" : ""}`}>
          {g.state === "pre" ? time : g.state === "post" ? "Final" : g.detail}
        </span>
      </td>
      <td className="px-2 py-2.5 text-center">
        <Link
          to={gamePath(g) as "/"}
          className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-1.5 font-mono font-semibold tabular-nums hover:text-acc"
        >
          <span className="flex items-center justify-end gap-1.5">
            <span className="w-7 text-right">{score(g.away.score)}</span>
            <TeamLogo side={g.away} />
          </span>
          <span className="font-sans font-normal text-mute">@</span>
          <span className="flex items-center gap-1.5">
            <TeamLogo side={g.home} />
            <span className="w-7 text-left">{score(g.home.score)}</span>
          </span>
        </Link>
        {g.venue ? (
          <span
            className="mx-auto block max-w-full truncate text-[10px] text-faint"
            title={g.venue}
          >
            {g.venue}
          </span>
        ) : null}
      </td>
      <td className={`whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums ${spread}`}>
        {g.spread == null ? (
          "—"
        ) : fav ? (
          <span className="inline-flex items-center justify-end gap-1">
            <TeamLogo side={fav} />-{lineText(Math.abs(g.spread))}
          </span>
        ) : (
          "PK"
        )}
      </td>
      <td className={`whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums ${total}`}>
        {g.total == null ? "—" : lineText(g.total)}
      </td>
    </tr>
  );
}

function GamesPanel({
  title,
  aside,
  games,
  empty,
}: {
  title: string;
  aside?: string;
  games: TodayGame[];
  empty: string;
}) {
  // one league at a time (no All tab): the first league with a game until another is tapped
  const [tab, setTab] = useState<string | null>(null);
  const first = live.find((l) => games.some((g) => g.league === l.id))?.id ?? "";
  const cur = tab && games.some((g) => g.league === tab) ? tab : first;
  const shown = games.filter((g) => g.league === cur);
  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={aside ? <span className="label-mono">{aside}</span> : undefined}
      />
      {games.length ? (
        <>
          <LeagueTabs games={games} value={cur} onChange={setTab} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
              <thead>
                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="w-[21%] px-4 py-2 font-normal">Time</th>
                  <th className="w-[37%] px-2 py-2 text-center font-normal">Matchup</th>
                  <th className="w-[22%] px-2 py-2 text-right font-normal">Spread</th>
                  <th className="w-[20%] px-4 py-2 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {shown.map((g) => (
                  <GameRow key={`${g.league}-${g.id}`} g={g} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">{empty}</p>
      )}
    </Panel>
  );
}

function HomePage() {
  const todayQ = useTodayGames();
  const models = useHomeModels();
  const games = useMemo(() => todayQ.data ?? [], [todayQ.data]);
  const liveGames = games.filter((g) => g.state === "in");
  // today's games that haven't started, then today's finals at the bottom
  const upcoming = [
    ...games.filter((g) => g.state === "pre"),
    ...games.filter((g) => g.state === "post").reverse(),
  ];
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of games) m.set(g.league, (m.get(g.league) ?? 0) + 1);
    return m;
  }, [games]);
  const liveIds = new Set(liveGames.map((g) => g.league));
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
          record is its dashboard&apos;s &ldquo;Model edge · ★ best bets&rdquo;; college lacrosse
          and the PLL count their ★ and ★★ picks. 1 unit a pick.
        </p>
        <div className="mt-4">
          <Ticker models={shown ?? []} />
        </div>
      </Panel>

      <div className="space-y-4">
        {liveGames.length ? (
          <GamesPanel
            title="Live now"
            aside={`${liveGames.length} live`}
            games={liveGames}
            empty=""
          />
        ) : null}
        <GamesPanel
          title="Today's games"
          aside={day}
          games={upcoming}
          empty={todayQ.isLoading ? "Loading today's games…" : "No games today in any league."}
        />
      </div>
    </>
  );
}

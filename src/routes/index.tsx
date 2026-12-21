/**
 * The home page: every league on one page (owner, Dec 20). Top to bottom: a row of every league (tap one
 * for its dashboard), the models graded together with a units chart, a ticker of each league's model
 * (logo, units, mini chart; tap for its Model page), the games live now and today's games, each with
 * tabs by league logo. Today is the Eastern date the leagues' schedules use; finished games stay at the
 * bottom of today's list as finals.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { LEAGUES, type League } from "@/lib/shared/leagues";
import { LEAGUE_LOGOS, leagueHome } from "@/lib/shared/league-logos";
import { useTodayGames, type TodayGame } from "@/lib/shared/live-leagues.functions";
import { useHomeModels, useTodayPicks, type HomeModel } from "@/lib/shared/home-models";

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

function Ticker({ models }: { models: HomeModel[] }) {
  if (!models.length) return null;
  const chip = (m: HomeModel, k: string) => {
    const l = byId.get(m.league);
    if (!l) return null;
    return (
      <Link
        key={k}
        to={modelPath(l) as "/"}
        className="flex w-[190px] shrink-0 items-center gap-2.5 rounded-xl border border-line/10 bg-panel px-3 py-2 hover:border-acc/40"
      >
        <LeagueLogo id={l.id} className="h-7 w-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold">{l.short}</span>
          <span
            className={`block font-mono text-xs tabular-nums ${m.units >= 0 ? "text-win" : "text-loss"}`}
          >
            {units(m.units)}
          </span>
          <span className="block font-mono text-[9px] uppercase text-faint">
            {m.source === "live" ? `live ${m.span}` : `${m.span} backtest`}
          </span>
        </span>
        <Spark series={m.series} className="h-8 w-14" />
      </Link>
    );
  };
  return (
    <div className="group relative -mx-4 overflow-hidden px-4 sm:-mx-5 sm:px-5">
      <div className="flex w-max gap-2 [animation:home-ticker_40s_linear_infinite] group-hover:[animation-play-state:paused] motion-reduce:[animation:none]">
        {models.map((m) => chip(m, `a-${m.league}`))}
        {models.map((m) => chip(m, `b-${m.league}`))}
      </div>
      <style>{`@keyframes home-ticker { to { transform: translateX(-50%); } }`}</style>
    </div>
  );
}

/** League tabs by logo: All, then each league with a game in the list (and how many). */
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
  const tabs = ["all", ...live.map((l) => l.id).filter((id) => counts.has(id))];
  return (
    <div className="flex gap-1.5 overflow-x-auto px-4 pb-2" role="tablist" aria-label="League">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={value === t}
          aria-label={t === "all" ? "All leagues" : byId.get(t)?.short}
          onClick={() => onChange(t)}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold ring-1 ${
            value === t
              ? "bg-acc/10 text-acc ring-acc/40"
              : "text-mute ring-line/10 hover:text-foreground"
          }`}
        >
          {t === "all" ? "All" : <LeagueLogo id={t} className="h-5 w-6" />}
          <span className="tabular-nums">{t === "all" ? games.length : counts.get(t)}</span>
        </button>
      ))}
    </div>
  );
}

function TeamLine({
  side,
  win,
  showScore,
}: {
  side: TodayGame["home"];
  win: boolean;
  showScore: boolean;
}) {
  return (
    <span className="flex items-center gap-2">
      {side.logo ? (
        <img src={side.logo} alt="" loading="lazy" className="size-5 shrink-0 object-contain" />
      ) : (
        <span className="size-5 shrink-0" />
      )}
      <span className={`min-w-0 flex-1 truncate ${win ? "font-semibold" : "text-mute"}`}>
        {side.name || side.abbr}
      </span>
      {showScore ? (
        <span className={`font-mono tabular-nums ${win ? "font-semibold" : "text-mute"}`}>
          {side.score ?? ""}
        </span>
      ) : null}
    </span>
  );
}

function GameRow({ g, picks }: { g: TodayGame; picks?: string[] }) {
  const scored = g.state !== "pre";
  const a = g.away.score ?? 0;
  const h = g.home.score ?? 0;
  const time = new Date(g.start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <Link
      to={gamePath(g) as "/"}
      className="flex items-center gap-3 border-b border-line/5 px-4 py-2.5 text-sm last:border-b-0 hover:bg-line/5"
    >
      <LeagueLogo id={g.league} className="h-6 w-7" />
      <span className="min-w-0 flex-1 space-y-1">
        <TeamLine side={g.away} win={!scored || a >= h} showScore={scored} />
        <TeamLine side={g.home} win={!scored || h >= a} showScore={scored} />
      </span>
      <span className="flex w-28 shrink-0 flex-col items-end gap-1 text-right">
        <span
          className={`font-mono text-[11px] ${g.state === "in" ? "font-semibold text-acc" : "text-mute"}`}
        >
          {g.state === "pre" ? time : g.detail}
        </span>
        {(picks ?? []).map((p) => (
          <span
            key={p}
            className="rounded-md bg-acc/10 px-1.5 py-0.5 font-mono text-[10px] text-acc ring-1 ring-acc/25"
          >
            ★ {p}
          </span>
        ))}
      </span>
    </Link>
  );
}

function GamesPanel({
  title,
  aside,
  games,
  picks,
  empty,
}: {
  title: string;
  aside?: string;
  games: TodayGame[];
  picks: Record<string, string[]>;
  empty: string;
}) {
  const [tab, setTab] = useState("all");
  const shown = tab === "all" ? games : games.filter((g) => g.league === tab);
  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={aside ? <span className="label-mono">{aside}</span> : undefined}
      />
      {games.length ? (
        <>
          <LeagueTabs
            games={games}
            value={games.some((g) => g.league === tab) ? tab : "all"}
            onChange={setTab}
          />
          <div>
            {(shown.length ? shown : games).map((g) => (
              <GameRow key={`${g.league}-${g.id}`} g={g} picks={picks[`${g.league}:${g.id}`]} />
            ))}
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
  const picks = useTodayPicks().data ?? {};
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
  const list = models.data?.models ?? [];
  const combined = models.data?.combined;
  const backtests = list.filter((m) => m.source === "backtest");
  const day = new Date().toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <>
      <LeagueRow counts={counts} liveIds={liveIds} />

      <Panel className="mb-4">
        <div className="font-mono text-[10px] uppercase tracking-wider text-faint">
          All models · best bets · {combined ? `this season (tracked live)` : "loading"}
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span
            className={`font-disp text-4xl font-bold tabular-nums ${combined && combined.units < 0 ? "text-loss" : ""}`}
          >
            {combined ? units(combined.units) : "—"}
          </span>
          {combined ? (
            <span className="font-mono text-xs text-mute">
              {combined.w}-{combined.l}
              {combined.p ? `-${combined.p}` : ""} · {pct(combined.w, combined.l)}
            </span>
          ) : null}
        </div>
        {combined ? <Spark series={combined.series} className="mt-2 h-20 w-full" /> : null}
        {backtests.length ? (
          <p className="mt-2 font-mono text-[10px] text-faint">
            Plus the lacrosse models&apos; best bets graded on past seasons:{" "}
            {backtests
              .map((m) => `${byId.get(m.league)?.short} ${units(m.units)} (${m.span})`)
              .join(" · ")}
            . Live-tracked picks are graded at -110, 1 unit each.
          </p>
        ) : null}
        <div className="mt-4">
          <Ticker models={list} />
        </div>
      </Panel>

      <div className="space-y-4">
        {liveGames.length ? (
          <GamesPanel
            title="Live now"
            aside={`${liveGames.length} live`}
            games={liveGames}
            picks={picks}
            empty=""
          />
        ) : null}
        <GamesPanel
          title="Today's games"
          aside={day}
          games={upcoming}
          picks={picks}
          empty={todayQ.isLoading ? "Loading today's games…" : "No games today in any league."}
        />
      </div>
    </>
  );
}

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useQueryPersistence } from "@/lib/shared/query-persist";
import { prefetchForSsr, rememberTimeZone } from "@/lib/shared/ssr-prefetch";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { isModuleLoadError, recoverModuleLoad } from "@/lib/shared/module-recovery";
import { LEAGUES, leagueFromPath, switchLeaguePath, type League } from "../lib/shared/leagues";
import { LEAGUE_LOGOS } from "../lib/shared/league-logos";
import { useLiveLeagues } from "../lib/shared/live-leagues.functions";
import { getLiveRecords } from "@/lib/shared/review.functions";
import { liveDrop, setLiveRecords } from "@/lib/shared/star-tiers";
import { AssistantChat } from "@/components/shared/AssistantChat";

/** The home page (every league): just itself; the league menu and the page's league row go everywhere else. */
const homeNav = [
  { to: "/", label: "Home" },
  { to: "/calendar", label: "Calendar" },
] as const;
/** The pages that belong to every league. */
const isHome = (pathname: string) => pathname === "/" || /^\/(calendar|top|live|stars|review|status)(\/|$)/.test(pathname);

const nflNav = [
  { to: "/nfl", label: "Dashboard" },
  { to: "/teams", label: "Teams" },
  { to: "/players", label: "Players" },
  { to: "/games", label: "Games" },
  { to: "/props", label: "Props" },
  { to: "/futures", label: "Futures" },
  { to: "/model", label: "Model" },
] as const;

const nbaNav = [
  { to: "/nba", label: "Dashboard" },
  { to: "/nba/teams", label: "Teams" },
  { to: "/nba/players", label: "Players" },
  { to: "/nba/games", label: "Games" },
  { to: "/nba/props", label: "Props" },
  { to: "/nba/model", label: "Model" },
] as const;

const nhlNav = [
  { to: "/nhl", label: "Dashboard" },
  { to: "/nhl/teams", label: "Teams" },
  { to: "/nhl/players", label: "Players" },
  { to: "/nhl/games", label: "Games" },
  { to: "/nhl/props", label: "Props" },
  { to: "/nhl/model", label: "Model" },
] as const;

const mlbNav = [
  { to: "/mlb", label: "Dashboard" },
  { to: "/mlb/teams", label: "Teams" },
  { to: "/mlb/players", label: "Players" },
  { to: "/mlb/games", label: "Games" },
  { to: "/mlb/props", label: "Props" },
  { to: "/mlb/model", label: "Model" },
] as const;

const cbbNav = [
  { to: "/cbb", label: "Dashboard" },
  { to: "/cbb/teams", label: "Teams" },
  { to: "/cbb/players", label: "Players" },
  { to: "/cbb/games", label: "Games" },
  { to: "/cbb/futures", label: "Futures" },
  { to: "/cbb/model", label: "Model" },
] as const;

const pllNav = [
  { to: "/pll", label: "Dashboard" },
  { to: "/pll/teams", label: "Teams" },
  { to: "/pll/games", label: "Games" },
  { to: "/pll/players", label: "Players" },
  { to: "/pll/model", label: "Model" },
] as const;

const nllNav = [
  { to: "/nll", label: "Dashboard" },
  { to: "/nll/teams", label: "Teams" },
  { to: "/nll/games", label: "Games" },
  { to: "/nll/players", label: "Players" },
] as const;

const wnbaNav = [
  { to: "/wnba", label: "Dashboard" },
  { to: "/wnba/teams", label: "Teams" },
  { to: "/wnba/games", label: "Games" },
  { to: "/wnba/players", label: "Players" },
  { to: "/wnba/props", label: "Props" },
  { to: "/wnba/model", label: "Model" },
] as const;

const wcbbNav = [
  { to: "/wcbb", label: "Dashboard" },
  { to: "/wcbb/teams", label: "Teams" },
  { to: "/wcbb/players", label: "Players" },
  { to: "/wcbb/games", label: "Games" },
  { to: "/wcbb/futures", label: "Futures" },
  { to: "/wcbb/model", label: "Model" },
] as const;

const cbaseNav = [
  { to: "/cbase", label: "Dashboard" },
  { to: "/cbase/teams", label: "Teams" },
  { to: "/cbase/games", label: "Games" },
  { to: "/cbase/model", label: "Model" },
] as const;

const claxNav = [
  { to: "/clax", label: "Dashboard" },
  { to: "/clax/teams", label: "Teams" },
  { to: "/clax/players", label: "Players" },
  { to: "/clax/games", label: "Games" },
  { to: "/clax/model", label: "Model" },
] as const;

const cfbNav = [
  { to: "/cfb", label: "Dashboard" },
  { to: "/cfb/teams", label: "Teams" },
  { to: "/cfb/players", label: "Players" },
  { to: "/cfb/games", label: "Games" },
  { to: "/cfb/props", label: "Props" },
  { to: "/cfb/model", label: "Model" },
] as const;

/** League accent colors for the menu (each league's own token). */
const LEAGUE_DOT: Record<string, string> = {
  nfl: "var(--acc-nfl)",
  cfb: "var(--acc-cfb)",
  nba: "var(--acc-nba)",
  nhl: "var(--acc-nhl)",
  mlb: "var(--acc-mlb)",
  cbb: "var(--acc-cbb)",
  wnba: "var(--acc-wnba)",
  wcbb: "var(--acc-wcbb)",
  cbase: "var(--acc-cbase)",
  clax: "var(--acc-clax)",
  pll: "var(--acc-pll)",
  nll: "var(--acc-nll)",
};

/** A league's square; it pulses while one of the league's games is in progress. */
function LeagueSquare({ live, color, className }: { live: boolean; color?: string; className: string }) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`} title={live ? "Live games now" : undefined}>
      {live ? (
        <span
          className="absolute inset-0 animate-ping rounded-[3px] opacity-75 motion-reduce:hidden"
          style={{ background: color ?? "var(--acc)" }}
        />
      ) : null}
      <span
        className={`relative size-full rounded-[3px] ${color ? "" : "bg-acc"} ${live ? "motion-safe:animate-pulse" : ""}`}
        style={color ? { background: color } : undefined}
      />
      {live ? <span className="sr-only">live games now</span> : null}
    </span>
  );
}


function Logo({ league }: { league: League }) {
  const src = LEAGUE_LOGOS[league.id];
  if (src)
    return (
      <span className="flex items-center gap-1.5">
        <img
          src={src}
          alt={`Gambling${league.short}`}
          className="h-8 w-auto max-w-[72px] object-contain sm:h-9"
        />
        {/* the NCAA's basketball badge is the same for men and women: say which */}
        {league.id === "wcbb" ? (
          <span className="rounded-md bg-acc/15 px-1.5 py-0.5 font-disp text-xs font-bold uppercase tracking-wide text-acc ring-1 ring-acc/40">
            Women&apos;s
          </span>
        ) : null}
      </span>
    );
  return (
    <span className="font-disp text-xl font-bold uppercase tracking-tight sm:text-2xl">
      Gambling<span className="text-acc">{league.short}</span>
    </span>
  );
}

/** The logo opens a menu of leagues; picking one opens the matching page in that league. */
function LeagueMenu({ league, pathname }: { league: League; pathname: string }) {
  // the home page belongs to every league
  const home = isHome(pathname);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const live = useLiveLeagues();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Switch league"
        className="flex items-center gap-2 rounded-lg outline-none ring-acc/40 focus-visible:ring-2"
      >
        <LeagueSquare live={home ? live.size > 0 : live.has(league.id)} className="size-3" />
        {home ? (
          <span className="font-disp text-xl font-bold uppercase tracking-tight sm:text-2xl">
            Gambling<span className="text-acc">Murph</span>
          </span>
        ) : (
          <Logo league={league} />
        )}
        <span className="hidden items-center gap-1 rounded-full px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mute ring-1 ring-line/15 sm:inline-flex">
          ▾ Leagues
        </span>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 mt-2 w-56 rounded-xl border border-line/15 bg-panel p-1.5 shadow-xl"
        >
          <Link
            role="menuitem"
            to="/"
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-line/5 ${home ? "bg-line/5" : ""}`}
          >
            <LeagueSquare live={live.size > 0} className="size-2.5" />
            <span className="grid h-7 w-9 shrink-0 place-items-center font-mono text-[10px] text-mute">
              ALL
            </span>
            <span className="text-sm font-semibold text-ink">Home</span>
          </Link>
          {LEAGUES.map((l) =>
            l.live ? (
              <Link
                key={l.id}
                role="menuitem"
                // Paths are built from the league list, so they aren't typed route literals.
                to={switchLeaguePath(pathname, l) as "/"}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-line/5 ${
                  !home && l.id === league.id ? "bg-line/5" : ""
                }`}
              >
                <LeagueSquare live={live.has(l.id)} color={LEAGUE_DOT[l.id]} className="size-2.5" />
                {/* the league's logo, then just the league: NFL, NBA… (the site name is in the header) */}
                <span className="grid h-7 w-9 shrink-0 place-items-center">
                  {LEAGUE_LOGOS[l.id] ? (
                    <img
                      src={LEAGUE_LOGOS[l.id]}
                      alt=""
                      className="max-h-7 max-w-9 object-contain"
                      loading="lazy"
                    />
                  ) : null}
                </span>
                <span className="font-disp text-lg font-bold uppercase tracking-tight text-ink">
                  {l.short}
                </span>
                {l.id === league.id ? (
                  <span className="ml-auto font-mono text-[10px] text-faint">current</span>
                ) : null}
              </Link>
            ) : (
              <div
                key={l.id}
                role="menuitem"
                aria-disabled
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 opacity-45"
              >
                <span className="size-2.5 rounded-[3px] bg-faint" />
                <span className="font-disp text-lg font-bold uppercase tracking-tight">
                  {l.short}
                </span>
                <span className="ml-auto whitespace-nowrap font-mono text-[10px] text-faint">
                  coming soon
                </span>
              </div>
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

function SiteHeader() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const league = leagueFromPath(pathname);
  // on a phone the row is wider than the screen: bring the open page's tab into view
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = navRef.current;
    const on = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !on) return;
    const box = el.getBoundingClientRect();
    const tab = on.getBoundingClientRect();
    if (tab.right > box.right || tab.left < box.left)
      el.scrollLeft += tab.left - box.left - (box.width - tab.width) / 2;
  }, [pathname]);
  const nav =
    isHome(pathname)
      ? homeNav
      : league.id === "cfb"
      ? cfbNav
      : league.id === "nba"
        ? nbaNav
        : league.id === "nhl"
          ? nhlNav
          : league.id === "mlb"
            ? mlbNav
            : league.id === "cbb"
              ? cbbNav
              : league.id === "wnba"
                ? wnbaNav
                : league.id === "wcbb"
                  ? wcbbNav
                  : league.id === "cbase"
                    ? cbaseNav
                    : league.id === "clax"
                      ? claxNav
                      : league.id === "pll"
                      ? pllNav
                      : league.id === "nll"
                        ? nllNav
                        : nflNav;
  return (
    <header className="glass sticky top-0 z-40 rounded-none border-x-0 border-t-0 bg-background/90! backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-3 sm:px-5">
        <LeagueMenu league={league} pathname={pathname} />
        <nav ref={navRef} className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{
                exact: [
                  "/",
                  "/nfl",
                  "/cfb",
                  "/nba",
                  "/nhl",
                  "/mlb",
                  "/cbb",
                  "/wnba",
                  "/wcbb",
                  "/cbase",
                  "/clax",
                  "/pll",
                  "/nll",
                ].includes(item.to),
              }}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-mute hover:text-ink"
              activeProps={{ className: "bg-acc/10 text-acc ring-1 ring-acc/25" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const league = leagueFromPath(pathname);
  const home = isHome(pathname);
  return (
    <footer className="mt-10 border-t border-line/10 px-4 py-5 sm:px-5">
      <p className="mx-auto max-w-[1400px] font-mono text-[10px] uppercase leading-relaxed tracking-wider text-faint">
        {home
          ? "GamblingMurph · every league’s models & betting research"
          : `Gambling${league.short} · ${league.name} analytics & betting research`}{" "}
        ·{" "}
        {league.id === "cbase"
          ? "results from the NCAA, lines from ESPN"
          : league.id === "clax"
            ? "results from the NCAA"
            : "live data from ESPN"}
        {league.id === "nba" ||
        league.id === "nhl" ||
        league.id === "mlb" ||
        league.id === "cbb" ||
        league.id === "wnba" ||
        league.id === "wcbb" ||
        league.id === "cbase" ||
        league.id === "clax" ||
        league.id === "pll" ||
        league.id === "nll"
          ? ""
          : " and nflverse"}{" "}
        · for research, not betting advice ·{" "}
        <Link to="/stars" className="text-acc hover:underline">
          How stars work
        </Link>{" "}
        ·{" "}
        <Link to="/live" className="text-acc hover:underline">
          Live record
        </Link>{" "}
        ·{" "}
        <Link to="/review" className="text-acc hover:underline">
          Why picks win and lose
        </Link>{" "}
        ·{" "}
        <Link to="/status" className="text-acc hover:underline">
          Status
        </Link>
      </p>
    </footer>
  );
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-disp text-7xl font-bold text-acc">404</h1>
        <h2 className="mt-2 font-disp text-2xl font-semibold uppercase tracking-tight">
          Page not found
        </h2>
        <p className="mt-2 text-sm text-mute">That page doesn't exist or has been moved.</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-lg bg-acc/10 px-4 py-2 font-mono text-xs uppercase tracking-wider text-acc ring-1 ring-acc/25"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    if (recoverModuleLoad(error)) return;
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-disp text-2xl font-semibold uppercase tracking-tight">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-mute">Try again, or head back to the dashboard.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (recoverModuleLoad(error)) return;
              // Retrying a missing module needs a new document, not a cached import promise.
              if (isModuleLoadError(error)) {
                window.location.reload();
                return;
              }
              router.invalidate();
              reset();
            }}
            className="rounded-lg bg-acc/10 px-4 py-2 font-mono text-xs uppercase tracking-wider text-acc ring-1 ring-acc/25"
          >
            Try again
          </button>
          <a
            href="/"
            className="rounded-lg bg-panel2 px-4 py-2 font-mono text-xs uppercase tracking-wider text-mute ring-1 ring-line/10"
          >
            Dashboard
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // On the server, load the page's games so they arrive inside the page (lib/shared/ssr-prefetch.ts).
  // In the browser this returns at once, so clicking between pages never waits on it.
  loader: ({ context, location }) => prefetchForSsr(context.queryClient, location.pathname),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "GamblingNFL — NFL analytics & betting research" },
      {
        name: "description",
        content:
          "Personal NFL statistics, analytics, and betting research platform: team and player stats, quarter-by-quarter and drive-by-drive game detail, and prop projections.",
      },
      { property: "og:title", content: "GamblingNFL — NFL analytics & betting research" },
      {
        property: "og:description",
        content:
          "Team, player, and game-level NFL analytics with drive charts and player prop projections.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Inter:wght@400;500;600&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** Saved schedules from the last visit show instantly, then refresh (see lib/shared/query-persist.ts). */
function QueryPersistence({ client }: { client: QueryClient }) {
  useQueryPersistence(client);
  useEffect(() => rememberTimeZone(), []);
  return null;
}

/** Takes stars off rules losing live (star-tiers.ts). Pages redraw once, only if some rule has lost one. */
function LiveStars({ children }: { children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ["live-records"],
    queryFn: () => getLiveRecords(),
    staleTime: 60 * 60_000,
    retry: 1,
  });
  setLiveRecords(data);
  const lost = Object.keys(data ?? {}).filter((id) => liveDrop(id));
  return <Fragment key={lost.join()}>{children}</Fragment>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    const onPreloadError = (event: Event) => {
      const payload = (event as Event & { payload?: unknown }).payload;
      if (recoverModuleLoad(payload)) event.preventDefault();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <QueryPersistence client={queryClient} />
      <div
        data-league={leagueFromPath(pathname).id}
        className="relative z-10 flex min-h-screen flex-col font-body text-ink"
      >
        <SiteHeader />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-5">
          {/* Required: nested routes render here. */}
          <LiveStars>
            <Outlet />
          </LiveStars>
        </main>
        <SiteFooter />
        <AssistantChat />
      </div>
    </QueryClientProvider>
  );
}

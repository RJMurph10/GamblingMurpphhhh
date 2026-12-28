/**
 * The calendar (owner, Dec 27): what the models' ★ best bets made each day, every league together, with the
 * month's and the year's units. Tabs show every bet, or only the bet of the day, the top 3 or the top 10 (the Top
 * Bets page's lists), and a day opens to its lines and props. This season is graded on the page exactly as the
 * home page grades it; earlier ones come from a saved backtest (data/shared/calendar-past.json).
 */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/shared/booth";
import { Switch } from "@/components/ui/switch";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { BetOfTheDay, TopBetList } from "@/components/shared/TopBets";
import { useAllModels } from "@/components/home/use-all-models";
import { usePreseasonBets, useYearBets } from "@/components/home/use-year-bets";
import {
  addDays,
  calendarLeague,
  daysOfBets,
  leaguesOn,
  mergeDays,
  monthWeeks,
  PRE,
  PRE_NAMES,
  shiftMonth,
  totalFor,
  type DayRec,
  type LeagueDays,
} from "@/lib/shared/calendar";
import { easternDayOf } from "@/lib/shared/home-dates";
import { LEAGUE_LOGOS } from "@/lib/shared/league-logos";
import { LEAGUES } from "@/lib/shared/leagues";
import { PODIUM, TOP, type TopBet } from "@/lib/shared/top-bets";

export const Route = createFileRoute("/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — units by day" },
      {
        name: "description",
        content: "What every league's ★ best bets won or lost each day, month and year.",
      },
    ],
  }),
  component: CalendarPage,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});
const atNoon = (day: string) => new Date(`${day}T12:00:00Z`);
const num = (u: number) => {
  const v = Math.abs(u) < 0.05 ? 0 : u;
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;
};
const units = (u: number) => `${num(u)}u`;
const tone = (u: number) => (u >= 0.05 ? "text-win" : u <= -0.05 ? "text-loss" : "text-mute");
const record = ([w, l, p]: DayRec) => `${w}-${l}${p ? `-${p}` : ""}`;
const played = (r: DayRec) => r[0] + r[1] + r[2] > 0;

/** A day's tint: the bigger the day, the stronger the color. */
function fill(u: number) {
  const a = Math.abs(u);
  if (a < 0.05) return "bg-line/5";
  if (u > 0) return a >= 10 ? "bg-win/40" : a >= 4 ? "bg-win/25" : "bg-win/10";
  return a >= 10 ? "bg-loss/40" : a >= 4 ? "bg-loss/25" : "bg-loss/10";
}

const leagueName = (id: string) =>
  id.endsWith(PRE)
    ? PRE_NAMES[id.slice(0, -PRE.length)]
    : (LEAGUES.find((l) => l.id === id)?.short ?? id);

function LeagueLogo({ id: row }: { id: string }) {
  const id = row.endsWith(PRE) ? row.slice(0, -PRE.length) : row;
  const name = LEAGUES.find((l) => l.id === id)?.short ?? id;
  const src = LEAGUE_LOGOS[id];
  return src ? (
    <img src={src} alt="" className="h-6 w-8 shrink-0 object-contain" />
  ) : (
    <span className="w-8 text-center font-mono text-[9px] text-mute">{name}</span>
  );
}

function Total({
  label,
  rec,
  tag,
  loading,
}: {
  label: string;
  rec: DayRec;
  /** "Backtest" on seasons from before the site was picking. */
  tag: string;
  loading: boolean;
}) {
  return (
    <Panel>
      <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</div>
      {loading ? (
        <span className="mt-2 block h-8 w-24 animate-pulse rounded-lg bg-line/10" />
      ) : (
        <>
          <div
            className={`mt-1 font-disp text-3xl font-bold tabular-nums sm:text-4xl ${tone(rec[3])}`}
          >
            {units(rec[3])}
          </div>
          <div className="font-mono text-[11px] text-mute">{record(rec)}</div>
          <div className="mt-1 font-mono text-[9px] uppercase tracking-wider text-faint">{tag}</div>
        </>
      )}
    </Panel>
  );
}

function Leagues({ list }: { list: [string, DayRec][] }) {
  return (
    <ul className="divide-y divide-line/5">
      {list.map(([id, rec]) => (
        <li key={id} className="flex items-center gap-3 py-2">
          <LeagueLogo id={id} />
          <span className="flex-1 text-sm font-semibold">{leagueName(id)}</span>
          <span className="font-mono text-xs tabular-nums text-mute">{record(rec)}</span>
          <span className={`w-16 text-right font-mono text-sm tabular-nums ${tone(rec[3])}`}>
            {units(rec[3])}
          </span>
        </li>
      ))}
    </ul>
  );
}

const YEAR_LIST = (first: string, last: string) =>
  Array.from({ length: Number(last) - Number(first) + 1 }, (_, i) => String(Number(last) - i));

/** Preseason isn't on in every month or year, so each kind lists its years; a year opens its busiest month. */
function PreseasonYears({ all, onOpen }: { all: LeagueDays; onOpen: (month: string) => void }) {
  return (
    <Panel className="mb-4">
      <h2 className="font-disp text-lg font-bold uppercase tracking-tight">Preseason by year</h2>
      <p className="text-xs text-mute">Tap a year to open its month.</p>
      <ul className="mt-2 divide-y divide-line/5">
        {Object.entries(all).map(([id, days]) => {
          const total = totalFor(days, "");
          const dates = Object.keys(days).sort();
          const list = YEAR_LIST(dates[0].slice(0, 4), dates[dates.length - 1].slice(0, 4));
          return (
            <li key={id} className="py-3">
              <div className="flex items-center gap-3">
                <LeagueLogo id={id} />
                <span className="flex-1 text-sm font-semibold">{leagueName(id)}</span>
                <span className="font-mono text-xs tabular-nums text-mute">{record(total)}</span>
                <span className={`w-16 text-right font-mono text-sm ${tone(total[3])}`}>
                  {units(total[3])}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {list.map((y) => {
                  const rec = totalFor(days, y);
                  if (!played(rec)) return null;
                  const months = new Map<string, number>();
                  for (const d of dates)
                    if (d.startsWith(y))
                      months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
                  const best = [...months].sort((a, b) => b[1] - a[1])[0][0];
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => onOpen(best)}
                      className="rounded-lg bg-line/5 px-2.5 py-1.5 font-mono text-[11px] tabular-nums ring-1 ring-line/10 hover:bg-line/10"
                    >
                      <span className="text-mute">{y}</span>{" "}
                      <span className={tone(rec[3])}>{num(rec[3])}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-[11px] text-faint">
        No lines were saved for spring training 2026 or NHL preseason 2026.
      </p>
    </Panel>
  );
}

const arrow =
  "grid size-9 place-items-center rounded-lg text-lg text-mute ring-1 ring-line/10 hover:text-foreground disabled:opacity-25";

/** What the calendar adds up: every ★ bet, or the first `n` of each day's ranking. */
const VIEWS = [
  { id: "all", label: "All bets", n: 0 },
  { id: "one", label: "Bet of the day", n: 1 },
  { id: "three", label: "Top 3", n: PODIUM },
  { id: "ten", label: "Top 10", n: TOP },
] as const;
type View = (typeof VIEWS)[number]["id"];

function ViewTabs({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Which bets"
      className="mb-4 flex gap-1 rounded-xl bg-line/5 p-1 ring-1 ring-line/10"
    >
      {VIEWS.map((v) => (
        <button
          key={v.id}
          type="button"
          role="tab"
          aria-selected={value === v.id}
          onClick={() => onChange(v.id)}
          className={`min-w-0 flex-auto whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm ${
            value === v.id ? "bg-acc text-black" : "text-mute hover:text-foreground"
          }`}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}

/** A day's bets in the calendar's All tab: closed until asked for, some days have over a hundred. */
function DayBets({ bets }: { bets: TopBet[] }) {
  const [open, setOpen] = useState(false);
  if (!bets.length) return null;
  return (
    <div className="-mx-4 -mb-4 mt-2">
      {open ? <TopBetList bets={bets} ranked={false} /> : null}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="w-full border-t border-line/10 px-4 py-3 text-sm text-mute hover:text-foreground"
      >
        {open ? "Hide the bets" : `Show the ${bets.length === 1 ? "bet" : `${bets.length} bets`}`}
      </button>
    </div>
  );
}

function CalendarPage() {
  const { probes, shown, complete, bets: liveBets, betsReady } = useAllModels();
  const [view, setView] = useState<View>("all");
  const [preseason, setPreseason] = useState(true);
  const [now, setNow] = useState<number | null>(null);
  const past = useQuery({
    queryKey: ["calendar-past"],
    queryFn: async () =>
      (await import("@/data/shared/calendar-past.json")).default.leagues as unknown as LeagueDays,
    staleTime: Infinity,
  });
  // the date is read after the first render (the server's clock may be on another day)
  const [today, setToday] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    const d = easternDayOf(new Date());
    setNow(Date.now());
    setToday(d);
    setMonth(d.slice(0, 7));
    setPicked(d);
  }, []);

  const n = VIEWS.find((v) => v.id === view)!.n;
  const yearShown = month?.slice(0, 4) ?? "";
  const yearBets = useYearBets(yearShown, liveBets, now, preseason);
  const pre = usePreseasonBets();
  const preDays = useMemo(() => {
    const by: Record<string, TopBet[]> = {};
    for (const b of pre.data ?? []) (by[calendarLeague(b)] ??= []).push(b);
    return Object.fromEntries(
      Object.entries(by).map(([id, list]) => [id, daysOfBets(list)]),
    ) as LeagueDays;
  }, [pre.data]);
  const every = useMemo(() => {
    const live: LeagueDays = {};
    for (const m of shown ?? []) if (m.days) live[m.league] = m.days;
    return { ...mergeDays(past.data ?? {}, live), ...(preseason ? preDays : {}) };
  }, [past.data, shown, preseason, preDays]);
  // the same day-by-league records, from the ranked bets alone
  const ranked = useMemo(() => {
    const by: Record<string, TopBet[]> = {};
    if (n)
      for (const d of yearBets.days.values())
        for (const b of d.bets.slice(0, n)) (by[calendarLeague(b)] ??= []).push(b);
    return Object.fromEntries(
      Object.entries(by).map(([league, list]) => [league, daysOfBets(list)]),
    ) as LeagueDays;
  }, [yearBets.days, n]);
  const all = n ? ranked : every;
  const allDays = useMemo(() => addDays(...Object.values(every)), [every]);
  const days = useMemo(() => addDays(...Object.values(all)), [all]);

  if (!today || !month)
    return (
      <>
        {probes}
        <Panel>
          <div className="h-96 animate-pulse rounded-lg bg-line/5" />
        </Panel>
      </>
    );

  const year = month.slice(0, 4);
  const thisYear = today.slice(0, 4);
  const first = Object.keys(allDays).sort()[0]?.slice(0, 7) ?? month;
  const last = today.slice(0, 7);
  const years = Array.from({ length: Number(thisYear) - Number(first.slice(0, 4)) + 1 }, (_, i) =>
    String(Number(thisYear) - i),
  );
  // last year too: its winter seasons can still be this page's to grade
  const recent = Number(year) >= Number(thisYear) - 1;
  const loading =
    past.isLoading ||
    pre.isLoading ||
    (n ? yearBets.loading || (recent && !betsReady) : recent && !shown);
  const go = (to: string) => {
    const m = to < first ? first : to > last ? last : to;
    setMonth(m);
    setPicked(m === last ? today : null);
  };
  // the site started posting picks in the fall of 2026
  // the ranking itself was set on December 26, 2026, so its whole year is a backtest
  const tag =
    year < "2026" || (n && year === "2026") ? "Backtest" : year === "2026" ? "Part backtest" : "";
  const monthName = LONG.format(atNoon(`${month}-01`));
  const pickedRec = picked ? totalFor(days, picked) : null;
  const monthLeagues = leaguesOn(all, month);
  const top = (picked && n ? yearBets.days.get(picked)?.bets.slice(0, n) : null) ?? [];
  const seen = new Set<string>();
  const dayBets =
    picked && !n
      ? yearBets.bets
          .filter((b) => easternDayOf(b.when) === picked && !seen.has(b.key) && seen.add(b.key))
          .sort((a, b) => b.stars - a.stars || a.league.localeCompare(b.league))
      : [];

  return (
    <>
      {probes}
      {years.length > 1 ? (
        <SeasonSelect
          label="Year"
          value={year}
          onChange={(y) => go(y === thisYear ? last : `${y}-${month.slice(5)}`)}
          options={years.map((y) => ({ value: y, label: y }))}
        />
      ) : null}
      <ViewTabs value={view} onChange={setView} />
      <label className="mb-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-line/5 px-3 py-2.5 ring-1 ring-line/10">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Include preseason</span>
          <span className="block text-xs text-mute">
            NFL and NHL preseason, MLB spring training, NBA Summer League
          </span>
        </span>
        <Switch checked={preseason} onCheckedChange={setPreseason} />
      </label>
      <div className="mb-4 grid grid-cols-2 gap-3">
        <Total
          label={`${monthName} ${year}`}
          rec={totalFor(days, month)}
          tag={tag}
          loading={loading}
        />
        <Total
          label={year === thisYear ? `${year} so far` : year}
          rec={totalFor(days, year)}
          tag={tag}
          loading={loading}
        />
      </div>

      <Panel className="mb-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            aria-label="Previous month"
            disabled={month <= first}
            onClick={() => go(shiftMonth(month, -1))}
            className={arrow}
          >
            ‹
          </button>
          <h1 className="font-disp text-2xl font-bold uppercase tracking-tight">
            {monthName} {year}
          </h1>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= last}
            onClick={() => go(shiftMonth(month, 1))}
            className={arrow}
          >
            ›
          </button>
        </div>
        <div className="-mx-2 grid grid-cols-7 gap-1 sm:mx-0 sm:gap-1.5">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <div key={i} className="pb-1 text-center font-mono text-[10px] text-faint">
              {d}
            </div>
          ))}
          {monthWeeks(month)
            .flat()
            .map((day, i) => {
              if (!day) return <div key={i} />;
              const rec = days[day];
              const show = rec && !loading;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={day > today}
                  aria-pressed={picked === day}
                  aria-label={`${DAY.format(atNoon(day))}${show ? `, ${units(rec[3])}` : day > today ? "" : ", no bets"}`}
                  onClick={() => setPicked(day)}
                  className={`flex h-16 min-w-0 flex-col items-center justify-between rounded-lg px-0.5 py-1.5 sm:h-24 ${
                    show ? fill(rec[3]) : "bg-line/[0.03]"
                  } ${
                    picked === day
                      ? "ring-2 ring-acc"
                      : day === today
                        ? "ring-1 ring-acc/50"
                        : "ring-1 ring-line/5"
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] sm:text-xs ${day === today ? "text-acc" : day > today ? "text-faint/50" : "text-mute"}`}
                  >
                    {Number(day.slice(8))}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums tracking-tight sm:text-base ${show ? tone(rec[3]) : "text-faint"}`}
                  >
                    {show ? num(rec[3]) : day > today ? "" : "–"}
                  </span>
                  <span className="font-mono text-[8px] tabular-nums text-mute sm:text-[10px]">
                    {show ? record(rec) : ""}
                  </span>
                </button>
              );
            })}
        </div>
        {!complete && Number(year) >= Number(thisYear) - 1 ? (
          <p className="mt-3 text-center font-mono text-[10px] uppercase tracking-wider text-faint">
            {shown ? "Updating with the latest results…" : "Grading every league's season…"}
          </p>
        ) : null}
      </Panel>

      {picked && !loading ? (
        <Panel className="mb-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-disp text-lg font-bold uppercase tracking-tight">
              {DAY.format(atNoon(picked))}
            </h2>
            {pickedRec && played(pickedRec) ? (
              <span className={`font-mono text-sm tabular-nums ${tone(pickedRec[3])}`}>
                {units(pickedRec[3])}
              </span>
            ) : null}
          </div>
          {n && top.length ? (
            <div className="-mx-4 -mb-4 mt-3">
              {n === 1 ? (
                <div className="px-4">
                  <BetOfTheDay b={top[0]} />
                </div>
              ) : (
                <TopBetList bets={top} />
              )}
            </div>
          ) : pickedRec && played(pickedRec) ? (
            <>
              <Leagues list={leaguesOn(all, picked)} />
              <DayBets key={picked} bets={dayBets} />
            </>
          ) : (
            <p className="mt-1 text-sm text-mute">
              {picked === today ? "No ★ bets finished yet today." : "No ★ bets this day."}
            </p>
          )}
        </Panel>
      ) : null}

      <Panel className="mb-4">
        <h2 className="mb-2 font-disp text-lg font-bold uppercase tracking-tight">
          {year} by month
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MONTHS.map((name, i) => {
            const m = `${year}-${String(i + 1).padStart(2, "0")}`;
            const rec = totalFor(days, m);
            const has = played(rec) && !loading;
            return (
              <button
                key={m}
                type="button"
                disabled={m < first || m > last}
                aria-pressed={m === month}
                onClick={() => go(m)}
                className={`rounded-lg px-2 py-2 text-center disabled:opacity-40 ${has ? fill(rec[3] / 4) : "bg-line/[0.03]"} ${m === month ? "ring-2 ring-acc" : "ring-1 ring-line/5"}`}
              >
                <span className="block font-mono text-[10px] uppercase text-mute">{name}</span>
                <span
                  className={`block font-mono text-sm font-semibold tabular-nums ${has ? tone(rec[3]) : "text-faint"}`}
                >
                  {has ? num(rec[3]) : "–"}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>

      {monthLeagues.length && !loading ? (
        <Panel className="mb-4">
          <h2 className="font-disp text-lg font-bold uppercase tracking-tight">
            {monthName} by league
          </h2>
          <Leagues list={monthLeagues} />
        </Panel>
      ) : null}

      {preseason && Object.keys(preDays).length ? (
        <PreseasonYears
          all={preDays}
          onOpen={(m) => {
            setView("all");
            go(m);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ) : null}

      {yearBets.failed ? (
        <p className="mb-4 text-center text-sm text-loss">
          Past bets didn&apos;t load, so some days are missing. Reload the page to try again.
        </p>
      ) : null}

      <p className="font-mono text-[10px] leading-relaxed text-faint">
        {n
          ? "The bet of the day, top 3 and top 10 are each day's highest graded ★ bets, in the Top 10 page's order. That order was set on December 26, 2026, knowing how these days turned out, so expect less from here on. "
          : ""}
        ★ best bets on games and player props, 1 unit each, on the day the game was played
        (Eastern). <b>Not all of these were posted before the games.</b> Past seasons are a
        backtest: today&apos;s rules at the lines saved back then. Many of those rules were built
        from the same seasons, so past years look better than betting them live would have. The
        current seasons also have early games filled in this way. Before August 2022 only some rules
        have saved lines: football, NBA totals, MLB unders (2021 on), WNBA losing streaks and
        preseason. College football player props in 2024 and 2025 had no saved prices, so they count
        at a harsh −150. Still missing: NHL 2024-25, and NBA and NHL props after early December 2025
        (no good lines saved). <b>Preseason</b> is NFL and NHL preseason, MLB spring training and
        NBA Summer League: all backtest, from rules found on December 28, 2026 in these same games,
        and none of it was bet live. No lines were saved for spring 2026 or the 2026 NHL preseason.
      </p>
    </>
  );
}

/**
 * The calendar (owner, Dec 27): what the models' ★ best bets made each day, every league together, with the
 * month's and the year's units. Tap a day for its leagues. This season is graded on the page exactly as the
 * home page grades it; earlier ones come from a saved backtest (data/shared/calendar-past.json).
 */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { useAllModels } from "@/components/home/use-all-models";
import {
  addDays,
  leaguesOn,
  mergeDays,
  monthWeeks,
  shiftMonth,
  totalFor,
  type DayRec,
  type LeagueDays,
} from "@/lib/shared/calendar";
import { easternDayOf } from "@/lib/shared/home-dates";
import { LEAGUE_LOGOS } from "@/lib/shared/league-logos";
import { LEAGUES } from "@/lib/shared/leagues";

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

function LeagueLogo({ id }: { id: string }) {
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
          <span className="flex-1 text-sm font-semibold">
            {LEAGUES.find((l) => l.id === id)?.short ?? id}
          </span>
          <span className="font-mono text-xs tabular-nums text-mute">{record(rec)}</span>
          <span className={`w-16 text-right font-mono text-sm tabular-nums ${tone(rec[3])}`}>
            {units(rec[3])}
          </span>
        </li>
      ))}
    </ul>
  );
}

const arrow =
  "grid size-9 place-items-center rounded-lg text-lg text-mute ring-1 ring-line/10 hover:text-foreground disabled:opacity-25";

function CalendarPage() {
  const { probes, shown, complete } = useAllModels();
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
    setToday(d);
    setMonth(d.slice(0, 7));
    setPicked(d);
  }, []);

  const all = useMemo(() => {
    const live: LeagueDays = {};
    for (const m of shown ?? []) if (m.days) live[m.league] = m.days;
    return mergeDays(past.data ?? {}, live);
  }, [past.data, shown]);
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
  const first = Object.keys(days).sort()[0]?.slice(0, 7) ?? month;
  const last = today.slice(0, 7);
  const years = Array.from({ length: Number(thisYear) - Number(first.slice(0, 4)) + 1 }, (_, i) =>
    String(Number(thisYear) - i),
  );
  // last year too: its winter seasons can still be this page's to grade
  const loading = past.isLoading || (!shown && Number(year) >= Number(thisYear) - 1);
  const go = (to: string) => {
    const m = to < first ? first : to > last ? last : to;
    setMonth(m);
    setPicked(m === last ? today : null);
  };
  // the site started posting picks in the fall of 2026
  const tag = year < "2026" ? "Backtest" : year === "2026" ? "Part backtest" : "";
  const monthName = LONG.format(atNoon(`${month}-01`));
  const pickedRec = picked ? totalFor(days, picked) : null;
  const monthLeagues = leaguesOn(all, month);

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
          {pickedRec && played(pickedRec) ? (
            <Leagues list={leaguesOn(all, picked)} />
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

      <p className="font-mono text-[10px] leading-relaxed text-faint">
        ★ best bets on games and player props, 1 unit each, on the day the game was played
        (Eastern). <b>Not all of these were posted before the games.</b> Past seasons are a
        backtest: today&apos;s rules at the lines saved back then. Many of those rules were built
        from the same seasons, so past years look better than betting them live would have. The
        current seasons also have early games filled in this way. Missing from past seasons: MLB
        before 2026, NBA totals, NFL weather and college football player props, the NHL in 2024-25,
        and NBA and NHL props after early December 2025 (no lines saved).
      </p>
    </>
  );
}

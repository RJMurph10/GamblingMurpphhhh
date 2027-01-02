/**
 * The calendar (owner, Dec 27): what the models' ★ best bets made each day, every league together, with the
 * month's and the year's units. Tabs show every bet, or only the bet of the day, the top 3 or the top 10, and a day
 * opens to its lines and props, live while its games are on. Coming days open once they have bets. This season is graded on the page exactly as the
 * home page grades it; earlier ones come from a saved backtest (data/shared/calendar-past.json).
 */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Panel } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { BetOfTheDay, TopBetList, type StatusMap } from "@/components/shared/TopBets";
import { TopScorecard } from "@/components/shared/TopScorecard";
import { useBetStatus } from "@/components/shared/use-bet-status";
import { RecordPanel } from "@/components/home/RecordPanel";
import { useAllModels } from "@/components/home/use-all-models";
import { usePreseasonBets, useYearBets } from "@/components/home/use-year-bets";
import { notLive } from "@/lib/shared/past-bets";
import {
  addDays,
  addToLeagues,
  daysOfBets,
  leaguesOn,
  mergeDays,
  monthWeeks,
  shiftMonth,
  sumRec,
  totalFor,
  voidsOf,
  type DayRec,
  type LeagueDays,
} from "@/lib/shared/calendar";
import { easternDayOf } from "@/lib/shared/home-dates";
import { LEAGUE_LOGOS } from "@/lib/shared/league-logos";
import { LEAGUES } from "@/lib/shared/leagues";
import { bestOf, lockNote, PODIUM, TOP, type TopBet } from "@/lib/shared/top-bets";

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
  validateSearch: (search: Record<string, unknown>): { view?: View } => {
    const v = VIEWS.find((x) => x.id === search.view);
    return v ? { view: v.id } : {};
  },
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

function Leagues({
  list,
  voids = {},
}: {
  list: [string, DayRec][];
  /** League → void bets, for a single day. A league with nothing else still gets its row. */
  voids?: Record<string, number>;
}) {
  const only = Object.keys(voids).filter((id) => !list.some(([l]) => l === id));
  const rows: [string, DayRec | null][] = [
    ...list,
    ...only.map((id): [string, null] => [id, null]),
  ];
  return (
    <ul className="divide-y divide-line/5">
      {rows.map(([id, rec]) => (
        <li key={id} className="flex items-center gap-3 py-2">
          <LeagueLogo id={id} />
          <span className="flex-1 text-sm font-semibold">
            {LEAGUES.find((l) => l.id === id)?.short ?? id}
          </span>
          {voids[id] && rec ? (
            <span className="font-mono text-xs text-void">{voids[id]} void</span>
          ) : null}
          {rec ? (
            <>
              <span className="font-mono text-xs tabular-nums text-mute">{record(rec)}</span>
              <span className={`w-16 text-right font-mono text-sm tabular-nums ${tone(rec[3])}`}>
                {units(rec[3])}
              </span>
            </>
          ) : (
            <span className="font-mono text-sm text-void">{voids[id]} void</span>
          )}
        </li>
      ))}
    </ul>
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
const headOf = (bets: TopBet[], n: number) => (n === 1 ? bestOf(bets) : bets.slice(0, n));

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
function DayBets({
  bets,
  status,
  start,
}: {
  bets: TopBet[];
  status?: StatusMap;
  /** Open from the start: nothing has finished yet, so the bets are all there is to see. */
  start: boolean;
}) {
  const [open, setOpen] = useState(start);
  if (!bets.length) return null;
  return (
    <div className="-mx-4 -mb-4 mt-2">
      {open ? <TopBetList bets={bets} ranked={false} status={status} /> : null}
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
  const [view, setView] = useState<View>(Route.useSearch().view ?? "all");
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
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const n = VIEWS.find((v) => v.id === view)!.n;
  const yearShown = month?.slice(0, 4) ?? "";
  const yearBets = useYearBets(yearShown, liveBets, now);
  const pre = usePreseasonBets();
  const preDays = useMemo(() => {
    const by: Record<string, TopBet[]> = {};
    for (const b of notLive(pre.data ?? [], liveBets ?? [])) (by[b.league] ??= []).push(b);
    return Object.fromEntries(
      Object.entries(by).map(([id, list]) => [id, daysOfBets(list)]),
    ) as LeagueDays;
  }, [pre.data, liveBets]);
  const every = useMemo(() => {
    const live: LeagueDays = {};
    for (const m of shown ?? []) if (m.days) live[m.league] = m.days;
    return addToLeagues(mergeDays(past.data ?? {}, live), preDays);
  }, [past.data, shown, preDays]);
  // the same day-by-league records, from the ranked bets alone
  const ranked = useMemo(() => {
    const by: Record<string, TopBet[]> = {};
    if (n)
      for (const d of yearBets.days.values())
        for (const b of headOf(d.bets, n)) (by[b.league] ??= []).push(b);
    return Object.fromEntries(
      Object.entries(by).map(([league, list]) => [league, daysOfBets(list)]),
    ) as LeagueDays;
  }, [yearBets.days, n]);
  // void bets, in the same view: a day with nothing else says "void" instead of looking empty
  const voids = useMemo(
    () =>
      voidsOf(
        n ? [...yearBets.days.values()].flatMap((d) => headOf(d.bets, n)) : (yearBets.bets ?? []),
      ),
    [yearBets.days, yearBets.bets, n],
  );
  // past seasons on their own: what the record panel calls the backtest
  const backtest = useMemo(
    () =>
      past.data && pre.data
        ? sumRec(Object.values(addToLeagues(past.data, preDays)).flatMap((d) => Object.values(d)))
        : null,
    [past.data, pre.data, preDays],
  );
  const all = n ? ranked : every;
  // the day's bets in this view: its ranking, or every ★ bet
  const picks = useMemo(() => {
    if (!picked) return [];
    if (n) return headOf(yearBets.days.get(picked)?.bets ?? [], n);
    const seen = new Set<string>();
    return yearBets.bets
      .filter((b) => easternDayOf(b.when) === picked && !seen.has(b.key) && seen.add(b.key))
      .sort((a, b) => b.stars - a.stars || a.league.localeCompare(b.league));
  }, [picked, n, yearBets.days, yearBets.bets]);
  const { bets: dayBets, status } = useBetStatus(picks, picked, now);
  // how many bets each coming day has so far
  const coming = useMemo(() => {
    const out: Record<string, number> = {};
    if (!today) return out;
    if (n) {
      for (const [d, x] of yearBets.days) if (d > today) out[d] = headOf(x.bets, n).length;
    } else {
      const keys = new Set<string>();
      for (const b of yearBets.bets) {
        const d = easternDayOf(b.when);
        if (d <= today || keys.has(b.key)) continue;
        keys.add(b.key);
        out[d] = (out[d] ?? 0) + 1;
      }
    }
    return out;
  }, [today, n, yearBets.days, yearBets.bets]);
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
  const current = today.slice(0, 7);
  // a day or two into next month when it already has bets
  const last = Object.keys(coming).reduce(
    (a, d) => (d.slice(0, 7) > a ? d.slice(0, 7) : a),
    current,
  );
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
    setPicked(m === current ? today : null);
  };
  // the site started posting picks in the fall of 2026
  // the ranking itself was set on December 26, 2026, so its whole year is a backtest
  const tag =
    year < "2026" || (n && year === "2026") ? "Backtest" : year === "2026" ? "Part backtest" : "";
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
          onChange={(y) => go(y === thisYear ? current : `${y}-${month.slice(5)}`)}
          options={years.map((y) => ({ value: y, label: y }))}
        />
      ) : null}
      <ViewTabs value={view} onChange={setView} />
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
              const off = !show && !loading && Boolean(voids[day]);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={day > today && !coming[day]}
                  aria-pressed={picked === day}
                  aria-label={`${DAY.format(atNoon(day))}${show ? `, ${units(rec[3])}` : off ? ", void" : coming[day] ? `, ${coming[day]} bets so far` : day > today ? "" : ", no bets"}`}
                  onClick={() => setPicked(day)}
                  className={`flex h-16 min-w-0 flex-col items-center justify-between rounded-lg px-0.5 py-1.5 sm:h-24 ${
                    show ? fill(rec[3]) : off ? "bg-void/10" : "bg-line/[0.03]"
                  } ${
                    picked === day
                      ? "ring-2 ring-acc"
                      : day === today
                        ? "ring-1 ring-acc/50"
                        : "ring-1 ring-line/5"
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] sm:text-xs ${day === today ? "text-acc" : day > today && !coming[day] ? "text-faint/50" : "text-mute"}`}
                  >
                    {Number(day.slice(8))}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums tracking-tight sm:text-base ${show ? tone(rec[3]) : off ? "text-void" : "text-faint"}`}
                  >
                    {show ? num(rec[3]) : off ? "Void" : day > today ? "" : "–"}
                  </span>
                  <span className="font-mono text-[8px] tabular-nums text-mute sm:text-[10px]">
                    {show
                      ? record(rec)
                      : coming[day] && !loading
                        ? `${coming[day]} ${coming[day] === 1 ? "bet" : "bets"}`
                        : ""}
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
          {n && dayBets.length ? (
            <div className="-mx-4 -mb-4 mt-3">
              {n === 1 ? (
                <div className="px-4">
                  <BetOfTheDay
                    b={dayBets[0]}
                    s={status.get(dayBets[0].key)}
                    lockedAt={
                      picked === today ? lockNote(yearBets.days.get(picked), now) : undefined
                    }
                  />
                </div>
              ) : (
                <TopBetList bets={dayBets} status={status} />
              )}
            </div>
          ) : !n && ((pickedRec && played(pickedRec)) || voids[picked] || dayBets.length) ? (
            <>
              <Leagues list={leaguesOn(all, picked)} voids={voids[picked]} />
              <DayBets
                key={picked}
                bets={dayBets}
                status={status}
                start={!pickedRec || !played(pickedRec)}
              />
            </>
          ) : (
            <p className="mt-1 text-sm text-mute">
              {n === 1 && yearBets.days.get(picked)?.bets.length
                ? "No Bet of the day: nothing was ★★ or better."
                : picked === today
                  ? "No ★ bets yet today."
                  : "No ★ bets this day."}
            </p>
          )}
        </Panel>
      ) : null}

      {view === "three" ? <TopScorecard now={now} /> : null}

      <RecordPanel
        backtest={backtest}
        years={years.map((y) => [y, totalFor(allDays, y)])}
        year={year}
        waiting={(y) => past.isLoading || (Number(y) >= Number(thisYear) - 1 && !shown)}
        onYear={(y) => go(y === thisYear ? current : `${y}-${month.slice(5)}`)}
      />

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

      {yearBets.failed ? (
        <p className="mb-4 text-center text-sm text-loss">
          Past bets didn&apos;t load, so some days are missing. Reload the page to try again.
        </p>
      ) : null}

      <p className="font-mono text-[10px] leading-relaxed text-faint">
        {n
          ? "The bet of the day, top 3 and top 10 are each day's highest graded ★ bets: more stars first, then the rule's return per bet with a margin taken off for luck. That order was set on December 26, 2026, knowing how these days turned out, so expect less from here on. "
          : ""}
        ★ best bets on games and player props, 1 unit each, on the day the game was played
        (Eastern). <b>Not all of these were posted before the games.</b> Past seasons are a
        backtest: today&apos;s rules at the lines saved back then. Many of those rules were built
        from the same seasons, so past years look better than betting them live would have. The
        current seasons also have early games filled in this way. Before August 2022 only some rules
        have saved lines: football, NBA totals, MLB unders (2021 on), WNBA losing streaks and
        preseason. College football player props in 2024 and 2025 had no saved prices, so they count
        at a harsh −150. NBA and men&apos;s college totals count at a number a little worse than the
        opener (3 points and half a point), about what could be bet when picks went out. Past
        seasons&apos; NBA, NHL and WNBA props count at the last line before the game, from
        sportsbooks whose saved lines check out. This season&apos;s NBA props from before a rule
        went live still count at the opening line. NHL moneylines, totals and saves unders come from
        a model built on December 28, 2026, and count at the opening or first saved line, so all of
        those before that day are a backtest; moneylines and saves are still being tracked. Still
        missing: NHL blocked shots in 2024-25, and NBA and NHL props from early December 2025 to
        mid-April 2026, apart from a few January games (no good lines saved). MLB unders from August
        17, 2025 to the end of that season use opening lines from the Action Network. NFL and NHL
        preseason, MLB spring training and NBA Summer League count under their leagues: all
        backtest, from rules found on December 28, 2026 in these same games. Spring training, NHL
        preseason and most Summer League lines for 2026 were filled in later from the Action
        Network.
      </p>
    </>
  );
}

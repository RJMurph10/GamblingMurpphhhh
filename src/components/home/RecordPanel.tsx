/**
 * The calendar's proof (owner, December 28, 2026): the picks posted before their games and the backtest, side by
 * side and never added together, with every year's units under them.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Panel } from "@/components/shared/booth";
import type { DayRec } from "@/lib/shared/calendar";
import { liveRows, liveTotal } from "@/lib/shared/live-check";
import { getLiveFile } from "@/lib/shared/review.functions";

const units = (u: number, digits = 1) => {
  const v = Math.abs(u).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${u >= 0.05 ? "+" : u <= -0.05 ? "−" : ""}${v}u`;
};
const tone = (u: number) => (u >= 0.05 ? "text-win" : u <= -0.05 ? "text-loss" : "text-mute");
const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Side({
  label,
  rec,
  note,
}: {
  label: string;
  rec: Pick<Record<number, number>, 0 | 1 | 3> | null;
  note: string;
}) {
  const n = rec ? rec[0] + rec[1] : 0;
  return (
    <div className="min-w-0">
      <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</div>
      {rec && n ? (
        <>
          <div className={`mt-1 font-disp text-3xl font-bold tabular-nums ${tone(rec[3])}`}>
            {units(rec[3], rec[3] >= 1000 ? 0 : 1)}
          </div>
          <div className="font-mono text-[11px] text-mute">
            {rec[0].toLocaleString("en-US")}-{rec[1].toLocaleString("en-US")} ·{" "}
            {((100 * rec[3]) / n).toFixed(1).replace("-", "−")}% a bet
          </div>
          <div className="mt-1 text-[11px] text-faint">{note}</div>
        </>
      ) : (
        <span className="mt-2 block h-8 w-24 animate-pulse rounded-lg bg-line/10" />
      )}
    </div>
  );
}

export function RecordPanel({
  backtest,
  years,
  year,
  waiting,
  onYear,
}: {
  /** Past seasons only. */
  backtest: DayRec | null;
  /** Newest first, as the calendar counts them. */
  years: [year: string, rec: DayRec][];
  year: string;
  /** Years still being graded on the page. */
  waiting: (year: string) => boolean;
  onYear: (year: string) => void;
}) {
  const q = useQuery({
    queryKey: ["live-file"],
    queryFn: () => getLiveFile(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const stars = liveRows(q.data).filter((r) => r.stars && r.status !== "none");
  const t = liveTotal(stars);
  const since = stars
    .map((r) => q.data?.since?.[r.id])
    .filter((d): d is string => !!d)
    .sort()[0];
  const big = Math.max(1, ...years.map(([, r]) => Math.abs(r[3])));
  const done = years.filter(([y]) => !waiting(y));
  const up = done.filter(([, r]) => r[3] > 0).length;
  return (
    <Panel className="mb-4">
      <h2 className="mb-3 font-disp text-lg font-bold uppercase tracking-tight">The record</h2>
      <div className="grid grid-cols-2 gap-4">
        <Side
          label="Posted live"
          rec={q.isLoading ? null : { 0: t.won, 1: t.lost, 3: t.units }}
          note={`Before each game${since ? `, since ${DATE.format(new Date(`${since.slice(0, 10)}T12:00:00Z`))}` : ""}`}
        />
        <Side
          label="Backtest"
          rec={backtest}
          note="Past seasons, at lines saved before each game"
        />
      </div>
      <div className="mt-4 flex items-baseline justify-between border-t border-line/10 pt-3">
        <span className="text-sm font-semibold">Year by year</span>
        {done.length ? (
          <span className="font-mono text-[11px] text-mute">
            up in {up} of {done.length}
          </span>
        ) : null}
      </div>
      <ul className="mt-1">
        {years.map(([y, r]) => (
          <li key={y}>
            <button
              type="button"
              aria-pressed={y === year}
              onClick={() => onYear(y)}
              className="grid w-full grid-cols-[2.5rem_1fr_4.5rem] items-center gap-3 py-1.5 text-left"
            >
              <span className={`font-mono text-xs ${y === year ? "text-acc" : "text-mute"}`}>
                {y}
              </span>
              {waiting(y) ? (
                <span className="col-span-2 h-3 animate-pulse rounded bg-line/10" />
              ) : (
                <>
                  <span className="h-3 overflow-hidden rounded bg-line/5">
                    <span
                      className={`block h-full rounded ${r[3] < 0 ? "bg-loss/60" : "bg-win/60"}`}
                      style={{ width: `${Math.max(1, (100 * Math.abs(r[3])) / big)}%` }}
                    />
                  </span>
                  <span className={`text-right font-mono text-xs tabular-nums ${tone(r[3])}`}>
                    {units(r[3])}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-relaxed text-mute">
        The backtest runs today&apos;s rules over past games. Many rules were found in those same
        seasons, so it shows the rules held up, not what was really won. Some live NBA and
        men&apos;s college totals before December 29 were logged at the opening number, which was
        often gone.{" "}
        <Link to="/live" className="text-acc">
          Live record by rule
        </Link>
      </p>
    </Panel>
  );
}

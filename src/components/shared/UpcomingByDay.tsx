/**
 * The dashboard's "Upcoming games" panel, the same for every league: one tab per day (Eastern Time,
 * the next 7 days), "Dec 16 · 13 games" in the header, and four columns: Time, Matchup, Spread, Total.
 * Each league supplies its own matchup, spread and total cells; the panel does the rest.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";

export interface UpcomingCells {
  matchup: ReactNode;
  spread: ReactNode;
  total: ReactNode;
}

const ET_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface UpcomingDay<G> {
  /** YYYY-MM-DD, Eastern. */
  key: string;
  /** "Wed" (the tab), or "Jan 14" when that day is a week away or more. */
  label: string;
  weekday: string;
  /** "Dec 16" (the header). */
  date: string;
  games: G[];
}

/** A date's Eastern day as a count of days, so two can be subtracted. */
const etIndex = (t: Date | number) => {
  const parts = ET_PARTS.formatToParts(t);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day")) / 86_400_000;
};
/** A week away or more: "Thu" would read as this Thursday, so the date is shown (owner, January 1, 2027). */
export const isFarOff = (iso: string, now: number = Date.now()) =>
  etIndex(new Date(iso)) - etIndex(now) > 6;

/**
 * Groups games into Eastern days, at most 7 days from the first game's day, earliest first. `later`: games that show
 * however far off they are (the college football playoff).
 */
export function upcomingDays<G>(
  games: G[],
  startOf: (g: G) => string,
  later?: (g: G) => boolean,
  now: number = Date.now(),
): UpcomingDay<G>[] {
  const sorted = games
    .filter((g) => !Number.isNaN(Date.parse(startOf(g))))
    .sort((a, b) => Date.parse(startOf(a)) - Date.parse(startOf(b)));
  const days: UpcomingDay<G>[] = [];
  let first = 0;
  for (const g of sorted) {
    const parts = ET_PARTS.formatToParts(new Date(startOf(g)));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const [y, m, d] = [get("year"), get("month"), get("day")];
    const index = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
    if (!days.length) first = index;
    if (index - first > 6 && !later?.(g)) continue;
    const key = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    let day = days[days.length - 1];
    if (!day || day.key !== key) {
      day = {
        key,
        weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
        label: isFarOff(startOf(g), now)
          ? `${MONTHS[m - 1]} ${d}`
          : WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
        date: `${MONTHS[m - 1]} ${d}`,
        games: [],
      };
      days.push(day);
    }
    day.games.push(g);
  }
  return days;
}

/** "6:30 PM" in the viewer's time zone. */
export function upcomingTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function UpcomingByDay<G>({
  games,
  startOf,
  idOf,
  cells,
  order,
  spreadLabel = "Spread",
  title = "Upcoming games",
  emptyText = "No upcoming games scheduled",
  tall = false,
  later,
  noTime,
}: {
  games: G[];
  /** The game's start time (ISO). */
  startOf: (g: G) => string;
  idOf: (g: G) => string;
  cells: (g: G) => UpcomingCells;
  /** Order within a day (default: start time). */
  order?: (a: G, b: G) => number;
  /** "Puck line", "Run line" for the leagues that call it that. */
  spreadLabel?: string;
  title?: string;
  emptyText?: ReactNode;
  /** Long slates (college basketball): the table scrolls inside the panel. */
  tall?: boolean;
  /** Games to list however far off they are. */
  later?: (g: G) => boolean;
  /** Games whose start time isn't set yet. */
  noTime?: (g: G) => boolean;
}) {
  const days = useMemo(() => {
    const out = upcomingDays(games, startOf, later);
    if (order) for (const d of out) d.games.sort(order);
    return out;
    // startOf / order are plain functions from the caller; the games list is what changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games]);
  const [selected, setSelected] = useState<string | null>(null);
  const active = days.find((d) => d.key === selected) ?? days[0];

  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={
          active ? (
            <span className="font-mono text-[10px] uppercase tracking-wider text-mute">
              {active.date} · {active.games.length} {active.games.length === 1 ? "game" : "games"}
            </span>
          ) : null
        }
      />
      {active ? (
        <>
          <div className="flex gap-2 overflow-x-auto px-4 py-3">
            {days.map((d) => (
              <button
                key={d.key}
                type="button"
                suppressHydrationWarning
                onClick={() => setSelected(d.key)}
                aria-pressed={d.key === active.key}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wider ring-1 ${
                  d.key === active.key
                    ? "bg-acc/10 text-acc ring-acc/25"
                    : "bg-panel2 text-mute ring-line/10 hover:text-acc"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <div className={tall ? "max-h-[720px] overflow-auto" : "overflow-x-auto"}>
            <table className="w-full min-w-[320px] text-sm" style={{ tableLayout: "fixed" }}>
              <thead>
                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="w-[23%] px-4 py-2 font-normal">Time</th>
                  <th className="w-[34%] px-2 py-2 text-center font-normal">Matchup</th>
                  <th className="w-[24%] whitespace-nowrap px-2 py-2 text-right font-normal">
                    {spreadLabel}
                  </th>
                  <th className="w-[19%] px-4 py-2 text-right font-normal">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {active.games.map((g) => {
                  const c = cells(g);
                  return (
                    <tr key={idOf(g)} className="hover:bg-line/5">
                      <td
                        suppressHydrationWarning
                        className="whitespace-nowrap px-4 py-2.5 font-mono text-mute"
                      >
                        {noTime?.(g) ? "TBD" : upcomingTime(startOf(g))}
                      </td>
                      <td className="px-2 py-2.5 text-center">{c.matchup}</td>
                      <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums text-mute">
                        <div className="flex items-center justify-end">{c.spread}</div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-0 pr-4 text-right font-mono tabular-nums text-mute">
                        {c.total}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="px-4 py-6 text-center font-mono text-xs text-mute">{emptyText}</div>
      )}
    </Panel>
  );
}

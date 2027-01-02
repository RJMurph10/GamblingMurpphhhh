/**
 * How the top three have really done: each bet as it stood when its own game started, from the days saved before the
 * games (props-site picks/top). Also whether the number moved our way after a bet made the list, which shows sooner
 * than wins do if betting early pays.
 */
import { Link } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { AbbrLogo } from "@/components/shared/TeamText";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { recordOf, resultTone, toneOf, unitsOf } from "@/components/shared/TopBets";
import { easternDayOf } from "@/lib/shared/home-dates";
import { quoteMove, scorecard, type Quote, type TopBet } from "@/lib/shared/top-bets";
import { getTopFile } from "@/lib/shared/top-bets.functions";

/** The site started saving the day's list in December 2026. */
const FIRST_YEAR = 2026;
const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayText = (d: string) => DAY.format(new Date(`${d}T12:00:00Z`));
const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);

export function useScorecard(now: number | null) {
  const last = now ? Number(easternDayOf(now).slice(0, 4)) : FIRST_YEAR - 1;
  const years = Array.from({ length: Math.max(0, last - FIRST_YEAR + 1) }, (_, i) =>
    String(FIRST_YEAR + i),
  );
  const files = useQueries({
    queries: years.map((year) => ({
      queryKey: ["top-bets", year],
      queryFn: () => getTopFile({ data: { year } }),
      staleTime: 5 * 60_000,
      retry: 1,
    })),
  });
  if (!now || files.some((f) => f.isLoading)) return null;
  return scorecard(
    files.map((f) => f.data),
    now,
  );
}

/** "Live: 7-1 · +5.0u" for the home page's top 3. */
export function ScoreLine({ now }: { now: number | null }) {
  const s = useScorecard(now);
  if (!s || !(s.record.won + s.record.lost)) return null;
  return (
    <Link
      to="/calendar"
      search={{ view: "three" }}
      className="block border-t border-line/10 px-4 py-2.5 font-mono text-[11px] text-mute hover:bg-line/5"
    >
      Live since {dayText(s.since)}: {recordOf(s.record)}{" "}
      <span className={toneOf(s.record.units)}>{unitsOf(s.record)}</span>
    </Link>
  );
}

const quote = (q: Quote, sign: boolean) =>
  [
    q.line === null ? "" : `${sign && q.line > 0 ? "+" : ""}${q.line}`.replace("-", "−"),
    q.price === null ? "" : odds(q.price),
  ]
    .filter(Boolean)
    .join(" ");

function Row({ day, b }: { day: string; b: TopBet }) {
  const move = quoteMove(b);
  const sign = !b.player && !/^(over|under)/i.test(b.text);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className="w-11 shrink-0 font-mono text-[11px] text-faint">{dayText(day)}</span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
          {b.team ? (
            <AbbrLogo league={b.league} abbr={b.team} className="size-4" />
          ) : (
            <>
              <AbbrLogo league={b.league} abbr={b.away} className="size-4" />
              <AbbrLogo league={b.league} abbr={b.home} className="size-4" />
            </>
          )}
          {b.player ? <span>{b.player}</span> : null}
          <span className={b.player ? "text-mute" : ""}>{b.text}</span>
        </p>
        {b.seen && b.close ? (
          <p className="mt-0.5 font-mono text-[11px] text-faint">
            {quote(b.seen, sign)} →{" "}
            <span
              className={
                move === "better" ? "text-win" : move === "worse" ? "text-loss" : undefined
              }
            >
              {quote(b.close, sign)}
            </span>
          </p>
        ) : null}
      </div>
      <span className={`shrink-0 font-mono text-[11px] uppercase ${resultTone(b.result)}`}>
        {b.result ?? "Pending"}
      </span>
    </li>
  );
}

const Box = ({
  label,
  value,
  note,
  tone = "",
}: Record<"label" | "value" | "note", string> & { tone?: string }) => (
  <div>
    <p className="font-mono text-[10px] uppercase tracking-wider text-faint">{label}</p>
    <p className={`mt-1 whitespace-nowrap font-mono text-xl font-semibold tabular-nums ${tone}`}>
      {value}
    </p>
    <p className="mt-0.5 text-[11px] text-mute">{note}</p>
  </div>
);

export function TopScorecard({ now }: { now: number | null }) {
  const s = useScorecard(now);
  if (!s) return null;
  const { won, lost, units } = s.record;
  const n = won + lost;
  const moved = s.better + s.worse;
  return (
    <Panel padded={false} className="mb-4">
      <PanelHeader
        title="Top 3 scorecard"
        aside={<span className="label-mono">Live since {dayText(s.since)}</span>}
      />
      <div className="grid grid-cols-2 gap-4 px-4 py-3">
        <Box
          label="Record"
          value={recordOf(s.record)}
          note={n ? `${unitsOf(s.record)} on ${n} ${n === 1 ? "bet" : "bets"}` : "None graded yet"}
          tone={n ? toneOf(units) : ""}
        />
        <Box
          label="Line moved our way"
          value={moved ? `${s.better} of ${moved}` : "—"}
          note={moved ? "after the bet made the list" : "Counts from January 2"}
          tone={
            moved ? (s.better > s.worse ? "text-win" : s.better < s.worse ? "text-loss" : "") : ""
          }
        />
      </div>
      <ul className="divide-y divide-line/5 border-t border-line/10">
        {s.bets.slice(0, 9).map(({ day, bet }) => (
          <Row key={`${day}-${bet.key}`} day={day} b={bet} />
        ))}
      </ul>
      <p className="px-4 py-3 text-[11px] leading-snug text-faint">
        Each bet as it stood when its own game started, so a day never counts more than three. The
        first number is the best one when the bet made the list, the second the best one before the
        start. A bet that slips out of the top 3 before its game isn&apos;t a pass; it just
        isn&apos;t counted here.
      </p>
    </Panel>
  );
}

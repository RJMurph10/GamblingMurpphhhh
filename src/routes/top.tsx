/**
 * Not in the menu since January 1, 2027 (owner: the calendar lists everything). KEEP THIS PAGE: the job that saves and
 * locks the bet of the day opens it and reads `top-bets-data` (scripts/top/save-top.ts).
 *
 * Top Bets (owner, Dec 27): each day's ten strongest ★ picks from every league in order: the bet of the day,
 * the top three, then the rest. A day's list is saved before its games start (scripts/top/save-top.ts); older days are what today's
 * rules would have picked, marked as a backtest.
 */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { BetOfTheDay, recordOf, toneOf, TopBetList, unitsOf } from "@/components/shared/TopBets";
import { useAllModels } from "@/components/home/use-all-models";
import { useBetStatus } from "@/components/shared/use-bet-status";
import { useYearBets } from "@/components/home/use-year-bets";
import { easternDayOf } from "@/lib/shared/home-dates";
import { bestOf, lockNote, PODIUM, TOP, topRecord, type TopBet } from "@/lib/shared/top-bets";

export const Route = createFileRoute("/top")({
  head: () => ({
    meta: [
      { title: "Top Bets — the bet of the day, top 3 and top 10" },
      {
        name: "description",
        content: "Each day's ten strongest ★ best bets from every league's model, in order.",
      },
    ],
  }),
  component: TopPage,
});

const LONG = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});
const shift = (day: string, by: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
const arrow =
  "grid size-9 place-items-center rounded-lg text-lg text-mute ring-1 ring-line/10 hover:text-foreground disabled:opacity-25";

const NONE: TopBet[] = [];

function Tile({ label, bets, year }: { label: string; bets: TopBet[]; year: string }) {
  const r = topRecord(bets);
  return (
    <Panel padded={false} className="px-2.5 py-3">
      <div className="whitespace-nowrap font-mono text-[9px] uppercase text-faint">{label}</div>
      <div
        className={`mt-1 font-disp text-xl sm:text-3xl font-bold tabular-nums ${toneOf(r.units)}`}
      >
        {unitsOf(r) || "—"}
      </div>
      <div className="font-mono text-[11px] text-mute">{recordOf(r)}</div>
      <div className="mt-1 font-mono text-[9px] uppercase tracking-wider text-faint">{year}</div>
    </Panel>
  );
}

function TopPage() {
  const { probes, bets, betsReady } = useAllModels();
  // the date is read after the first render (the server's clock may be on another day)
  const [now, setNow] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const today = now ? easternDayOf(now) : null;
  const day = picked ?? today;
  const year = (day ?? "2026").slice(0, 4);
  const { days, loading: reading } = useYearBets(year, bets, now);
  const cur = day ? days.get(day) : undefined;
  const { bets: list, status } = useBetStatus(cur?.bets ?? NONE, day, now);
  const keys = [...days.keys()].filter((d) => d.startsWith(year)).sort();
  // the day on screen counts results from games that just ended
  const inYear = keys.map((d) => (d === day ? { ...days.get(d)!, bets: list } : days.get(d)!));
  const loading = (!betsReady || reading) && !list.length;
  const past = !!(day && today && day < today);
  const tag = betsReady && !reading ? `${year} so far` : "Adding up…";
  const three = topRecord(list.slice(0, PODIUM));
  const ten = topRecord(list);
  const relative = day === today ? "Today" : today && day === shift(today, 1) ? "Tomorrow" : null;
  return (
    <>
      {probes}
      <PageTitle eyebrow="Every league" title="Top Bets" />
      <div className="mb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Previous day"
          className={arrow}
          disabled={!day}
          onClick={() => day && setPicked(shift(day, -1))}
        >
          ‹
        </button>
        <div className="text-center">
          <h2 className="font-disp text-xl font-semibold">
            {day ? (relative ?? LONG.format(new Date(`${day}T12:00:00Z`))) : " "}
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
            {day && relative ? LONG.format(new Date(`${day}T12:00:00Z`)) : " "}
            {past && list.length ? (cur?.saved ? "Saved before the games" : "Backtest") : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label="Next day"
          className={arrow}
          disabled={!day || !today || day > today}
          onClick={() => day && setPicked(shift(day, 1))}
        >
          ›
        </button>
      </div>

      {list.length ? (
        <BetOfTheDay b={list[0]} s={status.get(list[0].key)} lockedAt={lockNote(cur, now)} />
      ) : (
        <Panel className="mb-4">
          <p className="py-4 text-center text-sm text-mute">
            {loading
              ? "Ranking every league's best bets…"
              : past
                ? "No ★ best bets that day."
                : "No ★ best bets yet. They show up as lines are posted."}
          </p>
        </Panel>
      )}

      {list.length > 1 ? (
        <Panel padded={false} className="mb-4">
          <PanelHeader
            title="Top 3"
            aside={
              <span className={`font-mono text-xs ${toneOf(three.units)}`}>
                {three.won + three.lost ? `${recordOf(three)} · ${unitsOf(three)}` : ""}
              </span>
            }
          />
          <TopBetList bets={list.slice(1, PODIUM)} from={1} status={status} />
        </Panel>
      ) : null}

      {list.length > PODIUM ? (
        <Panel padded={false} className="mb-4">
          <PanelHeader
            title={`Top ${TOP}`}
            aside={
              <span className={`font-mono text-xs ${toneOf(ten.units)}`}>
                {ten.won + ten.lost ? `${recordOf(ten)} · ${unitsOf(ten)}` : ""}
              </span>
            }
          />
          <TopBetList bets={list.slice(PODIUM)} from={PODIUM} status={status} />
        </Panel>
      ) : null}
      {list.length && list.length < TOP ? (
        <p className="mb-4 text-center text-xs text-faint">
          Only {list.length} ★ best {list.length === 1 ? "bet" : "bets"}{" "}
          {past ? "that day" : "so far"}. Weaker picks don&apos;t fill the list.
        </p>
      ) : null}

      <div className="mb-3 grid grid-cols-3 gap-2">
        <Tile label="Bet of the day" bets={inYear.flatMap((d) => bestOf(d.bets))} year={tag} />
        <Tile label="Top 3" bets={inYear.flatMap((d) => d.bets.slice(0, PODIUM))} year={tag} />
        <Tile label="Top 10" bets={inYear.flatMap((d) => d.bets)} year={tag} />
      </div>
      <p className="text-xs leading-relaxed text-faint">
        Order: more stars first, then the rule&apos;s return per bet with a margin taken off for
        luck. The Bet of the day needs ★★ or better; on other days number one is just the top pick.
        The rule is what&apos;s graded, not the single game. One bet per player, per side and per
        total, and from December 29 no more than two from one game below the top 3. 1 unit each.
        Days from before December 28, 2026 are a backtest: today&apos;s rules on the lines saved
        then, which makes them look better than live picks will.{" "}
        <Link to="/stars" className="text-acc hover:underline">
          What the stars mean →
        </Link>{" "}
        <Link to="/live" className="text-acc hover:underline">
          Live record →
        </Link>
      </p>
      {/* read by the job that saves each day's list before its games start */}
      {betsReady && now ? (
        <script
          type="application/json"
          id="top-bets-data"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              bets.filter((b) => Math.abs(Date.parse(b.when) - now) < 5 * 86_400_000),
            ).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
    </>
  );
}

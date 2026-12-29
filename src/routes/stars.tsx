import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import { getNextManUp } from "@/lib/nfl/next-man-up.functions";
import { getRushUnders } from "@/lib/nfl/rush-unders.functions";
import { getWeatherUnders } from "@/lib/nfl/weather-unders.functions";
import { NHL_TRACKED } from "@/lib/shared/game-bets";
import { liveRecord } from "@/lib/shared/live-results";
import { getLivePicks } from "@/lib/shared/live-results.functions";
import { leadRecord } from "@/lib/shared/prop-leads";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";
import {
  LIVE_BETS,
  returnOf,
  starsLive,
  TIER_RULES,
  TOP_BETS,
  trackedProgress,
  trackedStars,
  type TierRule,
  type TierRuleId,
} from "@/lib/shared/star-tiers";

export const Route = createFileRoute("/stars")({
  head: () => ({
    meta: [
      { title: "How stars work — GamblingNFL" },
      {
        name: "description",
        content:
          "How every best bet gets its stars from its record, and what each tracked rule still needs to become one.",
      },
    ],
  }),
  component: StarsPage,
});

const RULES = Object.entries(TIER_RULES) as [TierRuleId, TierRule][];
const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}`;

const MEANING: [string, string][] = [
  [
    "★★★",
    `Up in every one of the last five seasons, with ${TOP_BETS}+ bets on record, a 10%+ return, too good to be likely luck, and ahead on ${LIVE_BETS}+ bets it had never seen.`,
  ],
  ["★★", "Up in every one of the last five seasons (at least three)."],
  ["★", "Up in all but one of them. The minimum for a best bet."],
];

/** Live records of the tracked rules that have a file: [bets, units]. */
function useLive(): Partial<Record<TierRuleId, [number, number]>> {
  const o = { staleTime: 15 * 60_000, retry: 1 };
  const leads = useQuery({ ...o, queryKey: ["prop-leads"], queryFn: () => getPropLeads() }).data;
  const rush = useQuery({
    ...o,
    queryKey: ["nfl-rush-unders", "now"],
    queryFn: () => getRushUnders({ data: {} }),
  }).data;
  const next = useQuery({
    ...o,
    queryKey: ["nfl-next-man-up", "now"],
    queryFn: () => getNextManUp({ data: {} }),
  }).data;
  const weather = useQuery({
    ...o,
    queryKey: ["nfl-weather-unders", "now"],
    queryFn: () => getWeatherUnders({ data: {} }),
  }).data;
  const nhl = useQuery({
    ...o,
    queryKey: ["live-picks", "nhl"],
    queryFn: () => getLivePicks({ data: { league: "nhl" } }),
  }).data;
  return useMemo(() => {
    const out: Partial<Record<TierRuleId, [number, number]>> = {};
    const add = (id: TierRuleId, r: readonly number[] | undefined) => {
      if (r) out[id] = [r[0] + r[1], r[3]];
    };
    add("nfl-rush", rush?.record.strong.live);
    add("nfl-next-man", next?.record.all.live);
    add("nfl-weather-qb", weather?.record.qb.live);
    add("nfl-weather-wr", weather?.record.wr.live);
    if (Array.isArray(nhl)) {
      for (const [tag, id] of Object.entries(NHL_TRACKED)) {
        const r = liveRecord(nhl.filter((p) => p.tag === tag));
        out[id] = [r.wins + r.losses, r.units];
      }
    }
    for (const [id] of RULES) {
      if (!id.startsWith("lead-") || !leads) continue;
      const r = leadRecord(leads.picks.filter((p) => `lead-${p.lead}` === id));
      out[id] = [r.wins + r.losses, r.units];
    }
    return out;
  }, [leads, rush, next, weather, nhl]);
}

function Rule({ r, children }: { r: TierRule; children?: React.ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm">{r.name}</p>
        <p className="mt-0.5 font-mono text-[10px] text-faint">
          {r.league}
          {r.of ? ` · up ${r.up} of ${r.of} seasons` : ""}
        </p>
        {r.full ? (
          <p className="mt-0.5 text-[11px] text-mute">
            {r.full.won}-{r.full.lost} since {r.full.since}, {signed(100 * returnOf(r.full))}%
          </p>
        ) : null}
        {children}
      </div>
      <p className="shrink-0 text-right font-mono text-[12px] tabular-nums">
        {r.won.toLocaleString()}-{r.lost.toLocaleString()}
        <span
          className={`block text-[11px] ${r.units > 0 ? "text-win" : r.units < 0 ? "text-loss" : "text-mute"}`}
        >
          {signed(r.units)}u · {signed(100 * returnOf(r))}%
        </span>
      </p>
    </li>
  );
}

function StarsPage() {
  const live = useLive();
  const best = RULES.map(([id, r]) => ({
    id,
    r,
    stars: r.tracked ? trackedStars(id, live[id]) : starsLive(id, live[id]),
  }));
  const tracked = best
    .filter((x) => !x.stars)
    .map((x) => ({ ...x, now: trackedProgress(x.id, live[x.id]) }))
    .sort((a, b) => Number(!!a.r.needs) - Number(!!b.r.needs) || b.now.bets - a.now.bets);
  return (
    <>
      <PageTitle eyebrow="Best bets" title="How stars work" />
      <Panel padded={false}>
        <ul className="divide-y divide-line/5">
          {MEANING.map(([s, text]) => (
            <li key={s} className="flex gap-3 px-4 py-3 text-sm">
              <span className="w-12 shrink-0 font-mono text-acc">{s}</span>
              <span className="text-mute">{text}</span>
            </li>
          ))}
        </ul>
        <p className="border-t border-line/10 px-4 py-3 text-sm text-mute">
          Stars show how strong a rule&apos;s record is. Every bet is 1 unit, whatever the stars.
          Records are mostly backtests, so expect less live.{" "}
          <Link to="/live" className="text-acc hover:underline">
            Live record against the backtest →
          </Link>
        </p>
      </Panel>

      {([3, 2, 1] as const).map((n) => {
        const list = best
          .filter((x) => x.stars === n)
          .sort((a, b) => returnOf(b.r) - returnOf(a.r));
        return (
          <Panel padded={false} className="mt-6" key={n}>
            <PanelHeader
              title={"★".repeat(n)}
              aside={<span className="label-mono">{list.length} rules</span>}
            />
            <ul className="divide-y divide-line/5">
              {list.map(({ id, r }) => (
                <Rule key={id} r={r}>
                  {r.keep || r.cap || r.note ? (
                    <p className="mt-0.5 text-[11px] text-mute">{r.keep ?? r.cap?.[1] ?? r.note}</p>
                  ) : null}
                </Rule>
              ))}
            </ul>
          </Panel>
        );
      })}

      <Panel padded={false} className="mt-6">
        <PanelHeader
          title="On the way to a star"
          aside={<span className="label-mono">{tracked.length} tracked</span>}
        />
        <p className="px-4 py-3 text-sm text-mute">
          These won in past seasons, but they were picked because they won. Each becomes a ★ by
          itself once it&apos;s ahead after {LIVE_BETS} bets it had never seen.
        </p>
        <ul className="divide-y divide-line/5 border-t border-line/10">
          {tracked.map(({ id, r, now }) => (
            <Rule key={id} r={r}>
              <div
                className="mt-1.5 h-1.5 w-40 max-w-full overflow-hidden rounded-full bg-line/10"
                role="progressbar"
                aria-valuenow={Math.min(now.bets, LIVE_BETS)}
                aria-valuemax={LIVE_BETS}
                aria-label={`${r.name}: new bets graded`}
              >
                <div
                  className="h-full rounded-full bg-acc"
                  style={{ width: `${Math.min(100, (100 * now.bets) / LIVE_BETS)}%` }}
                />
              </div>
              <p className="mt-1 font-mono text-[10px] text-mute">
                {Math.min(now.bets, LIVE_BETS)} of {LIVE_BETS} new bets
                {now.bets ? ` · ${signed(now.units)}u` : ""}
                {r.needs ? ` · needs ${r.needs}` : ""}
              </p>
            </Rule>
          ))}
        </ul>
      </Panel>
    </>
  );
}

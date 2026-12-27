import { type LogoLeague } from "@/lib/shared/team-logos";
import { MatchupText } from "@/components/shared/TeamText";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel, PanelHeader } from "@/components/shared/booth";
import {
  reasonLabel,
  REASONS,
  TRIAL_BETS,
  type Reasons,
  type ReviewPick,
  type Trial,
  type WLU,
} from "@/lib/shared/review";
import { getReview } from "@/lib/shared/review.functions";
import {
  liveDrop,
  returnOf,
  TIER_RULES,
  type TierRule,
  type TierRuleId,
} from "@/lib/shared/star-tiers";

export const Route = createFileRoute("/review")({
  head: () => ({
    meta: [
      { title: "Why picks win and lose — GamblingNFL" },
      {
        name: "description",
        content:
          "Every graded NFL and NBA pick, why it won or lost, and which patterns are on trial before a rule changes.",
      },
    ],
  }),
  component: ReviewPage,
});

const signed = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1)}`;
const pct = ([w, l, u]: WLU) => (w + l ? `${signed((100 * u) / (w + l))}%` : "—");
const tone = (n: number) => (n > 0 ? "text-win" : n < 0 ? "text-loss" : "text-mute");
const ruleOf = (id: string): TierRule | undefined => TIER_RULES[id as TierRuleId];
const nameOf = (id: string) => {
  const r = ruleOf(id);
  return r ? `${r.league}: ${r.name}` : id;
};
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
  });

function Record({ r, label }: { r: WLU; label?: string }) {
  return (
    <p className="shrink-0 text-right font-mono text-[12px] tabular-nums">
      {label ? <span className="mr-1.5 text-faint">{label}</span> : null}
      {r[0]}-{r[1]}
      <span className={`block text-[11px] ${tone(r[2])}`}>{signed(r[2])}u</span>
    </p>
  );
}

/** Wins and losses side by side, each as a share of its own side. */
function ReasonTable({ reasons, record }: { reasons: Reasons; record: WLU }) {
  const share = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "—");
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
          <th className="px-4 py-2 text-left font-normal">Main reason</th>
          <th className="w-20 px-2 py-2 text-right font-normal">Wins</th>
          <th className="w-24 px-4 py-2 text-right font-normal">Losses</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line/5">
        {REASONS.filter(([k]) => reasons[k]).map(([k, label]) => {
          const [w, l] = reasons[k]!;
          return (
            <tr key={k}>
              <td className="px-4 py-2.5">{label}</td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                {w} <span className="text-[11px] text-faint">{share(w, record[0])}</span>
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                {l} <span className="text-[11px] text-faint">{share(l, record[1])}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TrialRow({ t }: { t: Trial }) {
  const n = t.after.with[0] + t.after.with[1];
  const verdict =
    t.status === "running"
      ? `${n} of ${TRIAL_BETS} new bets`
      : t.status === "passed"
        ? "Held up: ready for a decision"
        : "Didn't hold up: no change";
  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm">
            {t.kind === "worse" ? "Worse" : "Better"} when {t.factor}
          </p>
          <p className="mt-0.5 text-[11px] text-mute">{nameOf(t.rule)}</p>
        </div>
        <Record r={t.after.with} label="since" />
      </div>
      <p className="mt-1 font-mono text-[11px] text-mute">
        Before: {t.before.with[0]}-{t.before.with[1]} ({pct(t.before.with)}), the rest{" "}
        {pct(t.before.without)}
      </p>
      <p
        className={`mt-1 font-mono text-[11px] ${t.status === "passed" ? "text-acc" : "text-faint"}`}
      >
        {verdict} · started {day(t.since)}
      </p>
    </li>
  );
}

/** A rule's sport, for the logos: "nfl-wind" says it; a prop lead has its own table row. */
const LEAGUE_ID: Record<string, LogoLeague> = {
  NFL: "nfl",
  NBA: "nba",
  NHL: "nhl",
  MLB: "mlb",
  WNBA: "wnba",
};
function leagueOf(rule: string): LogoLeague {
  const name = (TIER_RULES as Record<string, TierRule>)[rule]?.league ?? "";
  return LEAGUE_ID[name] ?? (rule.split("-")[0] as LogoLeague);
}

function Picks({ title, list }: { title: string; list: ReviewPick[] }) {
  const [all, setAll] = useState(false);
  return (
    <Panel padded={false} className="mt-6">
      <PanelHeader title={title} aside={<span className="label-mono">{list.length}</span>} />
      <ul className="divide-y divide-line/5">
        {(all ? list : list.slice(0, 6)).map((p) => (
          <li key={`${p.rule}-${p.date}-${p.text}`} className="px-4 py-2.5">
            <p className="text-sm">{p.text}</p>
            <p className="mt-0.5 text-[12px] text-mute">
              <span className="text-foreground">{reasonLabel(p.reason)}</span> · {p.story}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-faint">
              {day(p.date)} ·{" "}
              <MatchupText league={leagueOf(p.rule)} text={p.game} className="size-4" />
            </p>
          </li>
        ))}
        {list.length ? null : <li className="px-4 py-4 text-sm text-mute">None this week.</li>}
      </ul>
      {list.length > 6 ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-acc hover:underline"
        >
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      ) : null}
    </Panel>
  );
}

function ReviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["review"],
    queryFn: () => getReview(),
    staleTime: 30 * 60_000,
    retry: 1,
  });
  const [span, setSpan] = useState<"week" | "season">("week");
  const title = <PageTitle eyebrow="Best bets" title="Why picks win and lose" />;
  if (!data)
    return (
      <>
        {title}
        <Panel>
          <p className="py-6 text-center text-sm text-mute">
            {isLoading ? "Loading…" : "The first review shows up after the next daily run."}
          </p>
        </Panel>
      </>
    );
  const view = data[span];
  const rules = Object.entries(data.rules).sort(
    (a, b) => b[1].season[0] + b[1].season[1] - a[1].season[0] - a[1].season[1],
  );
  const order = { passed: 0, running: 1, failed: 2 };
  const trials = [...data.trials].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <>
      {title}
      <Panel padded={false}>
        <div className="flex items-start justify-between gap-3 border-b border-line/10 px-4 py-3">
          <div className="flex gap-1" role="group" aria-label="Period">
            {(["week", "season"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={span === s}
                onClick={() => setSpan(s)}
                className={`rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider ${span === s ? "border-acc/40 bg-acc/10 text-acc" : "border-line/15 text-mute"}`}
              >
                {s === "week" ? "Last 7 days" : "Season"}
              </button>
            ))}
          </div>
          <Record r={view.record} />
        </div>
        <ReasonTable reasons={view.reasons} record={view.record} />
        <p className="border-t border-line/10 px-4 py-3 text-[12px] text-mute">
          NFL and NBA best bets and tracked picks, 1 unit each. Season numbers include picks the
          current rules would have made earlier this season. A good rule still loses about 4 of 10,
          so a reason only matters if it shows up more in the losses than in the wins.
        </p>
      </Panel>

      <Panel padded={false} className="mt-6">
        <PanelHeader
          title="On trial"
          aside={<span className="label-mono">{trials.length} patterns</span>}
        />
        <p className="px-4 py-3 text-sm text-mute">
          When something we knew before the game splits wins from losses, it goes on trial. Only
          picks made after that day count, and it has to hold up over {TRIAL_BETS} of them before
          the rule changes.
        </p>
        {trials.length ? (
          <ul className="divide-y divide-line/5 border-t border-line/10">
            {trials.map((t) => (
              <TrialRow key={`${t.rule}-${t.factor}-${t.since}`} t={t} />
            ))}
          </ul>
        ) : (
          <p className="border-t border-line/10 px-4 py-4 text-sm">
            Nothing yet: no pattern is strong enough. The losses look like normal bad luck.
          </p>
        )}
      </Panel>

      <Panel padded={false} className="mt-6">
        <PanelHeader title="By rule" aside={<span className="label-mono">this season</span>} />
        <ul className="divide-y divide-line/5">
          {rules.map(([id, r]) => {
            const f = r.factors[0];
            const lost = liveDrop(id, r.live);
            const back = ruleOf(id);
            return (
              <li key={id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm">{nameOf(id)}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-mute">
                      {pct(r.season)} this season
                      {back ? ` · ${signed(100 * returnOf(back))}% backtest` : ""}
                    </p>
                  </div>
                  <Record r={r.season} />
                </div>
                {r.live[0] + r.live[1] ? (
                  <p className="mt-1 font-mono text-[11px] text-mute">
                    Live: {r.live[0]}-{r.live[1]}, {signed(r.live[2])}u
                  </p>
                ) : null}
                {lost ? (
                  <p className="mt-1 text-[12px] text-loss">
                    Lost {lost} star{lost > 1 ? "s" : ""}: live results are well below the backtest
                  </p>
                ) : null}
                {f ? (
                  <p className="mt-1 text-[12px] text-mute">
                    Biggest split: {f.factor} {f.with[0]}-{f.with[1]} ({pct(f.with)}), the rest{" "}
                    {f.without[0]}-{f.without[1]} ({pct(f.without)}).{" "}
                    {Math.abs(f.gap) < 2 ? "Could easily be luck." : ""}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Panel>

      <Picks title="Latest losses" list={data.picks.filter((p) => p.result === "loss")} />
      <Picks title="Latest wins" list={data.picks.filter((p) => p.result === "win")} />
      <p className="mt-4 text-[12px] text-mute">
        A rule that falls well below its backtest over 50 live bets loses a star by itself, and gets
        it back if it recovers.{" "}
        <Link to="/stars" className="text-acc hover:underline">
          How stars work →
        </Link>
      </p>
    </>
  );
}

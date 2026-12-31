/**
 * The GamblingPLL model on the site: the game page's model card and the dashboard's record by season.
 */
import { starsOf, TIER_RULES, type TierRuleId } from "@/lib/shared/star-tiers";
import { GameBestBets } from "@/components/shared/GameBestBets";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { ModelPulseCards, ModelPulseError } from "@/components/shared/ModelPulse";
import type { PllGame, PllTeam } from "@/lib/pll/pll";
import {
  PLL_RULES,
  pllBestBetRecord,
  pllEveryRecord,
  pllRuleRecord,
  usePllModel,
  type PllEvery,
  type PllPick,
  type PllRule,
} from "@/lib/pll/pll-model";

const units = (u: number) => `${u >= 0 ? "+" : ""}${u.toFixed(1)}u`;
const pct = (r: number) => `${r >= 0 ? "+" : ""}${(100 * r).toFixed(1)}%`;
const price = (p: number | null) => (p == null ? "" : p > 0 ? ` (+${p})` : ` (${p})`);

function pickText(p: PllPick, away?: PllTeam, home?: PllTeam) {
  const [, side, line, pr] = p;
  if (side === "over" || side === "under")
    return `${side === "over" ? "Over" : "Under"} ${line}${price(pr)}`;
  const t = side === "home" ? home : away;
  return `${t?.short ?? (side === "home" ? "Home" : "Away")} moneyline${price(pr)}`;
}

const pllStars = (rule: string, tier: string) => {
  const id = `pll-${rule}`;
  return id in TIER_RULES ? starsOf(id as TierRuleId) : tier === "★★" ? 2 : 1;
};

/** The ★ picks on a PLL game, under the score. */
export function PllBestBets({
  game,
  away,
  home,
}: {
  game: PllGame;
  away?: PllTeam;
  home?: PllTeam;
}) {
  const picks = usePllModel().data?.games[game.id]?.[2] ?? [];
  return (
    <GameBestBets
      bets={picks
        .filter((p) => p[5] !== "lean")
        .map((p, i) => ({
          key: `${p[0]}-${i}`,
          stars: pllStars(p[0], p[5]),
          label: "Best bet",
          text: pickText(p, away, home),
          why: PLL_RULES[p[0]]?.what ?? "",
          to: "/pll/model",
          result: p[4] === 1 ? "win" : p[4] === 0 ? "loss" : p[4] === 0.5 ? "push" : null,
          // the model was built after the 2026 season
          backtest: p[4] != null && game.date < "2027",
        }))}
    />
  );
}

/** The model card on a PLL game page. */
export function PllModelCard({
  game,
  away,
  home,
}: {
  game: PllGame;
  away?: PllTeam;
  home?: PllTeam;
}) {
  const q = usePllModel();
  const row = q.data?.games[game.id];
  if (!q.data || !row) return null;
  const [pt, edge, picks, every] = row;
  return (
    <Panel padded={false}>
      <PanelHeader title="GamblingPLL model" aside={<span className="label-mono">early</span>} />
      <div className="grid grid-cols-2 divide-x divide-line/10 border-b border-line/10 text-center">
        {[
          ["Model total", pt == null ? "—" : pt.toFixed(1)],
          [
            "Edge",
            edge == null
              ? "—"
              : `${edge > 0 ? "+" : ""}${edge.toFixed(1)} (${edge > 0 ? "over" : "under"})`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="px-2 py-3">
            <div className="label-mono">{label}</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      {every ? <EveryPicks every={every} away={away} home={home} /> : null}
      {picks.length ? (
        <ul className="divide-y divide-line/5">
          {picks.map((p, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span
                className={`w-7 shrink-0 text-center font-mono text-xs ${p[5] === "lean" ? "text-mute" : "text-acc"}`}
              >
                {p[5]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{pickText(p, away, home)}</div>
                <div className="text-xs text-mute">{PLL_RULES[p[0]]?.what}</div>
              </div>
              {p[4] != null ? (
                <span
                  className={`shrink-0 font-mono text-xs font-semibold uppercase ${p[4] === 1 ? "text-win" : p[4] === 0 ? "text-loss" : "text-mute"}`}
                >
                  {p[4] === 1 ? "Won" : p[4] === 0 ? "Lost" : "Push"}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">No ★ pick on this game.</p>
      )}
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        Early model: about 40 lined games a season. ★★ rules made money in every season since they
        began (2023, or 2024 for faceoff rules), ★ in all but one. Totals model: posted total,
        faceoff temperature, altitude and both teams&apos; shooting and shot pace.
      </p>
    </Panel>
  );
}

/** The dashboard's record of each rule by season (1 unit a pick at the saved price). */
export function PllModelRecord() {
  const q = usePllModel();
  const f = q.data;
  if (!f) return null;
  const rules = (Object.keys(PLL_RULES) as PllRule[]).filter((r) => f.record[r]);
  const seasons = [...new Set(Object.values(f.record).flatMap((r) => Object.keys(r)))].sort();
  const starred = rules
    .filter((r) => f.tiers[r] !== "lean")
    .reduce(
      (t, r) => {
        const x = pllRuleRecord(f, r);
        return { w: t.w + x.w, l: t.l + x.l, u: t.u + x.u };
      },
      { w: 0, l: 0, u: 0 },
    );
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Model · best bets"
        aside={
          <span className="label-mono">
            ★ {starred.w}-{starred.l} · {units(starred.u)}
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 text-left font-normal">Pick</th>
              {seasons.map((s) => (
                <th key={s} className="px-2 py-2 font-normal">
                  {s}
                </th>
              ))}
              <th className="px-4 py-2 font-normal">All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {rules.map((r) => {
              const tot = pllRuleRecord(f, r);
              const tier = f.tiers[r];
              return (
                <tr key={r} className="text-right">
                  <td className="px-4 py-2 text-left">
                    <div className="font-semibold">
                      <span className={tier === "lean" ? "text-mute" : "text-acc"}>
                        {tier === "lean" ? "Lean" : tier}{" "}
                      </span>
                      {PLL_RULES[r].name}
                    </div>
                    <div className="hidden text-xs text-mute sm:block">{PLL_RULES[r].what}</div>
                  </td>
                  {seasons.map((s) => {
                    const x = pllRuleRecord(f, r, [s]);
                    return (
                      <td
                        key={s}
                        className="whitespace-nowrap px-2 py-2 font-mono text-xs tabular-nums"
                      >
                        <div>
                          {x.w}-{x.l}
                        </div>
                        <div className={x.u >= 0 ? "text-win" : "text-loss"}>{units(x.u)}</div>
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs tabular-nums">
                    <div className="font-semibold">
                      {tot.w}-{tot.l}
                    </div>
                    <div className={tot.u >= 0 ? "text-win" : "text-loss"}>
                      {units(tot.u)} ({pct(tot.roi)})
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        Early model, small samples (about 40 lined games a season). Moneylines at the saved price;
        totals at DraftKings&apos; price or −115. The model learns from earlier seasons only, so its
        picks start in 2024.
      </p>
    </Panel>
  );
}

const resultText = (r: number) => (r === 1 ? "Won" : r === 0 ? "Lost" : "Push");

function EveryPicks({ every, away, home }: { every: PllEvery; away?: PllTeam; home?: PllTeam }) {
  const [margin, win, winR, ats, atsR, ou, ouR, spread, total] = every;
  const name = (side: "home" | "away") =>
    (side === "home" ? home : away)?.short ?? (side === "home" ? "Home" : "Away");
  const line = ats === "home" ? spread : -spread;
  const cells: [string, string, number | null][] = [
    ["Winner", `${name(win)} by ${Math.abs(margin).toFixed(1)}`, winR],
    ["Spread", `${name(ats)} ${line > 0 ? "+" : ""}${line}`, atsR],
    ["Total", `${ou === "over" ? "Over" : "Under"} ${total}`, ouR],
  ];
  return (
    <div className="grid grid-cols-3 divide-x divide-line/10 border-b border-line/10 text-center">
      {cells.map(([label, text, r]) => (
        <div key={label} className="px-1.5 py-3">
          <div className="label-mono">{label}</div>
          <div className="mt-1 text-sm font-semibold">{text}</div>
          {r != null ? (
            <div
              className={`mt-0.5 font-mono text-[10px] font-semibold uppercase ${r === 1 ? "text-win" : r === 0 ? "text-loss" : "text-mute"}`}
            >
              {resultText(r)}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** The dashboard's NFL-style model row: winners, totals, covers and ★ best-bet units for a season. */
export function PllModelPulse({ season }: { season: number }) {
  const q = usePllModel();
  const f = q.data;
  if (!f && q.isError) return <ModelPulseError onRetry={() => void q.refetch()} />;
  if (!f?.every) return null;
  const have = Object.keys(f.every.winner ?? {}).sort();
  const s = have.includes(String(season)) ? String(season) : have[have.length - 1];
  if (!s) return null;
  return (
    <ModelPulseCards
      season={s}
      winner={pllEveryRecord(f, "winner", [s])}
      ou={pllEveryRecord(f, "ou", [s])}
      ats={pllEveryRecord(f, "ats", [s])}
      best={pllBestBetRecord(f, [s])}
      bestAll={pllBestBetRecord(f)}
    />
  );
}

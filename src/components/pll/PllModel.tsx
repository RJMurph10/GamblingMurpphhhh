/**
 * The GamblingPLL model on the site: the game page's model card and the dashboard's record by season.
 */
import { Panel, PanelHeader } from "@/components/shared/booth";
import type { PllGame, PllTeam } from "@/lib/pll/pll";
import {
  PLL_RULES,
  pllRuleRecord,
  usePllModel,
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
  const [pt, edge, picks] = row;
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
                <div className="text-xs text-mute">{PLL_RULES[p[0]].what}</div>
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
        <p className="px-4 py-3 text-sm text-mute">No pick on this game.</p>
      )}
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        Early model: about 40 lined games a season. ★★ rules made money in all four seasons since
        2023, ★ in three of four. Totals model: posted total, faceoff temperature, altitude and both
        teams&apos; shooting and shot pace.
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
        totals at DraftKings&apos; price or −115. Model totals are graded on fits that never saw
        that season.
      </p>
    </Panel>
  );
}

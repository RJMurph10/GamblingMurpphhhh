/**
 * The GamblingCLAX model on the site: the game page's model card (model total vs the line and any ★
 * picks) and the dashboard's record of each ★ rule by season.
 */
import { Panel, PanelHeader } from "@/components/shared/booth";
import type { ClaxGame } from "@/lib/clax/clax";
import {
  ORIGINAL_RULES,
  RULES,
  claxModelFor,
  ruleRecord,
  useClaxModel,
  type ClaxModelFile,
  type ClaxPick,
  type ClaxRule,
} from "@/lib/clax/clax-model";

const units = (u: number) => `${u >= 0 ? "+" : ""}${u.toFixed(1)}u`;
const pctText = (r: number) => `${r >= 0 ? "+" : ""}${(100 * r).toFixed(1)}%`;
const priceText = (p: number | null) => (p == null ? "" : p > 0 ? ` (+${p})` : ` (${p})`);

function pickText(game: ClaxGame, p: ClaxPick) {
  const [, side, line, price] = p;
  if (side === "over" || side === "under")
    return `${side === "over" ? "Over" : "Under"} ${line}${priceText(price)}`;
  const team = side === "home" ? game.home.team : game.away.team;
  return `${team.short || team.name} ${line > 0 ? `+${line}` : line}${priceText(price)}`;
}

function resultText(r: number | null) {
  if (r == null) return null;
  return r === 1 ? "Won" : r === 0 ? "Lost" : "Push";
}

/** The model card on a game's Markets tab. */
export function ClaxModelCard({ game }: { game: ClaxGame }) {
  const q = useClaxModel();
  const v = claxModelFor(game, q.data);
  if (!q.data) return null;
  if (!v)
    return (
      <Panel>
        <PanelHeader title="GamblingCLAX model" />
        <p className="py-3 text-sm text-mute">
          The model needs a posted total and four games of NCAA stats for each team.
        </p>
      </Panel>
    );
  const total = game.odds?.total;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="GamblingCLAX model"
        aside={<span className="label-mono">{v.live ? "from this season's rates" : "saved"}</span>}
      />
      <div className="grid grid-cols-3 divide-x divide-line/10 border-b border-line/10 text-center">
        {[
          ["Model total", v.predicted == null ? "—" : v.predicted.toFixed(1)],
          ["Posted total", total == null ? "—" : String(total)],
          [
            "Edge",
            v.edge == null
              ? "—"
              : `${v.edge > 0 ? "+" : ""}${v.edge.toFixed(1)} (${v.edge > 0 ? "over" : "under"})`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="px-2 py-3">
            <div className="label-mono">{label}</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      {v.picks.length ? (
        <ul className="divide-y divide-line/5">
          {v.picks.map((p, i) => {
            const res = resultText(p[4]);
            return (
              <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span
                  className={`w-7 shrink-0 text-center font-mono text-xs ${p[5] === "lean" ? "text-mute" : "text-acc"}`}
                >
                  {p[5]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{pickText(game, p)}</div>
                  <div className="text-xs text-mute">{RULES[p[0]].what}</div>
                </div>
                {res ? (
                  <span
                    className={`shrink-0 font-mono text-xs font-semibold uppercase ${p[4] === 1 ? "text-win" : p[4] === 0 ? "text-loss" : "text-mute"}`}
                  >
                    {res}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">No pick on this game.</p>
      )}
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        ★★ and ★ picks were profitable at DraftKings&apos; prices in every season since 2023 (the ★
        model total lost in 2026); leans are tracked but weaker. Totals model: shots per game,
        shooting %, clears, turnovers and faceoff temperature against the posted total.
      </p>
    </Panel>
  );
}

function RecordTable({
  f,
  rules,
  book,
}: {
  f: ClaxModelFile;
  rules: { key: string; name: string; what: string; tier?: string }[];
  book: "record" | "original";
}) {
  const src = book === "original" ? (f.original ?? {}) : f.record;
  const seasons = [...new Set(Object.values(src).flatMap((r) => Object.keys(r)))].sort();
  return (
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
            const tot = ruleRecord(f, r.key, undefined, book);
            return (
              <tr key={r.key} className="text-right">
                <td className="px-4 py-2 text-left">
                  <div className="font-semibold">
                    {r.tier ? (
                      <span className={r.tier === "lean" ? "text-mute" : "text-acc"}>
                        {r.tier === "lean" ? "Lean" : r.tier}{" "}
                      </span>
                    ) : null}
                    {r.name}
                  </div>
                  <div className="hidden text-xs text-mute sm:block">{r.what}</div>
                </td>
                {seasons.map((s) => {
                  const x = ruleRecord(f, r.key, [s], book);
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
                    {units(tot.u)} ({pctText(tot.roi)})
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The dashboard's record: the model's tiered picks by season, then the original rules as history. */
export function ClaxModelRecord() {
  const q = useClaxModel();
  const f = q.data;
  if (!f) return null;
  const rules = (Object.keys(RULES) as ClaxRule[]).map((key) => ({ key, ...RULES[key] }));
  const all = rules
    .filter((r) => r.tier !== "lean")
    .reduce(
      (t, r) => {
        const x = ruleRecord(f, r.key);
        return { w: t.w + x.w, l: t.l + x.l, u: t.u + x.u };
      },
      { w: 0, l: 0, u: 0 },
    );
  return (
    <div className="space-y-6">
      <Panel padded={false}>
        <PanelHeader
          title="Model · best bets"
          aside={
            <span className="label-mono">
              ★ {all.w}-{all.l} · {units(all.u)}
            </span>
          }
        />
        <RecordTable f={f} rules={rules} book="record" />
        <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
          One total and one side a game, 1 unit at DraftKings&apos; posted price. Model totals are
          graded on fits that never saw that season. Indoor games (the Syracuse dome, games moved
          indoors) don&apos;t count as cold.
        </p>
      </Panel>
      {f.original ? (
        <Panel padded={false}>
          <PanelHeader
            title="Original rules"
            aside={<span className="label-mono">Dec 19, 2026 · history</span>}
          />
          <RecordTable
            f={f}
            rules={(Object.keys(ORIGINAL_RULES) as (keyof typeof ORIGINAL_RULES)[]).map((key) => ({
              key,
              ...ORIGINAL_RULES[key],
            }))}
            book="original"
          />
          <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
            The four rules as first found, each graded on its own (a game can count under more than
            one). The model now bets them as the tiers above.
          </p>
        </Panel>
      ) : null}
    </div>
  );
}

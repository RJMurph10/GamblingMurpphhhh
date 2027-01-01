/**
 * The GamblingCLAX model on the site: the game page's model card (model total vs the line and any ★
 * picks) and the dashboard's record of each ★ rule by season.
 */
import { starsLive, TIER_RULES, type TierRuleId } from "@/lib/shared/star-tiers";
import { GameBestBets } from "@/components/shared/GameBestBets";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { ModelPulseCards, ModelPulseError } from "@/components/shared/ModelPulse";
import type { ClaxGame } from "@/lib/clax/clax";
import {
  ORIGINAL_RULES,
  RULES,
  bestBetRecord,
  claxModelFor,
  everyRecord,
  ruleRecord,
  useClaxModel,
  type ClaxEvery,
  type ClaxModelFile,
  type ClaxPick,
  type ClaxRule,
} from "@/lib/clax/clax-model";

const units = (u: number) => `${u >= 0 ? "+" : ""}${u.toFixed(1)}u`;
const pctText = (r: number) => `${r >= 0 ? "+" : ""}${(100 * r).toFixed(1)}%`;
/** A pick's price with its book, when the lines file says which. */
const claxAt = (game: ClaxGame, p: ClaxPick) =>
  game.odds?.provider ? { books: [game.odds.provider], price: p[3] } : undefined;

function pickText(game: ClaxGame, p: ClaxPick) {
  const [, side, line] = p;
  if (side === "over" || side === "under") return `${side === "over" ? "Over" : "Under"} ${line}`;
  const team = side === "home" ? game.home.team : game.away.team;
  return `${team.short || team.name} ${line > 0 ? `+${line}` : line}`;
}

function resultText(r: number | null) {
  if (r == null) return null;
  return r === 1 ? "Won" : r === 0 ? "Lost" : "Push";
}

/** A rule's stars; its 2027 season on counts as new bets, the last thing some rules need for ★★★. */
function claxStars(rule: string, tier: string, record: ClaxModelFile["record"] | undefined) {
  const id = `clax-${rule}`;
  if (!(id in TIER_RULES)) return tier === "★★" ? 2 : 1;
  const since = Object.entries(record?.[rule as ClaxRule] ?? {}).filter(([s]) => s >= "2027");
  const live = since.reduce<[number, number]>(
    (t, [, r]) => [t[0] + r[0] + r[1], t[1] + r[3]],
    [0, 0],
  );
  return starsLive(id as TierRuleId, live[0] ? live : undefined);
}

/** The ★ picks on a college lacrosse game, under the score. */
export function ClaxBestBets({ game }: { game: ClaxGame }) {
  const file = useClaxModel().data;
  const picks = claxModelFor(game, file)?.picks ?? [];
  const record = file?.record;
  return (
    <GameBestBets
      bets={picks
        .filter((p) => p[5] !== "lean")
        .map((p, i) => ({
          key: `${p[0]}-${i}`,
          stars: claxStars(p[0], p[5], record),
          label: "Best bet",
          text: pickText(game, p),
          at: claxAt(game, p),
          why: RULES[p[0]]?.what ?? "",
          to: "/clax/model",
          result: p[4] === 1 ? "win" : p[4] === 0 ? "loss" : p[4] === 0.5 ? "push" : null,
          // the model was built after the 2026 season
          backtest: p[4] != null && game.date < "2027",
        }))}
    />
  );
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
      {v.every ? <EveryPicks game={game} every={v.every} /> : null}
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
                  <div className="text-xs text-mute">{RULES[p[0]]?.what}</div>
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
        <p className="px-4 py-3 text-sm text-mute">No ★ pick on this game.</p>
      )}
      <p className="border-t border-line/10 px-4 py-2 font-mono text-[10px] text-faint">
        ★★ picks made money at DraftKings&apos; prices in all four seasons since 2023, ★ picks in
        three of four; leans are tracked but weaker. Totals model: shots per game, shooting %,
        clears, turnovers and faceoff temperature against the posted total.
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
          graded with fits on earlier seasons only, so they start in 2024. Indoor games (the
          Syracuse dome, games moved indoors) don&apos;t count as cold. Upcoming games use the
          faceoff-hour forecast (up to 15 days out), so a cold pick can change as the forecast does;
          past games are graded on the measured weather.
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

function EveryPicks({ game, every }: { game: ClaxGame; every: ClaxEvery }) {
  const [margin, win, winR, ats, atsR, ou, ouR] = every;
  const name = (side: "home" | "away") => {
    const t = side === "home" ? game.home.team : game.away.team;
    return t.short || t.name;
  };
  const spread = game.odds?.spread;
  const line = spread == null ? null : ats === "home" ? spread : -spread;
  const cells: [string, string, number | null][] = [
    ["Winner", `${name(win)} by ${Math.abs(margin).toFixed(1)}`, winR],
    ["Spread", `${name(ats)}${line == null ? "" : ` ${line > 0 ? "+" : ""}${line}`}`, atsR],
    [
      "Total",
      `${ou === "over" ? "Over" : "Under"}${game.odds?.total == null ? "" : ` ${game.odds.total}`}`,
      ouR,
    ],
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
export function ClaxModelPulse({ season }: { season: number }) {
  const q = useClaxModel();
  const f = q.data;
  if (!f && q.isError) return <ModelPulseError onRetry={() => void q.refetch()} />;
  if (!f?.every) return null;
  const have = Object.keys(f.every.winner ?? {}).sort();
  const s = have.includes(String(season)) ? String(season) : have[have.length - 1];
  if (!s) return null;
  return (
    <ModelPulseCards
      season={s}
      winner={everyRecord(f, "winner", [s])}
      ou={everyRecord(f, "ou", [s])}
      ats={everyRecord(f, "ats", [s])}
      best={bestBetRecord(f, [s])}
      bestAll={bestBetRecord(f)}
    />
  );
}

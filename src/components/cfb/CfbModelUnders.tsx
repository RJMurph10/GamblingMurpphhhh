/** The projection model's own unders: tracked without a star until the posted ones prove it. */
import { useQuery } from "@tanstack/react-query";
import { AbbrLogo } from "@/components/shared/TeamText";
import { BookPrice } from "@/components/shared/BookLogo";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { getCfbModelUnders } from "@/lib/cfb/cfb.functions";
import { MODEL_BACKTEST, type TrackedUnder } from "@/lib/cfb/prop-unders";
import { modelNote } from "@/lib/shared/game-bets";

const price = (o: number | null) => (o == null ? "—" : o > 0 ? `+${o}` : `−${-o}`);
const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const tone = (u: number) => (u > 0 ? "text-win" : u < 0 ? "text-loss" : "text-mute");

function Row({ p }: { p: TrackedUnder }) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm">
          <span className="font-medium">{p.player}</span>
          <AbbrLogo league="cfb" abbr={p.team} className="size-4" />
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-mute">{modelNote(p.model)}</p>
      </div>
      <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
        <p>
          {p.market} u{p.first.line}
        </p>
        <p className="mt-0.5">
          {p.first.book ? (
            <BookPrice book={p.first.book} size={18}>
              {price(p.first.under)}
            </BookPrice>
          ) : (
            <span className="text-mute">{price(p.first.under)}</span>
          )}
        </p>
      </div>
    </li>
  );
}

export function CfbModelUnders() {
  const q = useQuery({
    queryKey: ["cfb-model-unders"],
    queryFn: () => getCfbModelUnders(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const f = q.data;
  if (!f) return null;
  const next = f.posted.filter((p) => Date.parse(p.date) > Date.now());
  const [w, l, , u] = f.live;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Projection model unders"
        aside={
          <span className="label-mono">
            Tracked · {w + l ? `${w}-${l} · ${units(u)}` : "none graded yet"}
          </span>
        }
      />
      {next.length ? (
        <ul className="divide-y divide-line/5 border-b border-line/10">
          {next.map((p) => (
            <Row key={`${p.id}-${p.player}-${p.market}`} p={p} />
          ))}
        </ul>
      ) : (
        <p className="border-b border-line/10 px-4 py-3 text-sm text-mute">
          No picks on the lines posted so far.
        </p>
      )}
      <p className="px-4 pt-3 text-sm text-mute">
        No star yet. The model projects each player from his role, recent form, the defense and the
        expected score, and takes the under when it sees a 15%+ return.
      </p>
      <table className="mt-2 w-full text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">Backtest</th>
            <th className="px-2 py-2 text-right font-normal">Record</th>
            <th className="px-2 py-2 text-right font-normal">Units</th>
            <th className="px-4 py-2 text-right font-normal">2026</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {MODEL_BACKTEST.map((b) => (
            <tr key={b.label}>
              <td className="px-4 py-2">{b.label}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[12px]">
                {b.record}
              </td>
              <td className={`px-2 py-2 text-right font-mono text-[12px] ${tone(b.units)}`}>
                {units(b.units)}
              </td>
              <td className={`px-4 py-2 text-right font-mono text-[12px] ${tone(b.last)}`}>
                {units(b.last)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 pb-3 pt-2 font-mono text-[10px] text-faint">
        Regular season. 2024 and 2025 had no prices, so they count at −114; 2026 is at real ones.
      </p>
    </Panel>
  );
}

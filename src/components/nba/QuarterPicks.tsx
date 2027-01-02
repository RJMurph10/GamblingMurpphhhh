/** NBA 1st-quarter player props: the tracked picks, and whether betting early beats waiting. */
import { useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { BookPrice } from "@/components/shared/BookLogo";
import { AbbrLogo } from "@/components/shared/TeamText";
import {
  quarterBet,
  quarterTotal,
  useNbaQuarters,
  type NbaQuarterPick,
} from "@/lib/nba/quarter-model";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const record = ([w, l, u]: [number, number, number]) =>
  w + l ? `${w}-${l} · ${units(u)}` : "No results yet";

function Pick({ p, now }: { p: NbaQuarterPick; now: number }) {
  const tone =
    p.result === "win"
      ? "text-win"
      : p.result === "loss"
        ? "text-loss"
        : p.result === "void"
          ? "text-void"
          : "text-foreground";
  const status =
    p.result === "void"
      ? "Void"
      : p.got !== undefined
        ? `Finished with ${p.got}`
        : Date.parse(p.commence) <= now
          ? "Waiting on the stats"
          : `${Math.round(p.chance * 100)}% chance`;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <AbbrLogo league="nba" abbr={p.team} className="size-6" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{p.name}</p>
        <p className="text-[11px] text-mute">1st quarter {p.stat.toLowerCase()}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-sm ${tone}`}>
          {quarterBet(p)}{" "}
          <span className="font-mono text-[11px] text-mute">
            <BookPrice book={p.book}>{odds(p.price)}</BookPrice>
          </span>
        </p>
        <p className="font-mono text-[10px] text-faint">{status}</p>
      </div>
    </li>
  );
}

export function NbaQuarterPicks() {
  const { data } = useNbaQuarters();
  const [all, setAll] = useState(false);
  if (!data) return null;
  const now = Date.now();
  const open = data.picks
    .filter((p) => !p.result)
    .sort((a, b) => a.commence.localeCompare(b.commence) || b.edge - a.edge);
  const graded = data.picks
    .filter((p) => p.result)
    .sort((a, b) => b.commence.localeCompare(a.commence));
  const shown = all ? open : open.slice(0, 8);
  const first = quarterTotal(data, "first");
  const last = quarterTotal(data, "last");
  return (
    <Panel padded={false}>
      <PanelHeader
        title="1st-quarter props"
        aside={<span className="label-mono">Tracked: {record(first)}</span>}
      />
      {open.length ? (
        <ul className="divide-y divide-line/5">
          {shown.map((p) => (
            <Pick key={`${p.game}-${p.id}-${p.stat}`} p={p} now={now} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">No open picks right now.</p>
      )}
      {open.length > 8 ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="w-full border-t border-line/10 py-3 text-sm text-mute hover:text-foreground"
        >
          {all ? "Show fewer" : `Show all ${open.length}`}
        </button>
      ) : null}
      <dl className="grid grid-cols-2 divide-x divide-line/10 border-t border-line/10 text-center">
        {(
          [
            ["Bet early", first],
            ["Bet at tip-off", last],
          ] as const
        ).map(([name, r]) => (
          <div key={name} className="px-2 py-3">
            <dt className="label-mono">{name}</dt>
            <dd className="mt-1 font-mono text-xs">{record(r)}</dd>
          </div>
        ))}
      </dl>
      {graded.length ? (
        <>
          <p className="label-mono border-t border-line/10 px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {graded.slice(0, 10).map((p) => (
              <Pick key={`${p.game}-${p.id}-${p.stat}`} p={p} now={now} />
            ))}
          </ul>
        </>
      ) : null}
      <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
        Our chance of each 1st-quarter number, learned from every game since 2022-23. Backtests at
        opening prices: over/unders 349-272 (+10%) last season, and &ldquo;X or more&rdquo; bets
        284-299 (+9%, mostly at plus prices) this season. At the last price before tip-off both
        broke even or lost, so the early price is the edge. Two part seasons only, so it&apos;s
        tracked, not a ★.
      </p>
    </Panel>
  );
}

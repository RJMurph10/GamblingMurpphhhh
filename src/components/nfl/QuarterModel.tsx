/**
 * NFL player yards by quarter: our number for every quarter beside the full-game line, and the picks where a
 * saved price beats it. On a game's Props tab (that game) and the NFL Props page (every game to come, and results).
 */
import { useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { BookPrice } from "@/components/shared/BookLogo";
import { AbbrLogo } from "@/components/shared/TeamText";
import {
  nflSeasonOf,
  PART_NAME,
  quarterGame,
  STAT_NAME,
  useQuarterModel,
  type QuarterFile,
  type QuarterPick,
  type QuarterPlayer,
  type QuarterStat,
} from "@/lib/nfl/quarter-model";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
/** nflverse's team codes that differ from the site's. */
const abbr = (t: string) => ({ LA: "LAR", WAS: "WSH" })[t] ?? t;

const GROUPS: { key: string; label: string; stat: QuarterStat }[] = [
  { key: "pass", label: "Passing", stat: "py" },
  { key: "rush", label: "Rushing", stat: "ry" },
  { key: "rec", label: "Receiving", stat: "cy" },
];

function recordText(file: QuarterFile | null | undefined) {
  const [w, l, p, u] = file?.record ?? [0, 0, 0, 0];
  return w + l + p ? `${w}-${l}${p ? `-${p}` : ""} · ${units(u)}` : "No results yet";
}

function Pick({ p }: { p: QuarterPick }) {
  const tone =
    p.result === "win"
      ? "text-win"
      : p.result === "loss"
        ? "text-loss"
        : p.result === "void"
          ? "text-void"
          : "text-foreground";
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <AbbrLogo league="nfl" abbr={abbr(p.team)} className="size-6" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{p.name}</p>
        <p className="text-[11px] text-mute">
          {PART_NAME[p.part]} {STAT_NAME[p.stat]}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-sm ${tone}`}>
          {p.side === "over" ? "Over" : "Under"} {p.line}{" "}
          <span className="font-mono text-[11px] text-mute">
            <BookPrice book={p.book}>{odds(p.price)}</BookPrice>
          </span>
        </p>
        <p className="font-mono text-[10px] text-faint">
          {p.result === "void"
            ? "Void"
            : p.got !== undefined
              ? `Finished with ${p.got}`
              : `${Math.round(p.chance * 100)}% chance`}
        </p>
      </div>
    </li>
  );
}

function Estimates({ players }: { players: QuarterPlayer[] }) {
  const [tab, setTab] = useState("pass");
  const group = GROUPS.find((g) => g.key === tab)!;
  const rows = players
    .filter((p) => p.stats[group.stat])
    .sort((a, b) => b.stats[group.stat]![0]! - a.stats[group.stat]![0]!);
  return (
    <div className="border-t border-line/10">
      <div role="tablist" aria-label="Stat" className="flex gap-1 px-3 pt-3">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            type="button"
            role="tab"
            aria-selected={g.key === tab}
            onClick={() => setTab(g.key)}
            className={`min-h-9 flex-1 rounded-md text-xs font-semibold ${
              g.key === tab ? "bg-acc text-black" : "bg-line/5 text-mute"
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <table className="mt-2 w-full">
        <thead>
          <tr className="text-right font-mono text-[10px] uppercase text-faint">
            <th className="px-4 py-1.5 text-left font-normal">Yards</th>
            <th className="px-1 py-1.5 font-normal">Q1</th>
            <th className="px-1 py-1.5 font-normal">Q2</th>
            <th className="px-1 py-1.5 font-normal">Q3</th>
            <th className="px-1 py-1.5 font-normal">Q4</th>
            <th className="px-1 py-1.5 font-normal">1H</th>
            <th className="py-1.5 pl-1 pr-4 font-normal">Line</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map((p) => {
            const [line, q1, q2, q3, q4, h1] = p.stats[group.stat]!;
            return (
              <tr key={p.id} className="text-right font-mono text-xs tabular-nums">
                <td className="max-w-0 py-1.5 pl-4 text-left font-sans">
                  <span className="flex items-center gap-1.5">
                    <AbbrLogo league="nfl" abbr={abbr(p.team)} className="size-4" />
                    <span className="truncate">{p.name}</span>
                  </span>
                </td>
                {[q1, q2, q3, q4, h1].map((v, i) => (
                  <td key={i} className={`w-9 px-1 py-1.5 ${v! < 0.5 ? "text-faint" : ""}`}>
                    {Math.round(v!)}
                  </td>
                ))}
                <td className="w-14 py-1.5 pl-1 pr-4 text-mute">{line}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length ? null : (
        <p className="px-4 pb-3 text-sm text-faint">No full-game lines posted yet.</p>
      )}
      <p className="px-4 pb-3 pt-2 text-[11px] text-mute">
        He goes over our number about half the time. 0 means he most likely gets none that quarter.
        Quarters don&apos;t add up to the game line, because big plays pull the full game up.
      </p>
    </div>
  );
}

function About() {
  return (
    <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
      Starts from the player&apos;s full-game line and learns how yards really fall by quarter from
      every game since 2014. A pick needs our chance, averaged with the sportsbook&apos;s, to beat
      the price by 2%: one a player, at +120 or shorter, at the first price we saw. Backtest:
      198-136 (+12%) in 2025, and 105-58 (+21%) in 2026 games the model hadn&apos;t seen. Two
      seasons only, so it&apos;s tracked, not a ★.
    </p>
  );
}

/** One game: its picks and every player's quarters. */
export function GameQuarters({ away, home, when }: { away: string; home: string; when: string }) {
  const { data } = useQuarterModel(nflSeasonOf(new Date(when || Date.now())));
  const game = quarterGame(data, away, home, when);
  if (!game) return null;
  const picks = data!.picks.filter((p) => p.game === game.id);
  return (
    <Panel padded={false} className="mt-6">
      <PanelHeader
        title="Quarter by quarter"
        aside={<span className="label-mono">Tracked: {recordText(data)}</span>}
      />
      {picks.length ? (
        <ul className="divide-y divide-line/5">
          {picks.map((p) => (
            <Pick key={p.id} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">No price beats our numbers in this game.</p>
      )}
      <Estimates players={game.players} />
      <About />
    </Panel>
  );
}

/** Every game: the open picks, then results. */
export function QuarterPicks() {
  const { data } = useQuarterModel(nflSeasonOf());
  const [all, setAll] = useState(false);
  if (!data) return null;
  const now = Date.now();
  const open = data.picks
    .filter((p) => !p.result && Date.parse(p.commence) > now)
    .sort((a, b) => a.commence.localeCompare(b.commence) || b.edge - a.edge);
  const graded = data.picks
    .filter((p) => p.result)
    .sort((a, b) => b.commence.localeCompare(a.commence));
  const shown = all ? open : open.slice(0, 8);
  return (
    <Panel padded={false} className="mt-6">
      <PanelHeader
        title="Quarter picks"
        aside={<span className="label-mono">Tracked: {recordText(data)}</span>}
      />
      {open.length ? (
        <ul className="divide-y divide-line/5">
          {shown.map((p) => (
            <Pick key={`${p.game}-${p.id}`} p={p} />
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
      {graded.length ? (
        <>
          <p className="label-mono border-t border-line/10 px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {graded.slice(0, 10).map((p) => (
              <Pick key={`${p.game}-${p.id}`} p={p} />
            ))}
          </ul>
        </>
      ) : null}
      <About />
    </Panel>
  );
}

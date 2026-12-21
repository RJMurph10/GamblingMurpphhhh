/**
 * An NFL skill player's prop record (owner, Dec 21): like the team pages' moneyline / spread / total
 * boxes, one box per prop market with the over-under record on the saved lines and the units betting
 * 1 unit on the over and on the under every game at the saved prices; then touchdowns (anytime as a hit
 * rate — no anytime prices are saved — and first TD, last TD and 2+ TDs at their prices). Season dropdown
 * like every player page. Data: props-site nfl/player-props/<season>.json
 * (scripts/nfl/build-player-props.mjs, rebuilt daily with the prop history).
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";

const RAW =
  "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/nfl/player-props";
const SEASONS = ["2026", "2025", "2024", "2023", "2022"];

/** [overW, overL, push, overUnits, underUnits, avgLine] */
type MarketRec = [number, number, number, number, number, number];
interface PlayerProps {
  name: string;
  team: string;
  m: Record<string, MarketRec>;
  td?: {
    games: number;
    any: number;
    first: [number, number, number];
    last: [number, number, number];
    two: [number, number, number];
  };
}

/** Same key as the build script: lower case letters, no Jr./III. */
export const propNameKey = (n: string) =>
  n
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "")
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The markets in the order a player's position cares about them. */
const ORDER: Record<string, string[]> = {
  QB: [
    "Pass yds",
    "Pass TDs",
    "Completions",
    "Pass att",
    "Interceptions",
    "Pass+Rush yds",
    "Rush yds",
    "Carries",
    "Longest rush",
  ],
  RB: [
    "Rush yds",
    "Carries",
    "Rush+Rec yds",
    "Receptions",
    "Rec yds",
    "Longest rush",
    "Longest rec",
  ],
  WR: ["Rec yds", "Receptions", "Longest rec", "Rush+Rec yds", "Rush yds"],
};
ORDER.TE = ORDER.WR;
ORDER.FB = ORDER.RB;

const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const tone = (u: number) => (u > 0.05 ? "text-win" : u < -0.05 ? "text-loss" : "text-faint");
const roi = (u: number, n: number) =>
  n ? `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(Math.round((100 * u) / n))}%` : "";

function Tile({
  label,
  value,
  lines,
  note,
  best,
}: {
  label: string;
  value: string;
  lines: { text: string; u: number }[];
  note?: string;
  best?: boolean;
}) {
  return (
    <Panel className={`!p-3 sm:!p-4 ${best ? "ring-1 ring-win/50" : ""}`}>
      <p className="label-mono truncate">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      {lines.map((l) => (
        <p
          key={l.text}
          className={`mt-1 whitespace-nowrap font-mono text-[9px] leading-tight sm:text-[10px] ${tone(l.u)}`}
        >
          {l.text}
        </p>
      ))}
      {note ? (
        <p className="mt-1 truncate font-mono text-[9px] uppercase tracking-wider text-faint">
          {note}
        </p>
      ) : null}
    </Panel>
  );
}

export function PlayerPropRecord({ name, position }: { name: string; position?: string }) {
  const [season, setSeason] = useState(SEASONS[0]);
  const q = useQuery({
    queryKey: ["nfl-player-props", season],
    queryFn: async () => {
      const r = await fetch(`${RAW}/${season}.json`);
      if (!r.ok) return null;
      return (await r.json()) as { players: Record<string, PlayerProps> };
    },
    staleTime: 30 * 60_000,
  });
  const p = q.data?.players[propNameKey(name)];
  const pos = String(position ?? "").toUpperCase();
  const markets = useMemo(() => {
    if (!p) return [];
    const order = ORDER[pos] ?? ORDER.WR;
    return Object.keys(p.m).sort(
      (a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b),
    );
  }, [p, pos]);
  const best = useMemo(() => {
    let top: { market: string; side: string; u: number } | null = null;
    for (const k of markets) {
      const r = p!.m[k];
      for (const [side, u] of [
        ["over", r[3]],
        ["under", r[4]],
      ] as const)
        if (!top || u > top.u) top = { market: k, side, u };
    }
    return top && top.u > 0 ? top : null;
  }, [markets, p]);

  return (
    <Panel padded={false}>
      <PanelHeader
        title="Props · profitable?"
        aside={<span className="label-mono">1 unit each, every game</span>}
      />
      <div className="px-4 pb-4">
        <SeasonSelect
          value={season}
          onChange={setSeason}
          options={SEASONS.map((s) => ({ value: s, label: `${s} Season` }))}
        />
        {!p ? (
          <p className="py-6 text-center font-mono text-[11px] uppercase tracking-wider text-faint">
            {q.isLoading ? "Loading prop lines…" : `No ${season} prop lines saved for ${name}.`}
          </p>
        ) : (
          <>
            {best ? (
              <p className="mb-3 font-mono text-[11px] text-mute">
                Best: the <span className="text-win">{best.side}</span> on{" "}
                {best.market.toLowerCase()} ({units(best.u)}).
              </p>
            ) : null}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {markets.map((k) => {
                const r = p.m[k];
                const n = r[0] + r[1] + r[2];
                return (
                  <Tile
                    key={k}
                    label={k}
                    value={`${r[0]}-${r[1]}${r[2] ? `-${r[2]}` : ""}`}
                    lines={[
                      { text: `Over ${units(r[3])} (${roi(r[3], n)})`, u: r[3] },
                      { text: `Under ${units(r[4])} (${roi(r[4], n)})`, u: r[4] },
                    ]}
                    note={`avg line ${r[5]}`}
                    best={best?.market === k}
                  />
                );
              })}
              {p.td ? (
                <>
                  <Tile
                    label="Anytime TD"
                    value={`${p.td.any}/${p.td.games}`}
                    lines={[]}
                    note={`${Math.round((100 * p.td.any) / (p.td.games || 1))}% of games · no prices saved`}
                  />
                  {(
                    [
                      ["First TD", p.td.first],
                      ["Last TD", p.td.last],
                      ["2+ TDs", p.td.two],
                    ] as const
                  )
                    .filter(([, t]) => t[1] > 0)
                    .map(([label, t]) => (
                      <Tile
                        key={label}
                        label={label}
                        value={`${t[0]}-${t[1] - t[0]}`}
                        lines={[{ text: `Yes ${units(t[2])} (${roi(t[2], t[1])})`, u: t[2] }]}
                        note="at the saved odds"
                      />
                    ))}
                </>
              ) : null}
            </div>
            <p className="mt-3 font-mono text-[10px] text-faint">
              Record = over-under on the saved line (pushes last). Units bet 1 every game at the
              saved price (−110 when none was saved). Touchdown odds from the TD history.
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}

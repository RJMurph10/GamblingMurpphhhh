/**
 * An NFL skill player's prop record (owner, Dec 21): like the team pages' moneyline / spread / total
 * boxes, one box per prop market with the over-under record on the saved lines and the units betting
 * 1 unit on the over and on the under every game at the saved prices; then touchdowns (anytime as a hit
 * rate — no anytime prices are saved — and first TD, last TD and 2+ TDs at their prices). Season dropdown
 * like every player page. Data: props-site nfl/player-props/<season>.json
 * (scripts/nfl/build-player-props.mjs, rebuilt daily with the prop history). Tapping a box ranks every
 * player that season by units on it, like the team pages' rankings.
 */
import { AbbrLogo } from "@/components/shared/TeamText";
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
  open,
  onOpen,
}: {
  label: string;
  value: string;
  lines: { text: string; u: number }[];
  note?: string;
  best?: boolean;
  open?: boolean;
  onOpen?: () => void;
}) {
  return (
    <button type="button" aria-expanded={open} onClick={onOpen} className="text-left">
      <Panel
        className={`!p-3 transition-shadow hover:glow sm:!p-4 ${best ? "ring-1 ring-win/50" : ""} ${open ? "glow" : ""}`}
      >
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
    </button>
  );
}

type TdKey = "first" | "last" | "two" | "any";

/**
 * Every player with that prop this season, ranked by units (most to least): over or under for a yardage
 * or count market, the yes bet for first / last / 2+ TDs, the hit rate for anytime TDs. Like the team
 * pages' rankings; this player is highlighted.
 */
function PropRanking({
  players,
  market,
  current,
}: {
  players: Record<string, PlayerProps>;
  market: string;
  current: string;
}) {
  const td = market.startsWith("td:") ? (market.slice(3) as TdKey) : null;
  const [side, setSide] = useState<"over" | "under">("over");
  const [min, setMin] = useState(5);
  const rows = useMemo(() => {
    const out: { key: string; name: string; team: string; rec: string; v: number; text: string }[] =
      [];
    for (const [key, p] of Object.entries(players)) {
      if (td) {
        if (!p.td) continue;
        if (td === "any") {
          if (p.td.games < min) continue;
          const rate = p.td.any / p.td.games;
          out.push({
            key,
            name: p.name,
            team: p.team,
            rec: `${p.td.any}/${p.td.games}`,
            v: rate,
            text: `${Math.round(100 * rate)}%`,
          });
        } else {
          const t = p.td[td];
          if (t[1] < min) continue;
          out.push({
            key,
            name: p.name,
            team: p.team,
            rec: `${t[0]}-${t[1] - t[0]}`,
            v: t[2],
            text: units(t[2]),
          });
        }
        continue;
      }
      const r = p.m[market];
      if (!r || r[0] + r[1] + r[2] < min) continue;
      const u = side === "over" ? r[3] : r[4];
      const rec = side === "over" ? `${r[0]}-${r[1]}` : `${r[1]}-${r[0]}`;
      out.push({
        key,
        name: p.name,
        team: p.team,
        rec: `${rec}${r[2] ? `-${r[2]}` : ""}`,
        v: u,
        text: units(u),
      });
    }
    return out.sort((a, b) => b.v - a.v);
  }, [players, market, td, side, min]);
  const label = td
    ? { first: "First TD", last: "Last TD", two: "2+ TDs", any: "Anytime TD" }[td]
    : market;
  const at = rows.findIndex((r) => r.key === current);
  return (
    <Panel padded={false} className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/10 px-4 py-3">
        <p className="font-disp text-base font-semibold uppercase tracking-tight">
          {label} ranking
          {at >= 0 ? (
            <span className="ml-2 font-mono text-[10px] font-normal normal-case text-acc">
              #{at + 1} of {rows.length}
            </span>
          ) : null}
        </p>
        <div className="flex gap-1 font-mono text-[10px] uppercase">
          {!td
            ? (["over", "under"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSide(k)}
                  className={`rounded px-2 py-1 ${side === k ? "bg-acc/15 text-acc" : "text-mute"}`}
                >
                  {k}
                </button>
              ))
            : null}
          {[1, 5, 10].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMin(m)}
              className={`rounded px-2 py-1 ${min === m ? "bg-acc/15 text-acc" : "text-mute"}`}
            >
              {m}+ g
            </button>
          ))}
        </div>
      </div>
      {rows.length ? (
        <ol className="max-h-[28rem] divide-y divide-line/5 overflow-y-auto">
          {rows.map((r, i) => (
            <li
              key={r.key}
              className={`flex items-center gap-3 px-4 py-2 text-sm ${r.key === current ? "bg-acc/10" : ""}`}
            >
              <span className="w-7 shrink-0 text-right font-mono text-xs tabular-nums text-faint">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {r.name} <AbbrLogo league="nfl" abbr={r.team} className="size-4" />
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-mute">{r.rec}</span>
              <span
                className={`w-16 shrink-0 text-right font-mono text-xs font-semibold tabular-nums ${td === "any" ? "" : tone(r.v)}`}
              >
                {r.text}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">
          No players with {min}+ games.
        </p>
      )}
    </Panel>
  );
}

export function PlayerPropRecord({ name, position }: { name: string; position?: string }) {
  const [season, setSeason] = useState(SEASONS[0]);
  // the box tapped: its ranking of every player this season opens below the boxes
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));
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
                    open={open === k}
                    onOpen={() => toggle(k)}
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
                    open={open === "td:any"}
                    onOpen={() => toggle("td:any")}
                  />
                  {(
                    [
                      ["First TD", "first", p.td.first],
                      ["Last TD", "last", p.td.last],
                      ["2+ TDs", "two", p.td.two],
                    ] as const
                  )
                    .filter(([, , t]) => t[1] > 0)
                    .map(([label, key, t]) => (
                      <Tile
                        key={label}
                        label={label}
                        value={`${t[0]}-${t[1] - t[0]}`}
                        lines={[{ text: `Yes ${units(t[2])} (${roi(t[2], t[1])})`, u: t[2] }]}
                        note="at the saved odds"
                        open={open === `td:${key}`}
                        onOpen={() => toggle(`td:${key}`)}
                      />
                    ))}
                </>
              ) : null}
            </div>
            {open && q.data ? (
              <PropRanking players={q.data.players} market={open} current={propNameKey(name)} />
            ) : null}
            <p className="mt-3 font-mono text-[10px] text-faint">
              Tap a box to rank every player on it. Record = over-under on the saved line (pushes
              last). Units bet 1 every game at the saved price (−110 when none was saved). Touchdown
              odds from the TD history.
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}

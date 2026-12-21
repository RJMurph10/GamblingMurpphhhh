/**
 * Every WNBA player's season, laid out like the PLL's Players page: tap a column to sort, a player for her
 * page and game log. Per-game regular-season averages from the box scores (useWnbaPlayerAverages).
 */
import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { WnbaLogo } from "@/components/wnba/WnbaBits";
import type { WnbaPlayerAvg } from "@/lib/wnba/wnba";
import { useWnbaPlayerAverages } from "@/lib/wnba/use-wnba";

export const Route = createFileRoute("/wnba/players/")({
  head: () => ({ meta: [{ title: "Players — GamblingWNBA" }] }),
  component: WnbaPlayersPage,
});

type SortKey = "pts" | "reb" | "ast" | "stl" | "blk" | "min" | "fgPct" | "fg3Pct";
const COLS: [SortKey, string][] = [
  ["pts", "Pts"],
  ["reb", "Reb"],
  ["ast", "Ast"],
  ["stl", "Stl"],
  ["blk", "Blk"],
  ["min", "Min"],
  ["fgPct", "FG%"],
  ["fg3Pct", "3P%"],
];
const fmt = (k: SortKey, p: WnbaPlayerAvg) => {
  const v = p[k];
  if (v == null) return "—";
  return k === "fgPct" || k === "fg3Pct" ? `${(v * 100).toFixed(1)}%` : v.toFixed(1);
};

/** The WNBA season shown: this year's once May comes, else last year's. */
const latestSeason = (now = new Date()) =>
  now.getUTCMonth() >= 4 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

function WnbaPlayersPage() {
  const latest = latestSeason();
  const [season, setSeason] = useState(latest);
  const q = useWnbaPlayerAverages(season);
  const [sort, setSort] = useState<SortKey>("pts");
  const rows = useMemo(
    () =>
      [...(q.data ?? [])]
        // the leaders' lists need a real sample: 10+ games
        .filter((p) => p.gp >= 10)
        .sort((a, b) => ((b[sort] as number) ?? -1) - ((a[sort] as number) ?? -1) || b.pts - a.pts),
    [q.data, sort],
  );
  return (
    <>
      <PageTitle eyebrow={`WNBA · ${season}`} title="Players" />
      <SeasonSelect
        value={String(season)}
        onChange={(v) => setSeason(Number(v))}
        options={Array.from({ length: 6 }, (_, i) => latest - i).map((y) => ({
          value: String(y),
          label: `${y} Season`,
        }))}
      />
      <p className="mb-4 font-mono text-[11px] text-mute">
        Per-game regular-season averages (10+ games). Tap a column to sort, a player for her game
        log.
      </p>
      <Panel padded={false}>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-right font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2 text-left font-normal">Player</th>
                  <th className="px-2 py-2 text-left font-normal">Pos</th>
                  <th className="px-2 py-2 font-normal">GP</th>
                  {COLS.map(([k, label]) => (
                    <th key={k} className="px-2 py-2 font-normal last:pr-4">
                      <button
                        type="button"
                        onClick={() => setSort(k)}
                        className={`uppercase ${sort === k ? "text-acc" : "hover:text-foreground"}`}
                      >
                        {label}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {rows.map((p) => (
                  <tr key={`${p.id}-${p.teamId}`} className="text-right hover:bg-line/5">
                    <td className="px-4 py-1.5 text-left">
                      <Link
                        to="/wnba/players/$playerId"
                        params={{ playerId: p.id }}
                        className="inline-flex items-center gap-2 font-semibold hover:text-acc"
                      >
                        <WnbaLogo
                          team={{ id: p.teamId, abbr: p.teamAbbr, logo: "", name: p.teamAbbr }}
                          className="size-5"
                        />
                        {p.name}
                      </Link>
                    </td>
                    <td className="px-2 py-1.5 text-left font-mono text-xs text-mute">
                      {p.position}
                    </td>
                    <td className="px-2 py-1.5 font-mono tabular-nums text-mute">{p.gp}</td>
                    {COLS.map(([k]) => (
                      <td
                        key={k}
                        className={`px-2 py-1.5 font-mono tabular-nums last:pr-4 ${sort === k ? "font-semibold" : ""}`}
                      >
                        {fmt(k, p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center font-mono text-xs text-mute">
            {q.isLoading ? "Loading players…" : "No player stats for this season."}
          </p>
        )}
      </Panel>
    </>
  );
}

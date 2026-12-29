/** The shot-quality model's win chance and expected goals for the next games, beside the price and the total. */
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { NhlLogo } from "@/components/nhl/NhlBits";
import { canonAbbr, etDayKey, type NhlGame } from "@/lib/nhl/nhl";
import { noVigProb } from "@/lib/nhl/nhl-model";
import { getShotModel, type ShotForecast } from "@/lib/nhl/nhl-shot-model.functions";

const keyOf = (day: string, away: string, home: string) =>
  `${day}|${canonAbbr(away)}|${canonAbbr(home)}`;
const pct = (p: number) => `${Math.round(100 * p)}%`;

/** Games still to play with a forecast, soonest first. */
export function forecastRows(games: NhlGame[], forecasts: ShotForecast[]) {
  const by = new Map(forecasts.map((f) => [keyOf(f.day, f.away, f.home), f]));
  return games
    .filter((g) => g.status === "scheduled")
    .flatMap((g) => {
      const f = by.get(keyOf(etDayKey(g.date), g.away.team.abbr, g.home.team.abbr));
      if (!f) return [];
      const o = g.odds;
      const home = f.win >= 0.5;
      const price =
        o?.mlHome != null && o.mlAway != null
          ? home
            ? noVigProb(o.mlHome, o.mlAway)
            : 1 - noVigProb(o.mlHome, o.mlAway)
          : null;
      return [{ g, f, home, win: home ? f.win : 1 - f.win, price, total: o?.total ?? null }];
    })
    .sort((a, b) => a.g.date.localeCompare(b.g.date))
    .slice(0, 14);
}

export function NhlShotForecast({ games }: { games: NhlGame[] }) {
  const q = useQuery({
    queryKey: ["nhl-shot-model"],
    queryFn: () => getShotModel(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const rows = forecastRows(games, q.data?.games ?? []);
  if (!rows.length) return null;
  return (
    <Panel padded={false}>
      <PanelHeader title="Shot model: next games" />
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line/10 font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 text-left font-normal">Game</th>
            <th className="px-2 py-2 text-right font-normal">Win</th>
            <th className="px-2 py-2 text-right font-normal">Price</th>
            <th className="px-2 py-2 text-right font-normal">Goals</th>
            <th className="px-4 py-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5 font-mono tabular-nums">
          {rows.map(({ g, f, home, win, price, total }) => (
            <tr key={g.id}>
              <td className="px-4 py-2">
                <span className="flex items-center gap-1.5">
                  <NhlLogo team={g.away.team} className={`size-5 ${home ? "opacity-40" : ""}`} />
                  <span className="text-[10px] text-faint">@</span>
                  <NhlLogo team={g.home.team} className={`size-5 ${home ? "" : "opacity-40"}`} />
                </span>
              </td>
              <td className="px-2 py-2 text-right font-semibold">{pct(win)}</td>
              <td className="px-2 py-2 text-right text-mute">
                {price === null ? "—" : pct(price)}
              </td>
              <td className="px-2 py-2 text-right font-semibold">{f.goals.toFixed(1)}</td>
              <td className="px-4 py-2 text-right text-mute">{total ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-3 text-xs leading-relaxed text-faint">
        Win is the brighter team&apos;s chance; Price is what its moneyline says. Built from every
        shot since 2010 (location, goalie, who was on the ice), through {q.data?.through}. A gap
        isn&apos;t a bet by itself: the tracked picks also need the older model to agree. Shot data:
        sportsdataverse / fastRhockey, CC BY 4.0.
      </p>
    </Panel>
  );
}

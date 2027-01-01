/** College football favorites of 35+: the 1st-half spread and the favorite's team total over. */
import { BookedPrice } from "@/components/shared/WhereToBet";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { TeamIcon } from "@/components/shared/TeamText";
import { registeredCollegeTeams } from "@/data/shared/teams";
import {
  BIG_FAVORITE_BETS,
  bigFavoriteBet,
  bigFavoriteTeam,
  useBigFavorites,
  type BigFavoriteKind,
  type BigFavoritePick,
} from "@/lib/cfb/big-favorites";
import { starsOf } from "@/lib/shared/star-tiers";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
const tone = (u: number) => (u > 0 ? "text-win" : u < 0 ? "text-loss" : "text-mute");
const day = (iso: string) =>
  new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

function Pick({ p }: { p: BigFavoritePick }) {
  const team = bigFavoriteTeam(p.team, registeredCollegeTeams());
  const color =
    p.result === "win" ? "text-win" : p.result === "loss" ? "text-loss" : "text-foreground";
  const score = p.score
    ? p.kind === "half"
      ? `Half: ${p.score.join("-")}`
      : `Scored ${p.score[0]}`
    : null;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      {team ? <TeamIcon team={team} className="size-6" /> : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{team?.city ?? p.team}</p>
        <p className="text-[11px] text-mute" suppressHydrationWarning>
          {String(p.spread).replace("-", "−")} favorite · {day(p.date)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`text-sm ${color}`}>
          {bigFavoriteBet(p)}{" "}
          <span className="font-mono text-[11px] text-mute">
            <BookedPrice books="DraftKings" price={p.price} />
          </span>
        </p>
        {score ? <p className="font-mono text-[10px] text-faint">{score}</p> : null}
      </div>
    </li>
  );
}

export function CfbBigFavorites() {
  const { data } = useBigFavorites();
  if (!data) return null;
  const kinds = Object.keys(BIG_FAVORITE_BETS) as BigFavoriteKind[];
  const seasons = [...new Set(kinds.flatMap((k) => Object.keys(data.record[k] ?? {})))].sort();
  const open = data.picks.filter((p) => !p.result);
  const live = data.picks.filter((p) => p.result && !p.backtest).reverse();
  const total = (k: BigFavoriteKind) =>
    seasons.reduce(
      ([w, l, u], s) => {
        const r = data.record[k]?.[s] ?? [0, 0, 0, 0];
        return [w + r[0], l + r[1], u + r[3]] as [number, number, number];
      },
      [0, 0, 0] as [number, number, number],
    );
  return (
    <Panel padded={false}>
      <PanelHeader title="Favorites of 35+" />
      {open.length ? (
        <ul className="divide-y divide-line/5">
          {open.map((p) => (
            <Pick key={`${p.game}-${p.kind}`} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-mute">
          No games right now. These come up mostly in September.
        </p>
      )}
      <div className="overflow-x-auto border-t border-line/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">Bet</th>
              {seasons.map((s) => (
                <th key={s} className="px-2 py-2 text-right font-normal">
                  {s}
                </th>
              ))}
              <th className="px-4 py-2 text-right font-normal">All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {kinds.map((k) => {
              const [w, l, u] = total(k);
              const stars = starsOf(BIG_FAVORITE_BETS[k].rule);
              return (
                <tr key={k}>
                  <td className="px-4 py-2 text-[13px] leading-snug">
                    {stars ? (
                      <span className="mr-1 font-mono text-acc">{"★".repeat(stars)}</span>
                    ) : null}
                    {BIG_FAVORITE_BETS[k].name}
                  </td>
                  {seasons.map((s) => {
                    const r = data.record[k]?.[s];
                    return (
                      <td key={s} className="px-2 py-2 text-right font-mono text-[11px]">
                        {r ? (
                          <>
                            {r[0]}-{r[1]}
                            <span className={`block ${tone(r[3])}`}>{units(r[3])}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2 text-right font-mono text-[11px]">
                    {w}-{l}
                    <span className={`block ${tone(u)}`}>{units(u)}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {live.length ? (
        <>
          <p className="label-mono border-t border-line/10 px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {live.slice(0, 10).map((p) => (
              <Pick key={`${p.game}-${p.kind}`} p={p} />
            ))}
          </ul>
        </>
      ) : null}
      <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
        When DraftKings has a team favored by 35 or more: lay the 1st-half spread, and take that
        team&apos;s total over. 2024 to 2026 are a backtest at DraftKings&apos; prices. ★ at most
        for now: with estimated lines, 2023 lost a little, and favorites this big covered less than
        half the time before 2021. The two bets often win and lose together. Team totals of 46 or
        lower have been the strongest: 28-11, against 73-53 above that.
      </p>
    </Panel>
  );
}

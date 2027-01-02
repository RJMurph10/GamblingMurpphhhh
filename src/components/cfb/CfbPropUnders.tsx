/** The ★★ college prop unders: what's posted for the coming games, the record and the latest results. */
import { AbbrLogo, MatchupText } from "@/components/shared/TeamText";
import { cfbPropStars, modelNote } from "@/lib/shared/game-bets";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { BookPrice } from "@/components/shared/BookLogo";
import { getCfbPropUnders } from "@/lib/cfb/cfb.functions";
import { backing, type PostedUnder, type UndersRecord } from "@/lib/cfb/prop-unders";

const price = (o: number | null) => (o == null ? "—" : o > 0 ? `+${o}` : `−${-o}`);
const rec = ([w, l, p]: UndersRecord) => `${w}-${l}${p ? `-${p}` : ""}`;
const units = (u: number) => `${u > 0 ? "+" : u < 0 ? "−" : ""}${Math.abs(u).toFixed(2)}u`;
const tone = (r: string | null | undefined) =>
  r === "win" ? "text-win" : r === "loss" ? "text-loss" : "text-mute";

function Upcoming({ p }: { p: PostedUnder }) {
  const moved = p.line !== p.first.line || p.under !== p.first.under;
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm">
          <span className="mr-1 font-mono text-acc">
            {"★".repeat(cfbPropStars(p.market, { avg: p.avg, line: p.first.line, when: p.date }))}
          </span>
          <span className="font-medium">{p.player}</span>
          <AbbrLogo league="cfb" abbr={p.team} className="ml-2 size-4" />
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-faint" suppressHydrationWarning>
          <MatchupText league="cfb" text={p.game} className="size-4" /> ·{" "}
          {new Date(p.date).toLocaleString([], {
            weekday: "short",
            hour: "numeric",
            minute: "2-digit",
          })}{" "}
          · avg {p.avg} in {p.games} games
        </p>
        {p.model ? (
          <p className="mt-0.5 font-mono text-[10px] text-mute">
            Model: {modelNote(p.model)}
            {backing(p) ? <span className="text-win"> · ranks first</span> : null}
          </p>
        ) : null}
      </div>
      <div className="shrink-0 text-right font-mono text-[12px] tabular-nums">
        <p>
          {p.market} u{p.first.line}
          {/* the same price shows once, beside the books that have it */}
          {p.best && p.live && p.best[0] === p.first.under ? null : (
            <span className="text-mute"> {price(p.first.under)}</span>
          )}
        </p>
        {moved ? (
          <p className={`mt-0.5 text-[10px] ${p.live ? "text-faint" : "text-loss"}`}>
            now {p.line} {price(p.under)}
            {p.live ? "" : " · no longer a pick"}
          </p>
        ) : null}
        {p.best && p.live ? (
          <p className="mt-0.5 text-[11px]">
            <BookPrice book={p.best[1]} size={18}>
              {price(p.best[0])}
            </BookPrice>
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function CfbPropUnders() {
  const q = useQuery({
    queryKey: ["cfb-prop-unders"],
    queryFn: () => getCfbPropUnders(),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const f = q.data;
  if (!f) return null;
  const next = f.posted.filter((p) => Date.parse(p.date) > Date.now());
  const played = f.live[0] + f.live[1];
  const recent = f.picks.slice(-8).reverse();
  const roi = f.record[0] + f.record[1] ? (100 * f.record[3]) / (f.record[0] + f.record[1]) : null;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="★★★ Prop unders"
        aside={
          <span className="label-mono">
            {played
              ? `Posted ${rec(f.live)} · ${units(f.live[3])}`
              : "Posted picks: none graded yet"}
          </span>
        }
      />
      {next.length ? (
        <div className="border-b border-line/10 pb-1">
          <p className="px-4 pt-3 font-mono text-[10px] uppercase tracking-wider text-faint">
            Upcoming · line and price when each first qualified
          </p>
          <ul className="divide-y divide-line/5">
            {next.map((p) => (
              <Upcoming key={`${p.id}-${p.player}-${p.market}`} p={p} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="border-b border-line/10 px-4 py-3 text-sm text-mute">
          No picks on the lines posted so far.
        </p>
      )}
      <div className="space-y-2 px-4 py-3 text-sm text-mute">
        <p>
          <span className="font-semibold text-foreground">
            The under when a player&apos;s season average is 20%+ below the line.
          </span>{" "}
          Quarterback passing and receiving only, 4+ games played, under −160 or better.
        </p>
        <p className="font-mono text-[12px] text-foreground">
          {f.season} replay at closing lines: {rec(f.record)} · {units(f.record[3])}
          {roi == null ? "" : ` · ROI ${roi > 0 ? "+" : ""}${roi.toFixed(1)}%`}
        </p>
        <p className="font-mono text-[10px] text-faint">
          ★★★ on quarterback props: 212-95 since 2024 (+23%, counting 2024 and 2025 at a harsh −150
          because they had no prices). ★★ on receiver props: 345-246 (+8.5%). Both were up in all
          three seasons, and 2026 is one the rule never saw when it was chosen. The replay starts
          Oct 23 and has a gap Nov 9–19. A quarterback averaging under half his line has mostly been
          a backup, so he gets ★★ from Dec 29: 57-28 since 2024, up in all three seasons, but only
          85 bets. Bowls are capped at ★★ too. A regular season quarterback under the projection
          model gives a 70%+ chance ranks first: 48-9 since 2024. Backtest, with 2024 and 2025 at an
          assumed −114.
        </p>
      </div>
      {recent.length ? (
        <div className="overflow-x-auto border-t border-line/10">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-normal">Player</th>
                <th className="px-2 py-2 font-normal">Bet</th>
                <th className="px-2 py-2 text-right font-normal">Price</th>
                <th className="px-4 py-2 text-right font-normal">Had</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {recent.map((p) => (
                <tr key={`${p[1]}-${p[3]}-${p[5]}`}>
                  <td className="px-4 py-2">
                    {p[3]} <AbbrLogo league="cfb" abbr={p[4]} className="ml-1 size-4" />
                  </td>
                  <td className="px-2 py-2 font-mono text-[11px]">
                    {p[5]} u{p[6]}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums text-mute">
                    {price(p[7])}
                  </td>
                  <td className={`px-4 py-2 text-right font-mono tabular-nums ${tone(p[10])}`}>
                    {p[9]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

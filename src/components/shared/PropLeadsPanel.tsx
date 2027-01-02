/** Tracked prop leads for one league: who fits now, then each lead's live record beside its past seasons. */
import { bookName } from "@/lib/shared/where-to-bet";
import { MatchupText } from "@/components/shared/TeamText";
import { leadStars } from "@/lib/shared/game-bets";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { PropPrice, WhereProp } from "@/components/shared/WhereToBet";
import { PropTeam } from "@/components/shared/PropTeam";
import {
  LEADS,
  leadRecord,
  type LeadLeague,
  type LeadPick,
  type LeadRecord,
} from "@/lib/shared/prop-leads";
import { nflSeasonOf, PASS_UNDERS, passUnders, useQuarterModel } from "@/lib/nfl/quarter-model";
import { getPropLeads } from "@/lib/shared/prop-leads.functions";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const signed = (n: number, digits = 1) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(digits)}`;
const when = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
const nameOf = (key: string) => LEADS.find((l) => l.key === key)?.name ?? key;

function recordText(r: LeadRecord) {
  if (r.wins + r.losses + r.pushes === 0) return "No results yet";
  return `${r.wins}-${r.losses}${r.pushes ? `-${r.pushes}` : ""} · ${signed(r.units)}u`;
}

function PickRow({ p }: { p: LeadPick }) {
  const color =
    p.result === "win"
      ? "text-win"
      : p.result === "loss"
        ? "text-loss"
        : p.result === "void"
          ? "text-void"
          : "text-foreground";
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm">
          <PropTeam league={p.league} abbr={p.team} />
          <span className="truncate">{p.player}</span>
        </p>
        <p className="mt-0.5 text-[11px] text-mute">{nameOf(p.lead)}</p>
        <p className="font-mono text-[10px] text-faint">
          <MatchupText league={p.league} text={p.game} className="size-4" /> ·{" "}
          <span suppressHydrationWarning>{when(p.date)}</span>
          {p.note ? ` · ${p.note}` : ""}
        </p>
        {p.result ? null : <WhereProp moved league={p.league} when={p.date} bet={p} />}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm">
          {p.side === "under" ? "Under" : "Over"} {p.line}{" "}
          <span className="font-mono text-[11px] text-mute">
            <PropPrice
              league={p.league}
              when={p.date}
              bet={p}
              price={p.price}
              books={bookName(p.book ?? "DraftKings")}
            />
          </span>
        </p>
        <p className={`font-mono text-[11px] ${p.result ? color : "text-faint"}`}>
          {p.result === "void"
            ? "Void"
            : p.actual !== undefined
              ? `${p.market}: ${p.actual}`
              : p.market}
        </p>
      </div>
    </li>
  );
}

/** Passing yards unders from the NFL quarter model: their own record beside the rules. */
function PassUndersRow() {
  const { data } = useQuarterModel(nflSeasonOf());
  const r = passUnders(data);
  const [w, l, roi] = PASS_UNDERS.past as [number, number, number];
  return (
    <tr>
      <td className="px-4 py-2 text-[13px] leading-snug">
        {PASS_UNDERS.name}
        {r.open.length ? (
          <span className="block text-[11px] text-mute">
            Open now: {r.open.map((p) => p.name).join(", ")}
          </span>
        ) : null}
      </td>
      <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px]">
        {r.wins + r.losses ? (
          <>
            {r.wins}-{r.losses}
            <span
              className={`block ${r.units > 0 ? "text-win" : r.units < 0 ? "text-loss" : "text-mute"}`}
            >
              {signed(r.units)}u
            </span>
          </>
        ) : (
          <span className="text-faint">—</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-[11px] text-mute">
        {w}-{l}
        <span className="block text-faint">{signed(roi)}% · 2025–26</span>
      </td>
    </tr>
  );
}

export function PropLeadsPanel({ league }: { league: LeadLeague }) {
  const q = useQuery({
    queryKey: ["prop-leads"],
    queryFn: () => getPropLeads(),
    staleTime: 15 * 60_000,
    retry: 1,
  });
  const [all, setAll] = useState(false);
  const mine = (q.data?.picks ?? []).filter((p) => p.league === league);
  const now = Date.now();
  const upcoming = mine.filter((p) => !p.result && Date.parse(p.date) > now);
  const graded = mine.filter((p) => p.result).reverse();
  const shown = all ? graded : graded.slice(0, 8);
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Prop leads"
        aside={<span className="label-mono">Live: {recordText(leadRecord(mine))}</span>}
      />
      <p className="px-4 py-3 text-sm text-mute">
        Rules that won in past seasons, now tracked live. Ones with stars also won on bets they had
        never seen. The rest aren&apos;t proven picks: they were chosen on the same seasons they
        won, so expect less from here. Each pick keeps the DraftKings line and price from when it
        first qualified.
      </p>

      <p className="label-mono border-t border-line/10 px-4 pt-3">Who fits now</p>
      {upcoming.length ? (
        <ul className="divide-y divide-line/5">
          {upcoming.map((p) => (
            <PickRow key={`${p.lead}-${p.id}-${p.player}`} p={p} />
          ))}
        </ul>
      ) : (
        <p className="px-4 py-3 text-sm text-faint">
          {q.isLoading ? "Loading…" : "Nobody fits the posted lines right now."}
        </p>
      )}

      <div className="overflow-x-auto border-t border-line/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">Lead</th>
              <th className="px-2 py-2 text-right font-normal">Live</th>
              <th className="px-4 py-2 text-right font-normal">Past</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {LEADS.filter((l) => l.league === league).map((l) => {
              const r = leadRecord(mine.filter((p) => p.lead === l.key));
              const played = r.wins + r.losses + r.pushes > 0;
              return (
                <tr key={l.key}>
                  <td className="px-4 py-2 text-[13px] leading-snug">
                    {leadStars(mine, l.key) ? (
                      <span className="mr-1 font-mono text-acc">
                        {"★".repeat(leadStars(mine, l.key))}
                      </span>
                    ) : null}
                    {l.name}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-[11px]">
                    {played ? (
                      <>
                        {r.wins}-{r.losses}
                        <span
                          className={`block ${r.units > 0 ? "text-win" : r.units < 0 ? "text-loss" : "text-mute"}`}
                        >
                          {signed(r.units)}u
                        </span>
                      </>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-[11px] text-mute">
                    {l.past[0]}-{l.past[1]}
                    <span className="block text-faint">
                      {signed(l.past[2])}% · {l.seasons}
                    </span>
                  </td>
                </tr>
              );
            })}
            {league === "nfl" ? <PassUndersRow /> : null}
          </tbody>
        </table>
      </div>

      {graded.length ? (
        <div className="border-t border-line/10">
          <p className="label-mono px-4 pt-3">Results</p>
          <ul className="divide-y divide-line/5">
            {shown.map((p) => (
              <PickRow key={`${p.lead}-${p.id}-${p.player}`} p={p} />
            ))}
          </ul>
          {graded.length > 8 ? (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="block w-full border-t border-line/10 px-4 py-2.5 text-center font-mono text-[11px] uppercase tracking-wider text-acc hover:bg-line/5"
            >
              {all ? "Show latest 8" : `Show all ${graded.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

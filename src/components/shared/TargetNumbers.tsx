/** Our totals for games the books haven't posted yet: what to bet the moment a line shows up. */
import { useEffect, useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { AbbrLogo } from "@/components/shared/TeamText";
import type { LogoLeague } from "@/lib/shared/team-logos";
import type { Target } from "@/lib/shared/target-numbers";

const FIRST = 8;

export function TargetNumbers({
  league,
  build,
  note,
}: {
  league: LogoLeague;
  /** The list as of a time: read in the browser, so the server's clock doesn't matter. */
  build: (now: number) => Target[];
  note: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => setNow(Date.now()), []);
  if (!now) return null;
  const waiting = build(now).filter((t) => t.now === null);
  if (!waiting.length) return null;
  const shown = all ? waiting : waiting.slice(0, FIRST);
  return (
    <Panel padded={false} className="mb-6">
      <PanelHeader
        title="Before the lines are up"
        aside={<span className="label-mono">{waiting.length} games</span>}
      />
      <p className="px-4 pt-3 text-sm text-mute">
        Bet a total only if a book opens it here or better. It goes fast.
      </p>
      <ul className="mt-2 divide-y divide-line/5">
        {shown.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5">
                <AbbrLogo league={league} abbr={t.away} />
                <span className="text-[10px] text-faint">@</span>
                <AbbrLogo league={league} abbr={t.home} />
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-faint">
                {new Date(t.when).toLocaleString([], {
                  weekday: "short",
                  hour: "numeric",
                  minute: "2-digit",
                })}{" "}
                · our total {t.model}
              </p>
            </div>
            <p className="shrink-0 text-right font-mono text-[12px] tabular-nums">
              {t.over !== null ? (
                <span className="block">
                  Over <b>{t.over}</b> or lower
                </span>
              ) : null}
              <span className="block">
                Under <b>{t.under}</b> or higher
              </span>
            </p>
          </li>
        ))}
      </ul>
      {waiting.length > FIRST ? (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="w-full border-t border-line/10 px-4 py-2.5 text-center font-mono text-[11px] text-acc"
        >
          {all ? "Show fewer" : `Show all ${waiting.length}`}
        </button>
      ) : null}
      <p className="border-t border-line/10 px-4 py-2 text-[11px] text-faint">{note}</p>
    </Panel>
  );
}

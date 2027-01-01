/** Week 18: which playoff teams have anything to play for, and whether the line says they're resting. */
import { useQuery } from "@tanstack/react-query";
import { Panel, TeamLogo } from "@/components/shared/booth";
import { teamByAbbr } from "@/data/shared/teams";
import { seedText, type FinalWeekTeam } from "@/lib/nfl/final-week";
import { getFinalWeek } from "@/lib/nfl/final-week.functions";

const pct = (x: number) => (x >= 0.995 ? "99%+" : x <= 0.005 ? "<1%" : `${Math.round(x * 100)}%`);
const spread = (v: number) => (v === 0 ? "PK" : v > 0 ? `+${v}` : `${v}`);

const STAKES = { none: "Nothing", small: "Small seed change", real: "Yes" } as const;

function Logo({ abbr }: { abbr: string }) {
  const team = teamByAbbr(abbr);
  return team ? <TeamLogo team={team} className="size-5" /> : <span>{abbr}</span>;
}

/** What the line and quarterback say. */
function Verdict({ t }: { t: FinalWeekTeam }) {
  if (t.resting)
    return (
      <span className="font-semibold text-acc">
        Resting{t.named && t.named !== t.qb ? ` · ${t.named}` : ""}
      </span>
    );
  if (t.stakes === "real") return <span className="text-mute">Playing for it</span>;
  if (t.line === null || t.line === undefined)
    return <span className="text-faint">No line yet</span>;
  return <span className="text-mute">Line says playing</span>;
}

export function FinalWeekPanel() {
  const { data } = useQuery({
    queryKey: ["nfl-final-week"],
    queryFn: () => getFinalWeek(),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const order = { none: 0, small: 1, real: 2 } as const;
  const rows = Object.entries(data?.teams ?? {}).sort(([, a], [, b]) =>
    data?.settled
      ? Number(b.resting ?? false) - Number(a.resting ?? false) ||
        order[a.stakes ?? "real"] - order[b.stakes ?? "real"] ||
        a.seeds[0] - b.seeds[0]
      : (b.nothing ?? 0) - (a.nothing ?? 0) || (b.small ?? 0) - (a.small ?? 0),
  );
  if (!data || !rows.length) return null;
  const head = data.settled
    ? ["Team", "Seed", "Playing for", "Line", "Should be", ""]
    : ["Team", "Can finish", "Nothing to play for", "Small seed change only"];
  return (
    <Panel className="mb-6">
      <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
        Week 18: who has something to play for
      </h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse font-mono text-[11px]">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-faint">
              {head.map((h, i) => (
                <th key={i} className={`px-2 py-1 ${i ? "text-right" : "text-left"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([abbr, t]) => (
              <tr key={abbr} className="border-t border-line/5">
                <td className="px-2 py-1.5">
                  <Logo abbr={abbr} />
                </td>
                <td className="px-2 py-1.5 text-right">{seedText(t.seeds)}</td>
                {data.settled ? (
                  <>
                    <td className="px-2 py-1.5 text-right">{STAKES[t.stakes ?? "real"]}</td>
                    <td className="px-2 py-1.5 text-right">
                      {t.line === null || t.line === undefined ? "—" : spread(t.line)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-mute">
                      {t.should === undefined ? "—" : spread(t.should)}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <Verdict t={t} />
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-2 py-1.5 text-right">{pct(t.nothing ?? 0)}</td>
                    <td className="px-2 py-1.5 text-right text-mute">{pct(t.small ?? 0)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 font-mono text-[10px] text-faint">
        {data.settled
          ? "Every way week 18 can go, with the league's tiebreakers. Resting = nothing or only a small seed change to play for, and the line is 4+ points worse than it should be or another quarterback is named. Since 2018, 20 of 24 teams like that with the line 4+ worse sat their quarterback; 3 of 14 without it."
          : "Chances depend on week 17. Exact once it's finished. Small seed change = 2 to 4 or 5 to 7, with no bye in reach."}
      </p>
    </Panel>
  );
}

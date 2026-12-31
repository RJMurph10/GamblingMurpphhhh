/**
 * The college basketball Futures tab, men's and women's, laid out like the NFL's: every team's chances from
 * simulated seasons, as a chance or as fair odds, and our March Madness brackets beside them.
 */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { PageTitle, Panel } from "@/components/shared/booth";
import { BracketView, SchoolLogo, Tabs } from "@/components/shared/Bracket";
import type { BracketLeague } from "@/lib/shared/bracket";
import {
  MARKETS,
  readFutures,
  useCollegeFutures,
  type CollegeFuture,
  type FuturesMarket,
} from "@/lib/shared/college-futures";
import { fairOdds } from "@/lib/nfl/futures-sim";

const TOP = 25;

const pctText = (p: number) => {
  if (p >= 0.995) return ">99%";
  if (p < 0.001) return "<0.1%";
  return p < 0.1 ? `${(p * 100).toFixed(1)}%` : `${Math.round(p * 100)}%`;
};
/** Past 1,000 to 1 the simulated count is too small to price. */
const oddsText = (p: number) => (p < 0.001 ? ">+99900" : p > 0.999 ? "—" : fairOdds(p));

function Cell({ p, mode }: { p: number; mode: "pct" | "odds" }) {
  return (
    <td
      className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums"
      style={{
        backgroundColor: `color-mix(in oklab, var(--acc) ${Math.round(p * 28)}%, transparent)`,
      }}
    >
      {mode === "pct" ? pctText(p) : oddsText(p)}
    </td>
  );
}

function TeamLink({ league, team }: { league: BracketLeague; team: CollegeFuture }) {
  const inside = (
    <>
      <SchoolLogo id={team.id} name={team.name} className="size-5" />
      <span className="truncate">{team.name}</span>
    </>
  );
  const cls =
    "flex w-32 items-center gap-2 text-xs font-semibold hover:text-acc sm:w-44 sm:text-sm";
  return league === "cbb" ? (
    <Link to="/cbb/teams/$teamId" params={{ teamId: team.id }} className={cls}>
      {inside}
    </Link>
  ) : (
    <Link to="/wcbb/teams/$teamId" params={{ teamId: team.id }} className={cls}>
      {inside}
    </Link>
  );
}

function Odds({ league }: { league: BracketLeague }) {
  const file = useCollegeFutures(league);
  const teams = useMemo(() => readFutures(file), [file]);
  const [mode, setMode] = useState<"pct" | "odds">("pct");
  const [sort, setSort] = useState<FuturesMarket>("champion");
  const [all, setAll] = useState(false);
  const rows = useMemo(
    () =>
      [...teams].sort(
        (a, b) => b.chance[sort] - a.chance[sort] || b.chance.champion - a.chance.champion,
      ),
    [teams, sort],
  );
  const through = new Date(`${file.through}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-line/10 p-0.5 font-mono text-[11px]">
          {(
            [
              ["pct", "Chance"],
              ["odds", "Fair odds"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={mode === k}
              onClick={() => setMode(k)}
              className={`rounded-md px-3 py-1 ${mode === k ? "bg-acc/15 text-acc" : "text-mute"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="font-mono text-[10px] text-faint">
          {mode === "odds"
            ? "Fair odds = the price with no house cut. A bet is worth it only when a sportsbook pays more than this."
            : `Games through ${through} · updates every morning · tap a column to sort`}
        </p>
      </div>
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="min-w-0 lg:col-span-8">
          <Panel>
            <h2 className="font-disp text-xl font-semibold uppercase tracking-tight">
              {file.season} tournament
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse">
                <thead>
                  <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                    <th className="px-2 py-1 text-left">Team</th>
                    <th className="px-2 py-1 text-right">Record</th>
                    {[...MARKETS].reverse().map((m) => (
                      <th
                        key={m.key}
                        className="px-2 py-1 text-right"
                        aria-sort={sort === m.key ? "descending" : "none"}
                      >
                        <button
                          type="button"
                          title={m.label}
                          onClick={() => setSort(m.key)}
                          className={`uppercase ${sort === m.key ? "text-acc" : ""}`}
                        >
                          {m.short}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/5">
                  {(all ? rows : rows.slice(0, TOP)).map((t) => (
                    <tr key={t.id} className="hover:bg-line/5">
                      <td className="px-2 py-1.5">
                        <TeamLink league={league} team={t} />
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-[11px] text-mute">
                        {t.record}
                      </td>
                      {[...MARKETS].reverse().map((m) => (
                        <Cell key={m.key} p={t.chance[m.key]} mode={mode} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > TOP ? (
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                className="mt-2 w-full py-2 text-sm text-mute hover:text-foreground"
              >
                {all ? `Show the top ${TOP}` : `Show all ${rows.length} teams`}
              </button>
            ) : null}
          </Panel>
        </section>
        <aside className="min-w-0 lg:col-span-4">
          <Panel>
            <h2 className="font-disp text-lg font-semibold uppercase tracking-tight">
              How it works
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mute">
              {file.fieldSet ? (
                <li>The field is set, so these are the chances from the real bracket.</li>
              ) : (
                <li>
                  Finishes the season {file.sims.toLocaleString("en-US")} times: ratings move the
                  way they have from this point in past seasons, every conference sends a tournament
                  champion, the rest of the 76 teams get in on strength, and the bracket is played
                  out. Teams under a 1% chance to get in are left out.
                </li>
              )}
              <li>
                Team strength comes from every score this season, plus some of last season&apos;s
                rating.
              </li>
              <li>
                Injuries count only once they show up in the scores. A team&apos;s record isn&apos;t
                used on its own, so one with a good rating and a lot of losses can look too safe to
                make it.
              </li>
              <li>
                Backtest on the last 16 tournaments, from late December:{" "}
                {league === "cbb"
                  ? "teams given a 10–20% chance to win it all won 12% of the time, and teams given 20–40% to make the Final Four made it 26%."
                  : "teams given a 20–40% chance to win it all won 29% of the time, and teams given 20–40% to make the Final Four made it 28%."}
              </li>
              <li>
                Not a ★ pick: we have no past futures prices to test against. Compare the fair odds
                with your sportsbook, and bet only when it pays more.
              </li>
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}

export function CollegeFutures({ league }: { league: BracketLeague }) {
  const [view, setView] = useState<"odds" | "bracket">("odds");
  return (
    <>
      <PageTitle
        eyebrow={league === "cbb" ? "Men's college basketball" : "Women's college basketball"}
        title="Futures"
      />
      <Tabs
        label="Futures view"
        value={view}
        onChange={setView}
        options={[
          { value: "odds", label: "Odds", name: "Odds" },
          { value: "bracket", label: "Bracket", name: "Bracket" },
        ]}
      />
      {view === "odds" ? <Odds league={league} /> : <BracketView league={league} />}
    </>
  );
}

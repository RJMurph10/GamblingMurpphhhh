/** The Players page's Fantasy tab: a weekly team under the cap, and everyone's PLL Fantasy points. */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Panel } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { FantasyLogo, points } from "@/components/pll/PllFantasyBits";
import {
  CT_POINTS,
  FANTASY_BONUS,
  FANTASY_BONUSES,
  FANTASY_SCORING,
  fantasyLine,
  fantasyRows,
  fantasySeason,
  fantasySeasons,
  fantasyWeeks,
  type FantasySort,
} from "@/lib/pll/fantasy";
import { PllFantasyTeam } from "./PllFantasyTeam";

const PAGE = 50;
const POSITIONS: [string, string][] = [
  ["A", "Attack"],
  ["M", "Midfield"],
  ["SSDM", "Short-stick defensive midfield"],
  ["LSM", "Long-stick midfield"],
  ["D", "Defense"],
  ["FO", "Faceoff"],
  ["G", "Goalie"],
];
const signed = (n: number) => `${n > 0 ? "+" : "−"}${Math.abs(n)}`;

const VIEWS = [
  ["team", "Team"],
  ["players", "Players"],
] as const;

export function PllFantasy() {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("team");
  return (
    <>
      <div
        role="tablist"
        aria-label="Fantasy"
        className="mb-3 grid grid-cols-2 gap-1 rounded-full border border-line/10 bg-panel2/40 p-1"
      >
        {VIEWS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={`h-9 rounded-full text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc ${
              view === key ? "bg-line/15 text-foreground" : "text-mute hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "team" ? <PllFantasyTeam /> : <FantasyPlayers />}
    </>
  );
}

/** Fantasy points for a season, a week or the playoffs, game by game. */
function FantasyPlayers() {
  const seasons = useMemo(() => fantasySeasons(), []);
  const [season, setSeason] = useState(seasons[0]);
  const [scope, setScope] = useState("regular");
  const [pos, setPos] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<FantasySort>("total");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const weeks = useMemo(() => fantasyWeeks(season), [season]);
  const hasPlayoffs = useMemo(
    () => fantasySeason(season).some((p) => p.games.some((g) => g.playoffs)),
    [season],
  );
  const oneWeek = weeks.includes(scope);
  const rows = useMemo(
    () => fantasyRows(season, scope, { pos, search, sort: oneWeek ? "total" : sort }),
    [season, scope, pos, search, sort, oneWeek],
  );
  const reset = () => {
    setShown(PAGE);
    setOpen(null);
  };
  const th = "px-2 py-2 font-medium whitespace-nowrap";
  const head = (key: FantasySort, label: string) => (
    <th className={`${th} text-right`} aria-sort={sort === key ? "descending" : undefined}>
      <button
        type="button"
        onClick={() => setSort(key)}
        className={`uppercase ${sort === key ? "text-acc" : ""}`}
      >
        {label}
      </button>
    </th>
  );
  return (
    <>
      <SeasonSelect
        value={String(season)}
        onChange={(v) => {
          setSeason(Number(v));
          setScope("regular");
          reset();
        }}
        options={seasons.map((y) => ({ value: String(y), label: `${y} Season` }))}
      />
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            reset();
          }}
          placeholder="Search"
          aria-label="Search player or team"
          className="h-10 w-full rounded-lg border border-line/15 bg-transparent px-3 text-base outline-none placeholder:text-faint focus-visible:border-acc sm:text-sm"
        />
        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            reset();
          }}
          aria-label="Games"
          className="h-10 w-full rounded-lg border border-line/15 bg-panel px-2 text-base outline-none focus-visible:border-acc sm:text-sm"
        >
          <option value="regular">Regular season</option>
          {hasPlayoffs ? (
            <>
              <option value="playoffs">Playoffs</option>
              <option value="all">All games</option>
            </>
          ) : null}
          {weeks.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
      </div>
      <div
        role="tablist"
        aria-label="Position"
        className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {[["ALL", "Every position"], ...POSITIONS].map(([code, name]) => (
          <button
            key={code}
            type="button"
            role="tab"
            aria-selected={pos === code}
            title={name}
            onClick={() => {
              setPos(code);
              reset();
            }}
            className={`h-8 shrink-0 rounded-lg border px-3 font-mono text-[11px] font-semibold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc ${
              pos === code
                ? "border-acc bg-acc text-black"
                : "border-line/15 text-mute hover:text-foreground"
            }`}
          >
            {code === "ALL" ? "All" : code}
          </button>
        ))}
      </div>
      <Panel padded={false}>
        {!rows.length ? (
          <p className="p-6 text-center text-sm text-mute">No players match.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line/10 text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className={`${th} w-9 pl-3 text-right`}>#</th>
                <th className={th}>Player</th>
                {oneWeek ? (
                  <th className={`${th} pr-3 text-right text-acc`}>FPTS</th>
                ) : (
                  <>
                    {head("average", "Avg")}
                    {head("total", "FPTS")}
                    <th className="w-6" />
                  </>
                )}
              </tr>
            </thead>
            {rows.slice(0, shown).map((p) => {
              const on = open === p.slug;
              return (
                <tbody key={p.slug} className="border-b border-line/5 last:border-0">
                  <tr
                    className={oneWeek ? undefined : "cursor-pointer"}
                    onClick={oneWeek ? undefined : () => setOpen(on ? null : p.slug)}
                  >
                    <td className="py-2 pl-3 pr-2 text-right font-mono text-xs tabular-nums text-faint">
                      {p.rank}
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-6 shrink-0 place-items-center overflow-hidden">
                          <FantasyLogo season={season} team={p.teamId} />
                        </span>
                        <div className="min-w-0">
                          <Link
                            to="/pll/players/$playerId"
                            params={{ playerId: p.slug }}
                            onClick={(e) => e.stopPropagation()}
                            className="font-medium hover:text-acc"
                          >
                            {p.name}
                          </Link>
                          <div className="font-mono text-[10px] text-mute">
                            <span className="text-foreground">{p.pos}</span>
                            {" · "}
                            {oneWeek
                              ? p.games.map((g) => fantasyLine(g.stats)).join(" | ")
                              : `${p.games.length} ${p.games.length === 1 ? "game" : "games"}`}
                          </div>
                        </div>
                      </div>
                    </td>
                    {oneWeek ? null : (
                      <td className="px-2 py-2 text-right font-mono text-xs tabular-nums text-mute">
                        {p.average.toFixed(1)}
                      </td>
                    )}
                    <td
                      className={`px-2 py-2 text-right font-mono text-sm font-bold tabular-nums ${oneWeek ? "pr-3" : ""}`}
                    >
                      {points(p.total)}
                    </td>
                    {oneWeek ? null : (
                      <td className="pr-2">
                        <button
                          type="button"
                          aria-expanded={on}
                          aria-label={`${p.name}, game by game`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpen(on ? null : p.slug);
                          }}
                          className={`grid size-5 place-items-center text-mute transition-transform ${on ? "rotate-180" : ""}`}
                        >
                          <svg viewBox="0 0 20 20" className="size-3" aria-hidden="true">
                            <path
                              d="M5 7.5l5 5 5-5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      </td>
                    )}
                  </tr>
                  {on && !oneWeek ? (
                    <tr>
                      <td colSpan={5} className="px-3 pb-3">
                        <ul className="divide-y divide-line/5 rounded-lg border border-line/10 bg-panel2/20">
                          {[...p.games].reverse().map((g) => (
                            <li
                              key={g.date}
                              className="flex items-center justify-between gap-3 px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="flex items-center gap-1.5 text-xs">
                                  {g.week} <span className="text-faint">vs</span>
                                  <span className="grid size-4 place-items-center overflow-hidden">
                                    <FantasyLogo season={season} team={g.opponentId} />
                                  </span>
                                </p>
                                <p className="font-mono text-[10px] text-mute">
                                  {fantasyLine(g.stats)}
                                </p>
                              </div>
                              <span className="font-mono text-sm font-semibold tabular-nums">
                                {points(g.points)}
                              </span>
                            </li>
                          ))}
                          {p.unplacedCT ? (
                            <li className="flex items-center justify-between gap-3 px-3 py-2">
                              <p className="font-mono text-[10px] text-mute">
                                {p.unplacedCT} CT, game not known
                              </p>
                              <span className="font-mono text-sm font-semibold tabular-nums">
                                {CT_POINTS * p.unplacedCT}
                              </span>
                            </li>
                          ) : null}
                        </ul>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              );
            })}
          </table>
        )}
      </Panel>
      {rows.length > shown ? (
        <button
          type="button"
          onClick={() => setShown((n) => n + 100)}
          className="mt-3 h-10 w-full rounded-lg border border-line/15 font-mono text-[11px] font-semibold uppercase tracking-wider text-mute hover:text-foreground"
        >
          Show more ({rows.length - shown} left)
        </button>
      ) : null}
      <Panel className="mt-4">
        <h2 className="font-disp text-lg font-semibold uppercase tracking-tight">
          How points are scored
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
          {FANTASY_SCORING.map((r) => (
            <div key={r.label} className="flex justify-between gap-2">
              <dt className="text-mute">{r.label}</dt>
              <dd className="font-mono tabular-nums">{signed(r.points)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-mute">
          +{FANTASY_BONUS} each for {FANTASY_BONUSES.map((b) => b.label).join(", ")}.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-faint">
          The PLL&apos;s regular season scoring, used here for every season and the playoffs. Its
          page lists −2 for a 2-point goal against, but its app takes 3. The box score leaves out
          most defenders&apos; and goalies&apos; turnovers, so theirs can run a few points high.
          {season > 2020 && season < 2026
            ? " Some attackmen's caused turnovers are known only as a season total: they count in season points, not in a single week."
            : ""}
        </p>
      </Panel>
    </>
  );
}

/**
 * Every league's Players page: the season dropdown, an All tab and one per position, and the players ranked
 * by grade. A position tab shows that position's stats, and tapping a column sorts by it.
 */
import { useMemo, useState, type ReactNode } from "react";
import { PageTitle, Panel } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import {
  rankRows,
  useRanks,
  useRankSeasons,
  type RankedPlayer,
  type RankLeague,
} from "@/lib/shared/player-ranks";

const PAGE = 50;

/** 90 and up solid, 80s outlined, the rest quiet. */
export function GradePill({ grade }: { grade: number | null }) {
  if (grade == null)
    return (
      <span className="font-mono text-xs text-faint" title="Not enough playing time to grade">
        —
      </span>
    );
  const g = Math.round(grade);
  const look =
    g >= 90
      ? "bg-acc text-black"
      : g >= 80
        ? "border border-acc/60 text-acc"
        : "border border-line/15 text-mute";
  return (
    <span
      className={`inline-grid h-6 w-9 place-items-center rounded-md font-mono text-xs font-bold tabular-nums ${look}`}
    >
      {g}
    </span>
  );
}

export function PlayerRanks({
  league,
  eyebrow,
  logo,
  link,
  footer,
}: {
  league: RankLeague;
  /** The page title's eyebrow; left out when the page draws its own title. */
  eyebrow?: string;
  /** Draws the player's team. */
  logo: (p: RankedPlayer, season: string) => ReactNode;
  /** Wraps the name in a link to the player's page, where the league has them. */
  link?: (p: RankedPlayer, children: ReactNode, season: string) => ReactNode;
  footer?: ReactNode;
}) {
  const seasons = useRankSeasons(league);
  const [picked, setPicked] = useState<string>();
  const season = picked ?? seasons.data?.[0]?.[0];
  const q = useRanks(league, season);
  const [pos, setPos] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<number | null>(null);
  const [shown, setShown] = useState(PAGE);
  const file = q.data;
  // a position the season doesn't have (college defenders before 2024) falls back to All
  const tab = file && !file.positions.some(([c]) => c === pos) ? "ALL" : pos;
  const cols = tab === "ALL" ? [] : (file?.cols[tab] ?? []);
  const rows = useMemo(
    () => (file ? rankRows(file, tab, search, tab === "ALL" ? null : sort) : []),
    [file, tab, search, sort],
  );
  const go = (p: string) => {
    setPos(p);
    setSort(null);
    setShown(PAGE);
  };
  const th = "px-2 py-2 font-medium whitespace-nowrap";
  const failed = seasons.isError || q.isError;
  return (
    <>
      {eyebrow ? <PageTitle eyebrow={eyebrow} title="Players" /> : null}
      {seasons.data?.length ? (
        <SeasonSelect
          value={season ?? ""}
          onChange={(v) => {
            setPicked(v);
            setShown(PAGE);
          }}
          options={seasons.data.map(([value, label]) => ({ value, label: `${label} Season` }))}
        />
      ) : null}
      <input
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setShown(PAGE);
        }}
        placeholder="Search player or team"
        aria-label="Search player or team"
        className="mb-3 h-10 w-full rounded-lg border border-line/15 bg-transparent px-3 text-base outline-none placeholder:text-faint focus-visible:border-acc sm:text-sm"
      />
      <div
        role="tablist"
        aria-label="Position"
        className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {[["ALL", "Every position"], ...(file?.positions ?? [])].map(([code, name]) => (
          <button
            key={code}
            type="button"
            role="tab"
            aria-selected={tab === code}
            title={name}
            onClick={() => go(code)}
            className={`h-8 shrink-0 rounded-lg border px-3 font-mono text-[11px] font-semibold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-acc ${
              tab === code
                ? "border-acc bg-acc text-black"
                : "border-line/15 text-mute hover:text-foreground"
            }`}
          >
            {code === "ALL" ? "All" : code}
          </button>
        ))}
      </div>
      <Panel padded={false}>
        {failed ? (
          <p className="p-6 text-center text-sm text-mute">
            Player grades didn&apos;t load. Try again in a minute.
          </p>
        ) : !file ? (
          <p className="p-6 text-center text-sm text-mute">Loading players…</p>
        ) : !rows.length ? (
          <p className="p-6 text-center text-sm text-mute">No players match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line/10 text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className={`${th} w-9 pl-3 text-right`}>#</th>
                  <th className={th}>Player</th>
                  <th
                    className={`${th} text-center`}
                    aria-sort={cols.length && sort == null ? "descending" : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => setSort(null)}
                      className={`uppercase ${sort == null ? "text-acc" : ""}`}
                    >
                      Grade
                    </button>
                  </th>
                  {cols.map((c, i) => (
                    <th
                      key={c}
                      className={`${th} text-right`}
                      aria-sort={sort === i ? "descending" : undefined}
                    >
                      <button
                        type="button"
                        onClick={() => setSort(i)}
                        className={`uppercase ${sort === i ? "text-acc" : ""}`}
                      >
                        {c}
                      </button>
                    </th>
                  ))}
                  {cols.length ? <th className={`${th} pr-3 text-right`}>GP</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((p) => {
                  const name = <span className="font-medium">{p.name}</span>;
                  return (
                    <tr
                      key={`${p.id || p.name}-${p.pos}-${p.team}`}
                      className="border-b border-line/5 last:border-0"
                    >
                      <td className="py-2 pl-3 pr-2 text-right font-mono text-xs tabular-nums text-faint">
                        {p.rank || "—"}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-6 shrink-0 place-items-center overflow-hidden">
                            {logo(p, season!)}
                          </span>
                          <div className="min-w-0">
                            <div className={cols.length ? "whitespace-nowrap" : ""}>
                              {link ? link(p, name, season!) : name}
                            </div>
                            {cols.length ? null : (
                              <div className="font-mono text-[10px] text-mute">
                                <span className="text-foreground">{p.pos}</span>
                                {(file.cols[p.pos] ?? []).slice(0, 3).map((c, i) => (
                                  <span key={c}>
                                    {" · "}
                                    {p.stats[i]} {c}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <GradePill grade={p.grade} />
                      </td>
                      {cols.map((c, i) => (
                        <td
                          key={c}
                          className={`whitespace-nowrap px-2 py-2 text-right font-mono text-xs tabular-nums ${sort === i ? "text-foreground" : "text-mute"}`}
                        >
                          {p.stats[i]}
                        </td>
                      ))}
                      {cols.length ? (
                        <td className="px-2 py-2 pr-3 text-right font-mono text-xs tabular-nums text-mute">
                          {p.gp}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {rows.length > shown ? (
        <button
          type="button"
          onClick={() => setShown((n) => n + 100)}
          className="mt-3 h-10 w-full rounded-lg border border-line/15 font-mono text-[11px] font-semibold uppercase tracking-wider text-mute hover:text-foreground"
        >
          Show more ({(rows.length - shown).toLocaleString("en-US")} left)
        </button>
      ) : null}
      {file ? (
        <p className="mt-3 text-xs leading-relaxed text-mute">
          {file.note} 72 is an average regular at the position, 82 is very good, 90 and up is elite.
          A dash means too little playing time to grade.
        </p>
      ) : null}
      {footer}
    </>
  );
}

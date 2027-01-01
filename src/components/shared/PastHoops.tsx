/**
 * A past basketball season's Stats and Roster tabs (NBA, WNBA, men's and women's college): team averages with
 * their ranks, each player's averages, and everyone who was on the roster.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { type PastHoopsTeam, type PastPerson } from "@/lib/shared/past-teams";

type PlayerPath = "/nba/players/$playerId" | "/wnba/players/$playerId";

const ordinal = (n: number) =>
  `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

const Empty = ({ children }: { children: string }) => (
  <Panel>
    <p className="py-6 text-center font-mono text-xs text-mute">{children}</p>
  </Panel>
);

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Panel>
      <p className="label-mono">{label}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-mute">{sub}</p>
    </Panel>
  );
}

interface Side {
  team: { id: string; abbr: string };
  score: number | null;
}

/** Home and road records ("31-10") from a season's finished games. */
export function homeRoad(
  games: { home: Side; away: Side; neutral?: boolean; part?: string }[],
  mine: (t: Side["team"]) => boolean,
): { home: string; road: string } {
  const r = { home: [0, 0], road: [0, 0] };
  for (const g of games) {
    if (g.neutral || g.home.score == null || g.away.score == null) continue;
    if (g.part && g.part !== "reg") continue;
    const home = mine(g.home.team);
    if (!home && !mine(g.away.team)) continue;
    const won = home ? g.home.score > g.away.score : g.away.score > g.home.score;
    (home ? r.home : r.road)[won ? 0 : 1]!++;
  }
  return { home: r.home.join("-"), road: r.road.join("-") };
}

/** A player's name, linked when he's on a team this season (only those have a page to open). */
function Name({ person, path }: { person: PastPerson; path?: PlayerPath }) {
  if (!path || !person[5]) return <span className="font-medium">{person[1]}</span>;
  return (
    <Link to={path} params={{ playerId: person[0] }} className="font-medium hover:text-acc">
      {person[1]}
    </Link>
  );
}

const one = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(1));

export function PastHoopsStats({
  data,
  loading,
  split,
  note,
  path,
}: {
  data: PastHoopsTeam | null;
  loading: boolean;
  /** Home and road records (homeRoad). */
  split: { home: string; road: string };
  /** What the averages cover: "2023-24 regular season". */
  note: string;
  path?: PlayerPath;
}) {
  const [view, setView] = useState<"team" | "players">("team");
  if (!data) return <Empty>{loading ? "Loading stats…" : "No stats for this season."}</Empty>;
  const [pts, opp, reb, ast, tov, fg, fg3, ft] = data.team;
  const rank = (i: number, extra?: string) =>
    [data.rank[i] ? `${ordinal(data.rank[i]!)} of ${data.of}` : "", extra]
      .filter(Boolean)
      .join(" · ");
  const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(1)}%`);
  const diff = pts != null && opp != null ? pts - opp : null;
  const cols = ["GP", "MIN", "PTS", "REB", "AST", "STL", "BLK", "FG%", "3P%"];
  return (
    <div className="space-y-5">
      <div
        className="flex gap-1 rounded-lg border border-line/10 bg-panel p-1"
        role="tablist"
        aria-label="Stats view"
      >
        {(["team", "players"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex-1 rounded-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
              view === v ? "bg-acc text-black" : "text-mute hover:text-foreground"
            }`}
          >
            {v === "team" ? "Team" : "Players"}
          </button>
        ))}
      </div>
      {view === "team" ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Metric label="Points / game" value={one(pts)} sub={rank(0)} />
          <Metric label="Opp. points / game" value={one(opp)} sub={rank(1, "fewer is better")} />
          <Metric
            label="Scoring margin"
            value={diff == null ? "—" : `${diff > 0 ? "+" : ""}${diff.toFixed(1)}`}
            sub={rank(8)}
          />
          <Metric label="Home" value={split.home} sub={`${split.road} on the road`} />
          <Metric label="Field goals" value={pct(fg)} sub={rank(5)} />
          <Metric label="Threes" value={pct(fg3)} sub={rank(6)} />
          <Metric label="Free throws" value={pct(ft)} sub={rank(7)} />
          <Metric label="Rebounds / game" value={one(reb)} sub={rank(2)} />
          <Metric label="Assists / game" value={one(ast)} sub={rank(3)} />
          <Metric label="Turnovers / game" value={one(tov)} sub={rank(4, "fewer is better")} />
        </div>
      ) : (
        <Panel padded={false}>
          <PanelHeader title="Players" aside={<span className="label-mono">per game</span>} />
          <p className="px-4 pt-3 font-mono text-[10px] uppercase tracking-wider text-faint">
            {note}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
                  <th className="px-4 py-2 font-normal">Player</th>
                  {cols.map((c) => (
                    <th key={c} className="px-2 py-2 text-right font-normal">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/5">
                {data.players.map(([who, gp, , ...v]) => {
                  const person = data.roster[who]!;
                  return (
                    <tr key={person[0]} className="hover:bg-line/5">
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <Name person={person} path={path} />
                        <span className="ml-2 font-mono text-[10px] text-faint">{person[3]}</span>
                      </td>
                      {[String(gp), ...v.map(one)].map((text, i) => (
                        <td
                          key={cols[i]}
                          className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums"
                        >
                          {text}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

export function PastHoopsRoster({
  data,
  loading,
  season,
  path,
}: {
  data: PastHoopsTeam | null;
  loading: boolean;
  season: string;
  path?: PlayerPath;
}) {
  if (!data) return <Empty>{loading ? "Loading roster…" : "No roster for this season."}</Empty>;
  const played = new Map(data.players.map((p) => [p[0], p]));
  const rows = data.roster
    .map((person, i) => ({
      person,
      games: played.get(i)?.[1] ?? 0,
      starts: played.get(i)?.[2] ?? 0,
    }))
    .sort((a, b) => Number(a.person[2] || 999) - Number(b.person[2] || 999));
  return (
    <Panel padded={false}>
      <PanelHeader title="Roster" aside={<span className="label-mono">{season} season</span>} />
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 font-normal">#</th>
            <th className="px-2 py-2 font-normal">Player</th>
            <th className="px-2 py-2 font-normal">Pos</th>
            <th className="px-2 py-2 text-right font-normal">GP</th>
            <th className="px-4 py-2 text-right font-normal">GS</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map(({ person, games, starts }) => (
            <tr key={person[0]} className="hover:bg-line/5">
              <td className="px-4 py-2.5 font-mono text-[11px] text-faint">{person[2]}</td>
              <td className="px-2 py-2.5">
                <Name person={person} path={path} />
              </td>
              <td className="px-2 py-2.5 font-mono text-[11px] text-mute">
                {person[3] === "ATH" ? "" : person[3]}
              </td>
              <td className="px-2 py-2.5 text-right font-mono text-[12px] tabular-nums">{games}</td>
              <td className="px-4 py-2.5 text-right font-mono text-[12px] tabular-nums">
                {starts}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

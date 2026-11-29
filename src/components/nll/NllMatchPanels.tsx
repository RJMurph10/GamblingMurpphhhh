import { useState, type ReactNode } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { NllLogo } from "@/components/nll/NllBits";
import type { NllTeam } from "@/lib/nll/nll";
import { goalieSecs, type NllMatch, type NllMatchPlayer } from "@/lib/nll/nll-match";
import { NllPlayerLink } from "@/components/nll/NllPlayerBits";

const qLabel = (q: number) =>
  q <= 4
    ? `${["1st", "2nd", "3rd", "4th"][q - 1]} quarter`
    : q === 5
      ? "Overtime"
      : `Overtime ${q - 4}`;
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "—");
const sum = (ps: NllMatchPlayer[], k: keyof NllMatchPlayer) =>
  ps.reduce((s, p) => s + (typeof p[k] === "number" ? (p[k] as number) : 0), 0);
const isGoalie = (p: NllMatchPlayer) => p.pos === "G" || goalieSecs(p.min) > 0;
const mmss = (secs: number) =>
  `${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, "0")}`;

/** Every section the NLL feed adds to a started game: team stats, scoring, penalties, box score. */
export function NllMatchPanels({
  match,
  home,
  away,
}: {
  match: NllMatch;
  home?: NllTeam;
  away?: NllTeam;
}) {
  const teamOf = (code: string | null) =>
    code === match.home.code ? home : code === match.away.code ? away : undefined;
  const started =
    match.status !== "Fixture" &&
    (match.goals.length > 0 || /live|complete/i.test(match.status ?? ""));
  return (
    <>
      <NllLineups match={match} home={home} away={away} />
      {started ? <NllTeamStats match={match} home={home} away={away} /> : null}
      {match.goals.length ? <NllScoring match={match} teamOf={teamOf} /> : null}
      {started && match.players.length ? (
        <NllBoxScore match={match} home={home} away={away} />
      ) : null}
      {started && match.penalties.length ? <NllPenalties match={match} teamOf={teamOf} /> : null}
    </>
  );
}

function NllTeamStats({ match, home, away }: { match: NllMatch; home?: NllTeam; away?: NllTeam }) {
  const side = (code: string) => match.players.filter((p) => p.team === code);
  const A = match.away;
  const H = match.home;
  const ap = side(A.code);
  const hp = side(H.code);
  const rows: [string, ReactNode, ReactNode][] = [];
  if (A.sog != null || H.sog != null) {
    rows.push(["Shots on goal", A.sog ?? "—", H.sog ?? "—"]);
    rows.push(["Shooting", pct(A.score ?? 0, A.sog ?? 0), pct(H.score ?? 0, H.sog ?? 0)]);
  }
  if (A.fo != null || H.fo != null)
    rows.push([
      "Faceoffs",
      `${A.fow ?? 0}/${A.fo ?? 0} · ${pct(A.fow ?? 0, A.fo ?? 0)}`,
      `${H.fow ?? 0}/${H.fo ?? 0} · ${pct(H.fow ?? 0, H.fo ?? 0)}`,
    ]);
  if (A.pp != null || H.pp != null)
    rows.push(["Power play", `${A.ppg ?? 0}/${A.pp ?? 0}`, `${H.ppg ?? 0}/${H.pp ?? 0}`]);
  if (ap.length || hp.length) {
    rows.push(["Loose balls", sum(ap, "lb"), sum(hp, "lb")]);
    rows.push(["Turnovers", sum(ap, "to"), sum(hp, "to")]);
    rows.push(["Caused turnovers", sum(ap, "ct"), sum(hp, "ct")]);
    rows.push(["Blocked shots", sum(ap, "blk"), sum(hp, "blk")]);
    const asv = sum(ap.filter(isGoalie), "sv");
    const hsv = sum(hp.filter(isGoalie), "sv");
    // a goalie's save % is saves over the other team's shots on goal
    rows.push([
      "Saves",
      `${asv} · ${pct(asv, H.sog ?? asv + (H.score ?? 0))}`,
      `${hsv} · ${pct(hsv, A.sog ?? hsv + (A.score ?? 0))}`,
    ]);
  }
  if (A.pim != null || H.pim != null) rows.push(["Penalty minutes", A.pim ?? 0, H.pim ?? 0]);
  if (!rows.length) return null;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Team stats"
        aside={match.att ? `Attendance ${match.att.toLocaleString()}` : undefined}
      />
      <table className="w-full text-sm">
        <thead>
          <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
            <th className="px-4 py-2 text-left font-normal">
              <span className="flex items-center gap-1.5">
                <NllLogo team={away} className="size-4" />
                {away?.abbr ?? A.code}
              </span>
            </th>
            <th className="px-2 py-2 text-center font-normal" />
            <th className="px-4 py-2 text-right font-normal">
              <span className="flex items-center justify-end gap-1.5">
                {home?.abbr ?? H.code}
                <NllLogo team={home} className="size-4" />
              </span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/5">
          {rows.map(([label, a, h]) => (
            <tr key={label}>
              <td className="px-4 py-2 font-mono tabular-nums">{a}</td>
              <td className="px-2 py-2 text-center font-mono text-[11px] uppercase tracking-wider text-mute">
                {label}
              </td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{h}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function NllScoring({
  match,
  teamOf,
}: {
  match: NllMatch;
  teamOf: (c: string | null) => NllTeam | undefined;
}) {
  const qs = [...new Set(match.goals.map((g) => g.q))].sort((a, b) => a - b);
  const awayCode = match.away.code;
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Scoring summary"
        aside={`${match.goals.filter((g) => g.pp).length} on the power play`}
      />
      <div className="divide-y divide-line/5">
        {qs.map((q) => (
          <div key={q}>
            <div className="bg-line/5 px-4 py-1.5 font-mono text-[10px] uppercase tracking-wider text-faint">
              {qLabel(q)}
            </div>
            <ul className="divide-y divide-line/5">
              {match.goals
                .filter((g) => g.q === q)
                .map((g, i) => {
                  const t = teamOf(g.team);
                  const ast = g.ast.filter(Boolean);
                  return (
                    <li key={i} className="flex items-center gap-3 px-4 py-2 text-sm">
                      <span className="w-10 shrink-0 font-mono text-xs tabular-nums text-mute">
                        {g.t ?? ""}
                      </span>
                      <NllLogo team={t} className="size-5" />
                      <span className="min-w-0 flex-1">
                        <NllPlayerLink id={g.byId} name={g.by ?? "Goal"} className="font-medium" />
                        {g.pp ? (
                          <span className="ml-1.5 rounded bg-line/10 px-1 font-mono text-[9px] uppercase tracking-wider">
                            PP
                          </span>
                        ) : null}
                        <span className="block truncate text-xs text-mute">
                          {ast.length ? `Assists: ${ast.join(", ")}` : "Unassisted"}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums">
                        <span className={g.team === awayCode ? "font-semibold" : "text-mute"}>
                          {g.a ?? ""}
                        </span>
                        <span className="text-faint">–</span>
                        <span className={g.team !== awayCode ? "font-semibold" : "text-mute"}>
                          {g.h ?? ""}
                        </span>
                      </span>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function NllBoxScore({ match, home, away }: { match: NllMatch; home?: NllTeam; away?: NllTeam }) {
  const [side, setSide] = useState<"away" | "home">("away");
  const code = side === "away" ? match.away.code : match.home.code;
  const team = side === "away" ? away : home;
  const ps = match.players.filter((p) => p.team === code);
  const goalies = ps.filter(isGoalie).filter((p) => goalieSecs(p.min) > 0 || p.sv || p.ga);
  const skaters = ps
    .filter((p) => !isGoalie(p))
    .filter(
      (p) =>
        (p.pts ?? 0) +
          (p.sog ?? 0) +
          (p.lb ?? 0) +
          (p.to ?? 0) +
          (p.ct ?? 0) +
          (p.blk ?? 0) +
          (p.pim ?? 0) >
        0,
    )
    .sort(
      (a, b) =>
        (b.pts ?? 0) - (a.pts ?? 0) || (b.g ?? 0) - (a.g ?? 0) || (b.sog ?? 0) - (a.sog ?? 0),
    );
  const cols: [keyof NllMatchPlayer, string][] = [
    ["g", "G"],
    ["a", "A"],
    ["pts", "PTS"],
    ["sog", "SOG"],
    ["lb", "LB"],
    ["to", "TO"],
    ["ct", "CT"],
    ["blk", "BLK"],
    ["pim", "PIM"],
  ];
  const tab = (s: "away" | "home", t?: NllTeam, c?: string) => (
    <button
      key={s}
      onClick={() => setSide(s)}
      className={`flex items-center gap-1.5 rounded px-2 py-1 font-mono text-[11px] uppercase tracking-wider ${side === s ? "bg-line/10 text-ink" : "text-mute"}`}
    >
      <NllLogo team={t} className="size-4" />
      {t?.abbr ?? c}
    </button>
  );
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Box score"
        aside={
          <span className="flex gap-1">
            {[tab("away", away, match.away.code), tab("home", home, match.home.code)]}
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 text-left font-normal">
                <span className="flex items-center gap-1.5">
                  <NllLogo team={team} className="size-4" />
                  Players
                </span>
              </th>
              {cols.map(([, l]) => (
                <th key={l} className="px-2 py-2 text-right font-normal">
                  {l}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {skaters.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap px-4 py-1.5">
                  <NllPlayerLink id={p.id} name={p.name} />
                  {p.pos ? (
                    <span className="ml-1.5 font-mono text-[10px] text-faint">{p.pos}</span>
                  ) : null}
                </td>
                {cols.map(([k, l]) => (
                  <td
                    key={l}
                    className={`px-2 py-1.5 text-right font-mono tabular-nums ${k === "pts" ? "font-semibold" : "text-mute"}`}
                  >
                    {(p[k] as number | undefined) ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {goalies.length ? (
          <table className="w-full border-t border-line/10 text-sm">
            <thead>
              <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 text-left font-normal">Goalies</th>
                {["MIN", "SV", "GA", "SV%", "DEC"].map((l) => (
                  <th key={l} className="px-2 py-2 text-right font-normal">
                    {l}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/5">
              {goalies.map((p) => {
                const sv = p.sv ?? 0;
                const ga = p.ga ?? 0;
                return (
                  <tr key={p.id}>
                    <td className="whitespace-nowrap px-4 py-1.5">
                      <NllPlayerLink id={p.id} name={p.name} />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                      {mmss(goalieSecs(p.min))}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                      {sv}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                      {ga}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                      {sv + ga ? (sv / (sv + ga)).toFixed(3).replace(/^0/, "") : "—"}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono tabular-nums text-mute">
                      {p.w ? "W" : p.l ? "L" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </div>
    </Panel>
  );
}

function NllPenalties({
  match,
  teamOf,
}: {
  match: NllMatch;
  teamOf: (c: string | null) => NllTeam | undefined;
}) {
  const [open, setOpen] = useState(false);
  const list = open ? match.penalties : match.penalties.slice(0, 6);
  return (
    <Panel padded={false}>
      <PanelHeader title="Penalties" aside={`${match.penalties.length} called`} />
      <ul className="divide-y divide-line/5">
        {list.map((p, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-1.5 text-sm">
            <span className="w-16 shrink-0 font-mono text-[11px] tabular-nums text-mute">
              Q{p.q > 4 ? "OT" : p.q} {p.t ?? ""}
            </span>
            <NllLogo team={teamOf(p.team)} className="size-4" />
            <span className="min-w-0 flex-1 truncate">
              {p.by ?? "Bench"} <span className="text-mute">· {p.what ?? "Penalty"}</span>
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-mute">
              {p.min ? `${p.min} min` : ""}
            </span>
          </li>
        ))}
      </ul>
      {match.penalties.length > 6 ? (
        <button
          onClick={() => setOpen((o) => !o)}
          className="w-full border-t border-line/5 py-2 font-mono text-[11px] uppercase tracking-wider text-mute hover:text-ink"
        >
          {open ? "Show fewer" : `Show all ${match.penalties.length}`}
        </button>
      ) : null}
    </Panel>
  );
}

const SLOT_ORDER = ["SR1", "SR2", "SR3", "SR4"];
const POS_SHORT: Record<string, string> = { F: "F", D: "D", T: "T", G: "G" };

/** Each team's starting goalie, five starting runners and backup goalie (the feed's lineup slots). */
function NllLineups({ match, home, away }: { match: NllMatch; home?: NllTeam; away?: NllTeam }) {
  const side = (code: string) => {
    const ps = match.players.filter((p) => p.team === code);
    return {
      goalie: ps.find((p) => p.dressed === "GT"),
      backup: ps.find((p) => p.dressed === "BGT"),
      starters: ps
        .filter((p) => p.dressed && SLOT_ORDER.includes(p.dressed))
        .sort(
          (a, b) =>
            SLOT_ORDER.indexOf(a.dressed!) - SLOT_ORDER.indexOf(b.dressed!) ||
            (a.name ?? "").localeCompare(b.name ?? ""),
        ),
    };
  };
  const A = side(match.away.code);
  const H = side(match.home.code);
  if (!A.goalie && !H.goalie && !A.starters.length && !H.starters.length) return null;
  const col = (t: NllTeam | undefined, code: string, x: ReturnType<typeof side>) => (
    <div className="min-w-0 flex-1 px-4 py-3">
      <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-faint">
        <NllLogo team={t} className="size-4" />
        {t?.abbr ?? code}
      </div>
      <ul className="space-y-1 text-sm">
        {x.goalie ? (
          <li className="flex items-center gap-2">
            <span className="w-6 font-mono text-[10px] text-acc">G</span>
            <NllPlayerLink id={x.goalie.id} name={x.goalie.name} className="truncate font-medium" />
          </li>
        ) : null}
        {x.starters.map((p) => (
          <li key={p.id} className="flex items-center gap-2">
            <span className="w-6 font-mono text-[10px] text-faint">
              {POS_SHORT[p.pos ?? ""] ?? ""}
            </span>
            <NllPlayerLink id={p.id} name={p.name} className="truncate" />
          </li>
        ))}
        {x.backup ? (
          <li className="flex items-center gap-2 text-mute">
            <span className="w-6 font-mono text-[10px] text-faint">BG</span>
            <NllPlayerLink id={x.backup.id} name={x.backup.name} className="truncate text-xs" />
          </li>
        ) : null}
      </ul>
    </div>
  );
  return (
    <Panel padded={false}>
      <PanelHeader
        title="Lineups"
        aside={<span className="label-mono">starting goalie · starting five</span>}
      />
      <div className="flex divide-x divide-line/5">
        {col(away, match.away.code, A)}
        {col(home, match.home.code, H)}
      </div>
    </Panel>
  );
}

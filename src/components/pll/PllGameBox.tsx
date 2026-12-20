/**
 * A PLL game's player box score (the Stats tab): each club's scorers and field players, faceoffs and
 * goalies, from the owner's PLL box-score sheets.
 */
import { PllLogo } from "@/components/pll/PllBits";
import { PllPlayerName } from "@/components/pll/PllPlayerLink";
import { Panel, PanelHeader } from "@/components/shared/booth";
import type { PllGame, PllTeam } from "@/lib/pll/pll";
import { sheetGameBox, type PllBoxLine } from "@/lib/pll/player-stats";

const n = (v: number | null | undefined) => (v == null ? "—" : String(v));
const th = "px-2 py-2 text-right font-normal";
const td = "px-2 py-1.5 text-right font-mono tabular-nums";

function TeamBox({ team, lines }: { team?: PllTeam; lines: PllBoxLine[] }) {
  const field = lines
    .filter((p) => p.pos !== "G")
    .sort((a, b) => b.stats.P - a.stats.P || b.stats.Sh - a.stats.Sh || b.stats.GB - a.stats.GB);
  const fo = lines.filter((p) => (p.stats.FOT ?? 0) > 0);
  const goalies = lines.filter((p) => p.pos === "G" && (p.stats.SA ?? p.stats.Sv ?? 0) > 0);
  return (
    <Panel padded={false}>
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <PllLogo team={team} className="size-6" />
            {team?.short ?? "Team"}
          </span>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead>
            <tr className="font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 text-left font-normal">Player</th>
              <th className={th}>P</th>
              <th className={th}>G</th>
              <th className={th}>2PG</th>
              <th className={th}>A</th>
              <th className={th}>Sh</th>
              <th className={th}>GB</th>
              <th className={th}>TO</th>
              <th className={`${th} pr-4`}>CT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {field.map((p) => (
              <tr key={p.name}>
                <td className="px-4 py-1.5">
                  <PllPlayerName name={p.name} />
                  <span className="ml-1.5 font-mono text-[10px] text-faint">{p.pos}</span>
                </td>
                <td className={`${td} font-semibold`}>{p.stats.P}</td>
                <td className={td}>{p.stats.G1}</td>
                <td className={td}>{p.stats.G2}</td>
                <td className={td}>{p.stats.A}</td>
                <td className={td}>{p.stats.Sh}</td>
                <td className={td}>{p.stats.GB}</td>
                <td className={td}>{n(p.stats.TO)}</td>
                <td className={`${td} pr-4`}>{n(p.stats.CT)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fo.length || goalies.length ? (
        <div className="grid gap-x-6 gap-y-2 border-t border-line/10 px-4 py-3 text-sm sm:grid-cols-2">
          {fo.map((p) => (
            <div key={`fo-${p.name}`} className="flex justify-between gap-3">
              <span>
                <span className="label-mono mr-2">Faceoffs</span>
                <PllPlayerName name={p.name} />
              </span>
              <span className="font-mono tabular-nums">
                {p.stats.FOW}-{p.stats.FOT}
                <span className="text-mute">
                  {" "}
                  ({Math.round((100 * (p.stats.FOW ?? 0)) / (p.stats.FOT ?? 1))}%)
                </span>
              </span>
            </div>
          ))}
          {goalies.map((p) => (
            <div key={`g-${p.name}`} className="flex justify-between gap-3">
              <span>
                <span className="label-mono mr-2">Goalie</span>
                <PllPlayerName name={p.name} />
              </span>
              <span className="font-mono tabular-nums">
                {n(p.stats.Sv)} sv · {n(p.stats.GA)} GA
                {p.stats.SvPct != null ? (
                  <span className="text-mute"> ({Math.round(p.stats.SvPct)}%)</span>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </Panel>
  );
}

/** Both clubs' box scores, away first; a note when no sheet was entered for the game. */
export function PllGameBox({
  game,
  away,
  home,
}: {
  game: PllGame;
  away?: PllTeam;
  home?: PllTeam;
}) {
  const a = sheetGameBox(game.away.teamId, game.date);
  const h = sheetGameBox(game.home.teamId, game.date);
  if (!a && !h)
    return (
      <Panel>
        <PanelHeader title="Player stats" />
        <p className="py-2 font-mono text-xs text-mute">
          {game.status === "final"
            ? "No box score entered for this game yet."
            : "Player stats show up once the game's box score is entered."}
        </p>
      </Panel>
    );
  return (
    <div className="space-y-6">
      {a ? <TeamBox team={away} lines={a} /> : null}
      {h ? <TeamBox team={home} lines={h} /> : null}
      <p className="font-mono text-[10px] text-faint">
        P = points (1-point goals + 2 x 2-point goals + assists) · 2PG = 2-point goals · from the
        PLL box scores
      </p>
    </div>
  );
}

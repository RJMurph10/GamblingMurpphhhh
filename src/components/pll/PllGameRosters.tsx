import { useState } from "react";
import { Panel, PanelHeader } from "@/components/shared/booth";
import { PllLogo } from "@/components/pll/PllBits";
import { PllPlayerName } from "@/components/pll/PllPlayerLink";
import { collegeLogoFor } from "@/lib/pll/colleges";
import { gameRoster, type PllRosterLine } from "@/lib/pll/game-rosters";
import { pllDate, teamOf, type PllGame, type PllSeason } from "@/lib/pll/pll";
import { posAbbr, posRank } from "@/lib/pll/players";

function CollegeMark({ college }: { college: string | null }) {
  const [failed, setFailed] = useState(false);
  const src = collegeLogoFor(college);
  if (!college) return null;
  if (!src || failed)
    return (
      <span className="font-mono text-[10px] uppercase text-mute" title={college}>
        {college}
      </span>
    );
  return (
    <img
      src={src}
      alt={college}
      title={college}
      className="size-5 object-contain"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const ORDER = ["A", "M", "FO", "SSDM", "LSM", "D", "G"];

const STATUS: Record<NonNullable<PllRosterLine["status"]>, [string, string]> = {
  protected: ["Protected", "On the protected list: didn't dress"],
  activated: ["Activated", "On the protected list in the club's graphic, but in the box score"],
  noBox: [
    "No stats",
    "Dressed (on the club's graphic) but no box-score line: no stats, or scratched late",
  ],
  added: ["Not on graphic", "In the box score but not on the club's posted roster"],
};

function StatusTag({ status }: { status?: PllRosterLine["status"] }) {
  if (!status) return null;
  const [label, title] = STATUS[status];
  return (
    <span
      className="ml-2 font-mono text-[9px] font-normal uppercase tracking-wider text-faint"
      title={title}
    >
      {label}
    </span>
  );
}

function Side({ game, season, teamId }: { game: PllGame; season?: PllSeason; teamId: string }) {
  const team = teamOf(season, teamId);
  const r = gameRoster(game, season, teamId);
  const players = [...(r?.players ?? [])].sort(
    (a, b) =>
      Number(a.status === "protected") - Number(b.status === "protected") ||
      (ORDER.indexOf(posAbbr(a.pos)) + 1 || 99) - (ORDER.indexOf(posAbbr(b.pos)) + 1 || 99) ||
      posRank(a.pos) - posRank(b.pos) ||
      (a.num ?? 999) - (b.num ?? 999),
  );
  return (
    <Panel padded={false}>
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <PllLogo team={team} className="size-6" />
            {team?.short}
          </span>
        }
        aside={
          <span className="label-mono">
            {players.filter((p) => p.status !== "protected").length} players
            {r?.graphic && players.some((p) => p.status === "protected")
              ? ` · ${players.filter((p) => p.status === "protected").length} protected`
              : ""}
          </span>
        }
      />
      {r && !r.exact && r.from ? (
        <p className="border-b border-line/5 px-4 py-2 font-mono text-[10px] text-faint">
          This game&apos;s box score is incomplete in the feed: showing the last full game-day
          roster, from {pllDate(r.from)}.
        </p>
      ) : null}
      {players.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-mono text-[10px] uppercase tracking-wider text-faint">
              <th className="px-4 py-2 font-normal">#</th>
              <th className="px-2 py-2 font-normal">Player</th>
              <th className="px-2 py-2 font-normal">Pos</th>
              <th className="px-4 py-2 font-normal">College</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/5">
            {players.map((p: PllRosterLine, i) => (
              <tr
                key={`${p.num}-${p.name}`}
                className={`hover:bg-line/5 ${p.status === "protected" ? "text-mute" : ""} ${
                  p.status === "protected" && players[i - 1]?.status !== "protected"
                    ? "border-t-2 border-line/20"
                    : ""
                }`}
              >
                <td className="px-4 py-1.5 font-mono tabular-nums text-mute">{p.num ?? ""}</td>
                <td className="px-2 py-1.5 font-semibold">
                  <PllPlayerName name={p.name} />
                  <StatusTag status={p.status} />
                </td>
                <td className="px-2 py-1.5 font-mono text-xs text-mute">{posAbbr(p.pos)}</td>
                <td className="px-4 py-1">
                  <CollegeMark college={p.college} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="px-4 py-6 text-center font-mono text-xs text-mute">
          {game.season < 2026 ? "No roster graphic for this game yet." : "No roster for this game."}
        </p>
      )}
    </Panel>
  );
}

/** Both clubs' game-day rosters for a game: one tab per club. */
export function PllGameRosters({ game, season }: { game: PllGame; season?: PllSeason }) {
  const ids = [game.away.teamId, game.home.teamId];
  const [pick, setPick] = useState(ids[0]);
  const has = (id: string) => !!gameRoster(game, season, id)?.graphic;
  if (game.season < 2026 && !ids.some(has))
    return (
      <Panel>
        <p className="font-mono text-xs text-mute">
          Game-day rosters start in 2026 (the PLL box scores we have), plus the clubs&apos; posted
          graphics for some earlier games. Team pages have each club&apos;s season roster for
          earlier years.
        </p>
      </Panel>
    );
  const shown = ids.includes(pick) ? pick : ids[0];
  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Club">
        {ids.map((id) => {
          const team = teamOf(season, id);
          const active = id === shown;
          const blank = game.season < 2026 && !has(id);
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPick(id)}
              title={blank ? "No roster graphic for this club's game yet" : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wider ring-1 ${
                active
                  ? "bg-acc/10 text-acc ring-acc/25"
                  : "bg-panel2 text-mute ring-line/10 hover:text-acc"
              } ${blank ? "opacity-60" : ""}`}
            >
              <PllLogo team={team} className="size-4" />
              {team?.short ?? id}
            </button>
          );
        })}
      </div>
      <Side game={game} season={season} teamId={shown} />
      <p className="font-mono text-[10px] text-faint">
        Game-day roster = the club&apos;s posted roster graphic where we have it (dressed players,
        then the protected list), checked against the box score; otherwise every player in the
        game&apos;s box score (Lacrosse API). It changes week to week as clubs activate and scratch
        players.
      </p>
    </div>
  );
}

/**
 * Live NBA scoreboard with a court, the basketball version of the NFL page's live field:
 * timeout dots by each logo, the clock with a status badge (timeout, end of a quarter, halftime) and
 * an estimated shot clock; on the court, this period's shots (made and missed) and the latest action
 * (a shot with its shooter and assist or block, a free throw at the line, a rebound off its miss);
 * the five players each team has on the floor; the last play and any scoring run.
 */
import { TeamIcon } from "@/components/shared/TeamText";
import { Link } from "@tanstack/react-router";
import { NbaLogo } from "@/components/nba/NbaBits";
import { Panel, TimeoutDots } from "@/components/shared/booth";
import type { NbaBoxTeam, NbaGame, NbaPlay, NbaTeamRef } from "@/lib/nba/nba";
import {
  currentRun,
  estimateShotClock,
  isBreak,
  latestAction,
  liveBadge,
  NBA_RULES,
  nbaTimeoutsLeft,
  type LiveRules,
  onCourt,
  periodShots,
} from "@/lib/nba/nba-live";

/** A flat, top-down court in true NBA proportions (94 × 50 ft, 10 svg units per foot). */
const W = 940;
const VH = 500;
const MID = VH / 2;
const PAINT_LEN = 190; // 19 ft
const FT_RADIUS = 60; // 6 ft
const HOOP_X = 52.5; // 5.25 ft from the baseline

/** The markings that differ by level: the lane's half width and the three-point line. */
export interface CourtMarks {
  paintHalf: number;
  arcRadius: number;
  cornerOff: number;
  /** Where the arc starts (distance from the baseline). */
  cornerLen: number;
}
const marks = (paintHalf: number, arcRadius: number, cornerOff: number): CourtMarks => ({
  paintHalf,
  arcRadius,
  cornerOff,
  cornerLen: HOOP_X + Math.sqrt(arcRadius ** 2 - cornerOff ** 2),
});
/** NBA: 16-ft lane, 23.75-ft arc, 22-ft corners. */
export const NBA_COURT = marks(80, 237.5, 220);
/** College: 12-ft lane, 22-ft-1.75-in arc, 21-ft-8-in corners. */
export const COLLEGE_COURT = marks(60, 221.5, 216.7);
const LINE = {
  stroke: "currentColor",
  strokeOpacity: 0.3,
  strokeWidth: 1.5,
  fill: "none",
  vectorEffect: "non-scaling-stroke",
} as const;

/** Is a point (distance from the baseline, offset from the middle) inside the 3-point line? */
function insideArc(depth: number, off: number, c: CourtMarks): boolean {
  if (depth <= c.cornerLen) return Math.abs(off) <= c.cornerOff;
  return Math.hypot(depth - HOOP_X, off) <= c.arcRadius;
}

/**
 * Map an ESPN shot spot (feet across 0–50, feet from the baseline) onto the court. ESPN's spots
 * are rounded, so a three right on the line is nudged just outside it and a two just inside.
 */
function shotPoint(
  x: number,
  y: number,
  value: number,
  c: CourtMarks,
): { depth: number; off: number } {
  let depth = Math.min(460, Math.max(10, (y + 5) * 10));
  let off = Math.min(MID - 14, Math.max(-(MID - 14), (x - 25) * 10));
  const inside = insideArc(depth, off, c);
  if ((value === 3 && inside) || (value === 2 && !inside)) {
    const out = value === 3 ? 12 : -12;
    if (depth <= c.cornerLen) off = Math.sign(off || 1) * Math.min(MID - 14, c.cornerOff + out);
    else {
      const a = Math.atan2(off, depth - HOOP_X);
      depth = HOOP_X + Math.cos(a) * (c.arcRadius + out);
      off = Math.sin(a) * (c.arcRadius + out);
    }
  }
  return { depth, off };
}

const periodName = (p: number, periods = 4) =>
  p > periods
    ? p === periods + 1
      ? "OT"
      : `${p - periods}OT`
    : periods === 2
      ? (["1st Half", "2nd Half"][p - 1] ?? "")
      : (["1st", "2nd", "3rd", "4th"][p - 1] ?? "");

/** Team colors on a dark court: lift very dark brand colors so they stay visible. */
function courtColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "var(--acc)";
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum >= 0.35) return `#${m[1]}`;
  const t = Math.min(0.6, 0.35 - lum + 0.25);
  const mix = rgb.map((c) => Math.round(c + (255 - c) * t));
  return `#${mix.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function Basket({ side, color, court: c }: { side: "left" | "right"; color: string; court: CourtMarks }) {
  const left = side === "left";
  const at = (d: number) => (left ? d : W - d); // distance from this baseline → x
  const sweep = left ? 1 : 0;
  return (
    <g>
      <rect
        x={left ? 0 : W - PAINT_LEN}
        y={MID - c.paintHalf}
        width={PAINT_LEN}
        height={c.paintHalf * 2}
        fill={color}
        fillOpacity={0.28}
      />
      <rect
        x={left ? 0 : W - PAINT_LEN}
        y={MID - c.paintHalf}
        width={PAINT_LEN}
        height={c.paintHalf * 2}
        {...LINE}
      />
      <circle cx={at(PAINT_LEN)} cy={MID} r={FT_RADIUS} {...LINE} />
      <path
        d={`M ${at(0)} ${MID - c.cornerOff} L ${at(c.cornerLen)} ${MID - c.cornerOff} A ${c.arcRadius} ${c.arcRadius} 0 0 ${sweep} ${at(c.cornerLen)} ${MID + c.cornerOff} L ${at(0)} ${MID + c.cornerOff}`}
        {...LINE}
      />
      <line
        x1={at(40)}
        x2={at(40)}
        y1={MID - 30}
        y2={MID + 30}
        stroke="currentColor"
        strokeOpacity={0.6}
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={at(HOOP_X)}
        cy={MID}
        r={7.5}
        stroke="var(--court-rim)"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </g>
  );
}

const lastName = (name: string) =>
  name
    .replace(/ (Jr\.?|Sr\.?|II|III|IV)$/, "")
    .split(" ")
    .slice(1)
    .join(" ") || name;

export function NbaLiveScoreboard({
  game,
  plays,
  box = [],
  court = NBA_COURT,
  rules = NBA_RULES,
  timeoutCount = 7,
  timeoutsLeft = nbaTimeoutsLeft,
  league = "nba",
}: {
  game: NbaGame;
  plays: NbaPlay[];
  /** The box score: names, numbers and today's points for the players on the floor. */
  box?: NbaBoxTeam[];
  /** College games pass their court markings, rules and timeout count (0 = no timeout dots). */
  court?: CourtMarks;
  rules?: LiveRules;
  timeoutCount?: number;
  /** How many timeouts each team has left (the NBA's rules unless the league passes its own). */
  timeoutsLeft?: (plays: NbaPlay[], game: NbaGame) => { away: number; home: number };
  /** Where the team logos link: NBA or men's college team pages. */
  league?: "nba" | "cbb";
}) {
  const { away, home } = game;
  const timeouts = timeoutsLeft(plays, game);
  const badge = liveBadge(plays, game, rules);
  const onBreak = isBreak(game);
  const action = onBreak ? undefined : latestAction(plays);
  const shotClock = estimateShotClock(plays, game, rules);
  const people = new Map(
    box.flatMap((t) => t.players.map((p) => [p.id, { ...p, teamId: t.teamId }] as const)),
  );
  const nameOf = (id?: string) => (id ? lastName(people.get(id)?.name ?? "") : "");
  const floor = onCourt(plays, box);
  const shots = onBreak
    ? []
    : periodShots(plays, game.period).filter((x) => x.id !== action?.play.id);
  const run = currentRun(plays);
  const last = [...plays].reverse().find((p) => p.text.trim());
  const teamFor = (id?: string): NbaTeamRef | undefined =>
    id === away.team.id ? away.team : id === home.team.id ? home.team : undefined;
  const awayColor = courtColor(away.team.color);
  const homeColor = courtColor(home.team.color);
  const clockText = /halftime/i.test(game.statusDetail)
    ? "Halftime"
    : onBreak
      ? game.statusDetail
      : `${periodName(game.period, rules.periods)} ${game.clock}`.trim();
  const spread = game.odds?.spread;
  const favorite = spread == null || spread === 0 ? null : spread < 0 ? home.team : away.team;
  const spreadLabel =
    spread == null
      ? "—"
      : spread === 0
        ? "PK"
        : `-${Math.abs(spread).toFixed(1).replace(/\.0$/, "")}`;

  // Away shoots at the right basket, home at the left (like the NFL field's drive arrow).
  const colorOf = (teamId?: string) => (teamId === away.team.id ? awayColor : homeColor);
  const spot = (teamId: string, x: number, y: number, value: number) => {
    const { depth, off } = shotPoint(x, y, value, court);
    return teamId === away.team.id ? { x: W - depth, y: MID + off } : { x: depth, y: MID - off };
  };
  const hoop = (teamId: string) => ({ x: teamId === away.team.id ? W - HOOP_X : HOOP_X, y: MID });
  let feature:
    | {
        x: number;
        y: number;
        color: string;
        filled: boolean;
        big: string;
        small?: string;
        from?: { x: number; y: number };
      }
    | undefined;
  if (action?.kind === "shot") {
    const at = spot(action.teamId, action.x, action.y, action.value);
    feature = {
      ...at,
      color: colorOf(action.teamId),
      filled: action.made,
      big: `${nameOf(action.shooterId)} ${action.made ? `+${action.value}` : "miss"}`.trim(),
      small: action.assistId
        ? `AST ${nameOf(action.assistId)}`
        : action.blockId
          ? `BLK ${nameOf(action.blockId)}`
          : undefined,
    };
  } else if (action?.kind === "free throw") {
    feature = {
      x: action.teamId === away.team.id ? W - PAINT_LEN : PAINT_LEN,
      y: MID,
      color: colorOf(action.teamId),
      filled: action.made,
      big: `${nameOf(action.shooterId)} FT ${action.label}`.trim(),
      small: action.made ? "Good" : "Missed",
    };
  } else if (action?.kind === "rebound" && action.shot) {
    // ESPN places a rebound at the missed shot's spot: draw it off the rim, toward that shot
    const from = spot(action.shot.teamId, action.shot.x, action.shot.y, 2);
    const h = hoop(action.shot.teamId);
    const d = Math.hypot(from.x - h.x, from.y - h.y) || 1;
    const r = Math.min(60, d);
    feature = {
      x: h.x + ((from.x - h.x) / d) * r,
      y: h.y + ((from.y - h.y) / d) * r,
      color: colorOf(action.teamId),
      filled: true,
      big: action.reboundId ? `${nameOf(action.reboundId)} rebound` : "Team rebound",
      small: action.offensive ? "Offensive" : "Defensive",
      from,
    };
  }
  const lastTeam = teamFor(last?.teamId);
  const runTeam = teamFor(run?.teamId);

  // Same sizes as the NFL live scoreboard and the NBA final header.
  const side = (s: typeof away, i: number) => (
    <div className={`flex items-center gap-3 sm:gap-6 ${i === 1 ? "flex-row-reverse" : ""}`}>
      {timeoutCount ? (
        <TimeoutDots
          remaining={i === 0 ? timeouts.away : timeouts.home}
          total={Math.max(timeoutCount, i === 0 ? timeouts.away : timeouts.home)}
        />
      ) : null}
      <Link
        to={league === "cbb" ? "/cbb/teams/$teamId" : "/nba/teams/$teamId"}
        params={{ teamId: s.team.id }}
        className="group flex flex-col items-center gap-1 text-center"
      >
        <NbaLogo
          team={s.team}
          className="size-10 transition-transform group-hover:scale-105 sm:size-14"
        />
        <span className="font-mono text-xs text-mute group-hover:text-acc">{s.record ?? ""}</span>
      </Link>
      <span className="font-mono text-3xl font-bold tabular-nums sm:text-5xl">{s.score ?? 0}</span>
    </div>
  );

  return (
    <Panel className="mb-6">
      <div className="mx-auto flex max-w-2xl items-center justify-between">
        {side(away, 0)}
        <div className="flex flex-col items-center justify-center gap-1.5 px-2 text-center">
          {badge ? (
            <span className="whitespace-nowrap rounded border border-win/30 bg-win/10 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-win">
              {badge}
            </span>
          ) : null}
          <span
            className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-win sm:text-sm"
            suppressHydrationWarning
          >
            <span className="size-2 animate-pulse rounded-full bg-win" />
            {clockText}
          </span>
          {shotClock !== null ? (
            <span
              className="font-mono text-[10px] uppercase tracking-wider text-mute"
              title="Estimated from the play-by-play (ESPN doesn't report the shot clock)"
            >
              Shot clock ~{shotClock}
            </span>
          ) : null}
        </div>
        {side(home, 1)}
      </div>

      <div
        className="mx-auto mt-4 max-w-2xl overflow-hidden rounded-lg border p-3"
        style={{
          borderColor: "var(--court-edge)",
          background: "color-mix(in oklch, var(--court) 70%, black)",
        }}
      >
        <div className="mb-2 flex flex-col gap-1 font-mono text-[11px] sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          {last ? (
            <span className="flex min-w-0 items-center gap-1.5">
              {lastTeam ? <NbaLogo team={lastTeam} className="size-4 sm:size-5" /> : null}
              <span className="font-semibold text-foreground">Last play</span>
              <span className="text-mute">·</span>
              <span className="truncate text-foreground/90">{last.text}</span>
            </span>
          ) : (
            <span className="text-mute">Waiting for the first play</span>
          )}
          {run && runTeam ? (
            <span
              className="shrink-0 font-semibold uppercase tracking-wider"
              style={{ color: run.teamId === away.team.id ? awayColor : homeColor }}
            >
              <TeamIcon team={runTeam} /> {run.points}-0 run
            </span>
          ) : null}
        </div>

        <svg
          viewBox={`0 0 ${W} ${VH}`}
          className="block w-full text-foreground"
          role="img"
          aria-label="Court with this period's shots and the latest action"
        >
          <rect width={W} height={VH} rx={8} fill="var(--court)" />
          <Basket side="left" color={homeColor} court={court} />
          <Basket side="right" color={awayColor} court={court} />
          <line x1={W / 2} x2={W / 2} y1={0} y2={VH} {...LINE} />
          <circle cx={W / 2} cy={MID} r={FT_RADIUS} {...LINE} />
          {!onBreak ? (
            <foreignObject x={W / 2 - 36} y={MID - 36} width={72} height={72}>
              <NbaLogo team={home.team} className="size-full opacity-85" />
            </foreignObject>
          ) : null}
          <rect x={1} y={1} width={W - 2} height={VH - 2} rx={8} {...LINE} />

          {shots.map((x) => {
            const at = spot(x.teamId, x.x, x.y, x.three ? 3 : 2);
            const c = colorOf(x.teamId);
            return (
              <circle
                key={x.id}
                cx={at.x}
                cy={at.y}
                r={7}
                fill={x.made ? c : "none"}
                fillOpacity={0.45}
                stroke={c}
                strokeOpacity={0.6}
                strokeWidth={2}
              />
            );
          })}

          {feature ? (
            <g>
              {feature.from ? (
                <>
                  <circle
                    cx={feature.from.x}
                    cy={feature.from.y}
                    r={9}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity={0.6}
                    strokeWidth={2}
                  />
                  <line
                    x1={feature.from.x}
                    y1={feature.from.y}
                    x2={feature.x}
                    y2={feature.y}
                    stroke="currentColor"
                    strokeOpacity={0.5}
                    strokeWidth={2}
                    strokeDasharray="6 6"
                  />
                </>
              ) : null}
              <circle
                cx={feature.x}
                cy={feature.y}
                r={14}
                fill="none"
                stroke="currentColor"
                strokeOpacity={0.5}
                strokeWidth={2}
              >
                <animate attributeName="r" values="14;30;14" dur="1.6s" repeatCount="indefinite" />
              </circle>
              <circle
                cx={feature.x}
                cy={feature.y}
                r={13}
                fill={feature.filled ? feature.color : "var(--court)"}
                stroke={feature.filled ? "currentColor" : feature.color}
                strokeOpacity={0.9}
                strokeWidth={feature.filled ? 2.5 : 4}
              />
              <text
                x={feature.x + (feature.x > W / 2 ? -24 : 24)}
                y={feature.y + (feature.y > VH - 70 ? -26 : 10)}
                textAnchor={feature.x > W / 2 ? "end" : "start"}
                fontSize={30}
                fontWeight={800}
                fill="currentColor"
                className="font-disp"
              >
                {feature.big}
                {feature.small ? (
                  <tspan
                    x={feature.x + (feature.x > W / 2 ? -24 : 24)}
                    dy={30}
                    fontSize={22}
                    fontWeight={600}
                    fillOpacity={0.75}
                  >
                    {feature.small}
                  </tspan>
                ) : null}
              </text>
            </g>
          ) : null}

          {onBreak ? (
            <g>
              <rect width={W} height={VH} rx={8} fill="var(--bg)" fillOpacity={0.55} />
              <text
                x={W / 2}
                y={MID + 26}
                textAnchor="middle"
                fontSize={78}
                fontWeight={800}
                letterSpacing={6}
                fill="currentColor"
                className="font-disp uppercase"
              >
                {/halftime/i.test(game.statusDetail) ? "Halftime" : (badge ?? "Break")}
              </text>
            </g>
          ) : null}
        </svg>
      </div>

      {!onBreak && box.length ? (
        <div className="mx-auto mt-3 grid max-w-2xl gap-2 sm:grid-cols-2">
          {[away, home].map((side) => {
            const team = box.find((t) => t.teamId === side.team.id);
            const ptsAt = team?.labels.indexOf("PTS") ?? -1;
            const ids = floor.get(side.team.id) ?? [];
            return (
              <div key={side.team.id} className="rounded-md border border-line/10 px-2.5 py-2">
                <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-mute">
                  <NbaLogo team={side.team} className="size-4" />
                  On the floor
                </p>
                <ul className="grid grid-cols-5 gap-1 text-center">
                  {ids.map((id) => {
                    const p = people.get(id);
                    if (!p) return null;
                    const hot = action?.play.who?.includes(id);
                    return (
                      <li
                        key={id}
                        className={`min-w-0 rounded px-0.5 py-1 ${hot ? "bg-acc/10 ring-1 ring-acc/30" : ""}`}
                      >
                        <span className="block font-mono text-[10px] text-faint">
                          #{p.jersey ?? ""}
                        </span>
                        <span className="block truncate text-[11px] font-semibold">
                          {lastName(p.name)}
                        </span>
                        {ptsAt >= 0 ? (
                          <span className="block font-mono text-[10px] tabular-nums text-mute">
                            {p.stats[ptsAt] ?? "0"} pts
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-line/10 pt-3 font-mono text-[11px] text-mute">
        <span>Spread:</span>
        {favorite ? (
          <span className="inline-flex items-center gap-1">
            <NbaLogo team={favorite} className="size-4" />
            <span className="font-semibold text-foreground">{spreadLabel}</span>
          </span>
        ) : (
          <span className="font-semibold text-foreground">{spreadLabel}</span>
        )}
        <span>·</span>
        <span>
          O/U: <span className="font-semibold text-foreground">{game.odds?.total ?? "—"}</span>
        </span>
        {game.broadcast ? (
          <>
            <span>·</span>
            <span>{game.broadcast}</span>
          </>
        ) : null}
      </div>
    </Panel>
  );
}

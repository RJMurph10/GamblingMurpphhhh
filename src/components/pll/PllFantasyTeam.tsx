/** A weekly fantasy team: seven slots, a 200-coin cap, projected points, and what the team scored. */
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { FantasyLogo, points } from "@/components/pll/PllFantasyBits";
import { fantasyLine, fantasyWeeks } from "@/lib/pll/fantasy";
import {
  bestLineup,
  FANTASY_CAP,
  FANTASY_SLOTS,
  fantasyPool,
  latestWeek,
  teamSeasons,
  type FantasyPick,
} from "@/lib/pll/fantasy-team";

type Team = (string | null)[];
const EMPTY: Team = FANTASY_SLOTS.map(() => null);
const keyOf = (season: number, week: string) => `pll-fantasy-team:${season}:${week}`;

function load(season: number, week: string): Team {
  try {
    const v = JSON.parse(window.localStorage.getItem(keyOf(season, week)) ?? "null");
    if (Array.isArray(v) && v.length === EMPTY.length)
      return v.map((x) => (typeof x === "string" ? x : null));
  } catch {
    // no storage or a broken copy: start with an empty team
  }
  return EMPTY;
}
function save(season: number, week: string, team: Team) {
  try {
    window.localStorage.setItem(keyOf(season, week), JSON.stringify(team));
  } catch {
    // the team still works, it just won't be remembered
  }
}

function Coins({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap tabular-nums ${className}`}>
      {n}
      <svg viewBox="0 0 20 14" className="h-3 w-4" role="img" aria-label="coins">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <ellipse cx="10" cy="5" rx="8.5" ry="4" />
          <path d="M1.5 5v4c0 2.2 3.8 4 8.5 4s8.5-1.8 8.5-4V5" />
        </g>
      </svg>
    </span>
  );
}

export function PllFantasyTeam() {
  const seasons = useMemo(() => teamSeasons(), []);
  const [season, setSeason] = useState(seasons[0]);
  const [week, setWeek] = useState(() => latestWeek(seasons[0]));
  const [team, setTeam] = useState<Team>(() => load(seasons[0], latestWeek(seasons[0])));
  const [slot, setSlot] = useState<number | null>(null);
  const weeks = useMemo(() => [...fantasyWeeks(season)].reverse(), [season]);
  const pool = useMemo(() => fantasyPool(season, week), [season, week]);
  const picks = team.map((s) => pool.find((p) => p.id === s) ?? null);
  const sum = (f: (p: FantasyPick) => number) => picks.reduce((t, p) => t + (p ? f(p) : 0), 0);
  const left = FANTASY_CAP - sum((p) => p.price);

  const go = (y: number, w: string) => {
    setSeason(y);
    setWeek(w);
    setTeam(load(y, w));
    setSlot(null);
  };
  const change = (next: Team) => {
    setTeam(next);
    save(season, week, next);
    setSlot(null);
  };
  const put = (i: number, id: string | null) => change(team.map((s, k) => (k === i ? id : s)));

  if (slot != null)
    return (
      <Picker
        season={season}
        slot={slot}
        pool={pool.filter((p) => !picks.some((x, i) => x?.slug === p.slug && i !== slot))}
        current={picks[slot]}
        budget={left + (picks[slot]?.price ?? 0)}
        onPick={(id) => put(slot, id)}
        onBack={() => setSlot(null)}
      />
    );
  return (
    <>
      <SeasonSelect
        value={String(season)}
        onChange={(v) => go(Number(v), latestWeek(Number(v)))}
        options={seasons.map((y) => ({ value: String(y), label: `${y} Season` }))}
      />
      <div className="mb-3 flex items-center gap-2">
        <select
          value={week}
          onChange={(e) => go(season, e.target.value)}
          aria-label="Week"
          className="h-10 min-w-0 flex-1 rounded-lg border border-line/15 bg-panel px-2 text-base outline-none focus-visible:border-acc sm:text-sm"
        >
          {weeks.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => change(bestLineup(pool).map((p) => p?.id ?? null))}
          className="h-10 rounded-lg border border-acc/60 px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-acc"
        >
          Auto-fill
        </button>
        <button
          type="button"
          disabled={!picks.some(Boolean)}
          onClick={() => change(EMPTY)}
          className="h-10 rounded-lg border border-line/15 px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-mute disabled:opacity-40"
        >
          Clear
        </button>
      </div>
      <div className="glass mb-3 grid grid-cols-3 divide-x divide-line/15 py-3 text-center">
        <div>
          <p
            className={`flex justify-center gap-1 text-lg font-bold ${left < 0 ? "text-loss" : "text-win"}`}
          >
            <Coins n={left} /> left
          </p>
          <p className="text-xs text-mute">{FANTASY_CAP} cap</p>
        </div>
        <div>
          <p className="text-lg font-bold tabular-nums">{sum((p) => p.projection).toFixed(1)}</p>
          <p className="text-xs text-mute">Projected</p>
        </div>
        <div>
          <p className="text-lg font-bold tabular-nums">
            {sum((p) => p.points)
              .toFixed(1)
              .replace("-", "−")}
          </p>
          <p className="text-xs text-mute">Total</p>
        </div>
      </div>
      <ul className="space-y-2">
        {FANTASY_SLOTS.map((s, i) => {
          const p = picks[i];
          return (
            <li key={i} className="glass flex items-center gap-3 px-3 py-2.5">
              <div className="grid w-9 shrink-0 justify-items-center gap-1">
                <span className="font-mono text-xs font-semibold text-mute">{s.label}</span>
                <span className="grid size-6 place-items-center overflow-hidden">
                  {p ? <FantasyLogo season={season} team={p.teamId} /> : null}
                </span>
              </div>
              {p ? (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2">
                      <Link
                        to="/pll/players/$playerId"
                        params={{ playerId: p.slug }}
                        className="font-medium hover:text-acc"
                      >
                        {p.name}
                      </Link>
                      <Coins n={p.price} className="text-xs text-win" />
                    </p>
                    <p className="font-mono text-[10px] text-mute">
                      {p.game ? `Game ${p.game} · ` : ""}
                      {fantasyLine(p.stats)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-bold">{points(p.points)}</p>
                    <p className="text-xs text-mute">{p.projection.toFixed(1)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSlot(i)}
                    aria-label={`Change ${p.name}`}
                    className="grid h-10 w-7 shrink-0 place-items-center text-mute hover:text-acc"
                  >
                    <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
                      <path
                        d="M7.5 5l5 5-5 5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSlot(i)}
                  className="h-10 flex-1 text-left text-sm font-medium text-acc"
                >
                  + Add {s.name === "attackman" ? "an" : "a"} {s.name}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-faint">
        Bold is what he scored; under it is his projection. Projections are ours, from games before
        that week. Prices follow the PLL app&apos;s pattern but aren&apos;t its prices. When a club
        plays twice in a week, each game is its own pick. Teams are saved on this device.
      </p>
    </>
  );
}

function Picker({
  season,
  slot,
  pool,
  current,
  budget,
  onPick,
  onBack,
}: {
  season: number;
  slot: number;
  pool: FantasyPick[];
  current: FantasyPick | null;
  /** Coins free for this slot. */
  budget: number;
  onPick: (id: string | null) => void;
  onBack: () => void;
}) {
  const [search, setSearch] = useState("");
  const s = FANTASY_SLOTS[slot];
  const q = search.trim().toLowerCase();
  const rows = pool.filter(
    (p) =>
      (s.pos as readonly string[]).includes(p.pos) &&
      (!q || p.name.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)),
  );
  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-10 rounded-lg border border-line/15 px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-mute hover:text-foreground"
        >
          Back
        </button>
        <h2 className="min-w-0 flex-1 text-sm font-medium">
          Pick a{s.name === "attackman" ? "n" : ""} {s.name}
        </h2>
        <span className="flex gap-1 text-sm font-bold text-win">
          <Coins n={budget} /> to spend
        </span>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search player or team"
        aria-label="Search player or team"
        className="mb-3 h-10 w-full rounded-lg border border-line/15 bg-transparent px-3 text-base outline-none placeholder:text-faint focus-visible:border-acc sm:text-sm"
      />
      {current ? (
        <button
          type="button"
          onClick={() => onPick(null)}
          className="mb-3 h-10 w-full rounded-lg border border-line/15 text-sm text-mute hover:text-foreground"
        >
          Remove {current.name}
        </button>
      ) : null}
      <ul className="glass divide-y divide-line/5 overflow-hidden">
        {rows.length ? (
          rows.map((p) => {
            const over = p.price > budget;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  disabled={over}
                  onClick={() => onPick(p.id)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-line/5 disabled:opacity-40"
                >
                  <span className="grid size-6 shrink-0 place-items-center overflow-hidden">
                    <FantasyLogo season={season} team={p.teamId} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-sm font-medium ${p.id === current?.id ? "text-acc" : ""}`}
                    >
                      {p.name}
                    </span>
                    <span className="block font-mono text-[10px] text-mute">
                      {p.pos}
                      {p.game ? ` · Game ${p.game}` : ""}
                      {over ? " · too many coins" : ""}
                    </span>
                  </span>
                  <span className="text-right text-xs tabular-nums text-mute">
                    {p.projection.toFixed(1)} proj.
                  </span>
                  <Coins n={p.price} className="w-12 justify-end text-sm font-bold text-win" />
                </button>
              </li>
            );
          })
        ) : (
          <li className="p-6 text-center text-sm text-mute">No players match.</li>
        )}
      </ul>
    </>
  );
}

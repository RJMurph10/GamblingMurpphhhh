/**
 * The March Madness page, men's and women's: three brackets a year (safe, balanced, upsets), region by region. Past
 * years are a backtest, filled in from what was known before the first game; the coming one fills in on Selection
 * Sunday (scripts/bracket/bracket.py).
 */
import { useState } from "react";
import raw from "@/data/shared/brackets.json";
import { PageTitle, Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import { SeasonSelect } from "@/components/shared/SeasonSelect";
import { TeamIcon } from "@/components/shared/TeamText";
import {
  advanced,
  favoritesAverage,
  finalFour,
  leagueKey,
  MAX_POINTS,
  pairOf,
  pointsOf,
  recordOf,
  roundStart,
  VERSIONS,
  yearsOf,
  type BracketData,
  type BracketEntry,
  type BracketLeague,
  type Version,
} from "@/lib/shared/bracket";
import { collegeLogo } from "@/lib/shared/college-logos";

const DATA = raw as unknown as BracketData;
const NEXT = { year: 2027, day: "March 14" };
const LABEL: Record<Version, string> = { safe: "Safe", balanced: "Balanced", upsets: "Upsets" };
const ABOUT: Record<Version, string> = {
  safe: "The most points on average. Best for a small pool.",
  balanced: "Built to win a pool of about 50, so it can pass on the most popular champion.",
  upsets: "Built for a pool of hundreds, always with a different champion than the safe one.",
};
const ROUNDS = ["First round", "Second round", "Sweet 16", "Elite Eight"];
const pct = (n: number) => (n > 0 && n < 1 ? "<1%" : `${Math.round(n)}%`);

function Logo({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <TeamIcon
      team={{
        abbr: name.slice(0, 4),
        name,
        logo: collegeLogo(`https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png`),
      }}
      className={className}
    />
  );
}

function Tabs<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode; name: string }[];
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mb-4 flex gap-1 rounded-lg border border-line/10 bg-panel p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          aria-label={o.name}
          onClick={() => onChange(o.value)}
          className={`flex min-h-9 flex-1 items-center justify-center rounded-md px-2 text-xs font-semibold transition-colors ${
            o.value === value ? "bg-acc text-black" : "text-mute hover:text-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One team's line in a game: picked teams are bold, and once it's played green if they won and red if not. */
function Side({
  entry,
  team,
  round,
  picked,
}: {
  entry: BracketEntry;
  team: number;
  round: number;
  picked: boolean;
}) {
  const [id, name, seed] = entry.teams[team]!;
  const won = picked ? advanced(entry, round, team) : null;
  const color = !picked
    ? "text-faint"
    : won === null
      ? "font-semibold text-foreground"
      : won
        ? "font-semibold text-win"
        : "font-semibold text-loss line-through";
  return (
    <div className="flex h-7 items-center gap-1.5 px-2 text-xs">
      <span className="w-4 shrink-0 text-right font-mono text-[10px] text-faint">{seed}</span>
      <Logo id={id} name={name} className="size-4" />
      <span className={`min-w-0 flex-1 truncate ${color}`}>{name}</span>
      {picked ? (
        <span className="font-mono text-[10px] tabular-nums text-mute">
          {pct(entry.reach[team]![round]!)}
        </span>
      ) : null}
    </div>
  );
}

function GameBox({
  entry,
  picks,
  round,
  i,
}: {
  entry: BracketEntry;
  picks: number[];
  round: number;
  i: number;
}) {
  const winner = picks[roundStart(round) + i];
  return (
    <div className="divide-y divide-line/10 rounded-md border border-line/10 bg-panel">
      {pairOf(picks, round, i).map((t) => (
        <Side key={t} entry={entry} team={t} round={round} picked={t === winner} />
      ))}
    </div>
  );
}

function Region({
  entry,
  picks,
  region,
}: {
  entry: BracketEntry;
  picks: number[];
  region: number;
}) {
  return (
    <div className="overflow-x-auto p-4">
      <div className="flex w-max gap-3">
        {ROUNDS.map((title, round) => {
          const games = 8 >> round;
          return (
            <div key={title} className="flex w-44 flex-col">
              <p className="label-mono mb-2">{title}</p>
              <div className="flex flex-1 flex-col justify-around gap-2">
                {Array.from({ length: games }, (_, g) => (
                  <GameBox
                    key={g}
                    entry={entry}
                    picks={picks}
                    round={round}
                    i={region * games + g}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FinalFour({ entry, picks }: { entry: BracketEntry; picks: number[] }) {
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-3">
      {[
        { title: "Semifinals", round: 4, games: [0, 1] },
        { title: "Championship", round: 5, games: [0] },
      ].map((r) => (
        <div key={r.title}>
          <p className="label-mono mb-2">{r.title}</p>
          <div className="space-y-2">
            {r.games.map((i) => (
              <GameBox key={i} entry={entry} picks={picks} round={r.round} i={i} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Upcoming({ league }: { league: BracketLeague }) {
  const now = DATA.now[leagueKey(league)];
  return (
    <>
      <Panel className="mb-4">
        <p className="text-sm">
          The {NEXT.year} brackets fill in once the field is set on Selection Sunday, {NEXT.day}.
          Pick a past year above to see how each version did.
        </p>
      </Panel>
      {now ? (
        <Panel padded={false}>
          <PanelHeader
            title="Strongest right now"
            aside={
              <span className="text-xs text-mute">
                Through{" "}
                {new Date(`${now.day}T12:00:00Z`).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </span>
            }
          />
          <ol className="divide-y divide-line/10">
            {now.teams.map(([id, name, rating], i) => (
              <li key={id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <span className="w-5 text-right font-mono text-xs text-faint">{i + 1}</span>
                <Logo id={id} name={name} className="size-6" />
                <span className="flex-1">{name}</span>
                <span className="font-mono tabular-nums">+{rating.toFixed(1)}</span>
              </li>
            ))}
          </ol>
          <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
            Points better than an average team this season. The order also counts last season&apos;s
            rating.
          </p>
        </Panel>
      ) : null}
    </>
  );
}

function History({ league }: { league: BracketLeague }) {
  const rows = VERSIONS.map((v) => ({ v, r: recordOf(DATA, league, v) }));
  const years = rows[0]!.r.years;
  const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(Math.round(n))}`;
  const base = favoritesAverage(DATA, league);
  return (
    <Panel padded={false} className="mt-4">
      <PanelHeader title={`All ${years} tournaments`} aside={<Backtest />} />
      <table className="w-full text-sm">
        <thead>
          <tr className="label-mono text-left">
            <th className="px-4 py-2 font-normal">Version</th>
            <th className="px-2 py-2 text-right font-normal">Points</th>
            <th className="px-2 py-2 text-right font-normal">Vs seeds</th>
            <th className="px-2 py-2 text-right font-normal">Champ</th>
            <th className="px-4 py-2 text-right font-normal">Final 4</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line/10">
          {rows.map(({ v, r }) => (
            <tr key={v} className="tabular-nums">
              <td className="px-4 py-2">{LABEL[v]}</td>
              <td className="px-2 py-2 text-right font-mono">{Math.round(r.points)}</td>
              <td
                className={`px-2 py-2 text-right font-mono ${r.points >= base ? "text-win" : "text-loss"}`}
              >
                {signed(r.points - base)}
              </td>
              <td className="px-2 py-2 text-right font-mono">
                {r.champions}/{years}
              </td>
              <td className="px-4 py-2 text-right font-mono">
                {r.finalFour}/{4 * years}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
        Average points a year out of {MAX_POINTS.toLocaleString("en-US")} (10-20-40-80-160-320).
        Seeds means taking the better seed every time, which averaged {Math.round(base)}. Each year
        only uses what was known before its first game.
      </p>
    </Panel>
  );
}

const Backtest = () => (
  <span className="rounded-md bg-line/10 px-2 py-0.5 text-[11px] text-mute">Backtest</span>
);

export function BracketPage({ league }: { league: BracketLeague }) {
  const past = yearsOf(DATA, league);
  const years = past.includes(NEXT.year) ? past : [NEXT.year, ...past];
  const [year, setYear] = useState(years[0]!);
  const [version, setVersion] = useState<Version>("safe");
  const [part, setPart] = useState(0);
  const entry = DATA.past[leagueKey(league) + year];
  const picks = entry?.picks[version];
  const champion = entry && picks ? entry.teams[picks[62]!]! : null;
  const points = entry?.results && picks ? pointsOf(picks, entry.results) : null;
  const four = entry?.results && picks ? finalFour(entry.results) : null;
  const winner = entry?.results ? entry.teams[entry.results[62]!]! : null;
  return (
    <>
      <PageTitle
        eyebrow={league === "cbb" ? "Men's college basketball" : "Women's college basketball"}
        title="Bracket"
      />
      <SeasonSelect
        label="Year"
        value={String(year)}
        onChange={(v) => setYear(Number(v))}
        options={years.map((y) => ({ value: String(y), label: `${y} tournament` }))}
      />
      {entry && picks && champion ? (
        <>
          <Tabs
            label="Version"
            value={version}
            onChange={setVersion}
            options={VERSIONS.map((v) => ({ value: v, label: LABEL[v], name: LABEL[v] }))}
          />
          <p className="mb-4 text-sm text-mute">{ABOUT[version]}</p>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <Panel>
              <p className="label-mono">Our champion</p>
              <p className="mt-2 flex items-center gap-2 font-semibold">
                <Logo id={champion[0]} name={champion[1]} className="size-7" />
                <span className="min-w-0 truncate">{champion[1]}</span>
              </p>
              <p className="mt-1 text-xs text-mute">
                {pct(entry.reach[picks[62]!]![5]!)} to win it all
              </p>
            </Panel>
            {winner ? (
              <Panel>
                <p className="label-mono">Who won</p>
                <p className="mt-2 flex items-center gap-2 font-semibold">
                  <Logo id={winner[0]} name={winner[1]} className="size-7" />
                  <span className="min-w-0 truncate">{winner[1]}</span>
                </p>
                <p className="mt-1 text-xs text-mute">
                  We gave them {pct(entry.reach[entry.results![62]!]![5]!)}
                </p>
              </Panel>
            ) : null}
            {points !== null ? (
              <StatCard
                label="Points"
                value={points.toLocaleString("en-US")}
                note={`Seeds got ${entry.favorites?.toLocaleString("en-US")}`}
                tone={points >= (entry.favorites ?? 0) ? "win" : "loss"}
              />
            ) : null}
            {four ? (
              <StatCard
                label="Final Four"
                value={`${finalFour(picks).filter((t) => four.includes(t)).length} of 4`}
                note="teams right"
              />
            ) : null}
          </div>
          <Tabs
            label="Part of the bracket"
            value={part}
            onChange={setPart}
            options={[
              ...[0, 1, 2, 3].map((r) => {
                const [id, name] = entry.teams[16 * r]!;
                return {
                  value: r,
                  name: `${name}'s region`,
                  label: <Logo id={id} name={name} className="size-6" />,
                };
              }),
              { value: 4, name: "Final Four", label: "Final 4" },
            ]}
          />
          <Panel padded={false}>
            <PanelHeader
              title={part === 4 ? "Final Four" : `${entry.teams[16 * part]![1]}'s region`}
              aside={entry.results ? <Backtest /> : null}
            />
            {part === 4 ? (
              <FinalFour entry={entry} picks={picks} />
            ) : (
              <Region entry={entry} picks={picks} region={part} />
            )}
            <p className="border-t border-line/10 px-4 py-3 text-xs text-mute">
              The percent is the team&apos;s chance, before the tournament, of getting through that
              round.
            </p>
          </Panel>
        </>
      ) : (
        <Upcoming league={league} />
      )}
      <History league={league} />
    </>
  );
}

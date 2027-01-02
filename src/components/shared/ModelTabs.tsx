/**
 * The bottom half of every model page, the same for each sport: under the six boxes, two big tabs. Lines has the
 * moneyline, spread and total picks; Props has the player-prop picks by stat group. Each tab shows the record
 * and what its picks have in common, then the next picks, then graded ones.
 */
import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BestBetsNow, type BestBetItem } from "@/components/shared/BestBetsNow";
import {
  BookedPrice,
  LinePrice,
  PropPrice,
  WhereLine,
  WhereProp,
} from "@/components/shared/WhereToBet";
import { Panel, PanelHeader, StatCard } from "@/components/shared/booth";
import { limitOf } from "@/lib/shared/where-to-bet";
import { splitMatchup, type LogoLeague } from "@/lib/shared/team-logos";
import type { ShopLeague } from "@/lib/shared/best-lines";
import {
  bestPicks,
  bookedAt,
  inCommon,
  modelBoxes,
  recordText,
  ruleRows,
  onePickAGame,
  splitPicks,
  tally,
  unitsText,
  winShare,
  type GameRef,
  type LineMarket,
  type LinePick,
  type RuleRow,
  type Tally,
} from "@/lib/shared/model-tabs";
import {
  groupOf,
  mergePropPicks,
  oneSideAProp,
  propGroups,
  propsInCommon,
  propTally,
  type PropPick,
  type PropSport,
} from "@/lib/shared/prop-picks";

const PAGE = 10;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "PK");
const tone = (u: number) => (u > 0 ? "text-win" : u < 0 ? "text-loss" : "text-mute");
const starText = (n: number) => "★".repeat(n);
const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString([], {
        weekday: "short",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
const day = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" }) : "";

/** The six boxes on top of every model page. */
export function ModelBoxes({ picks, spreadName }: { picks: LinePick[]; spreadName?: string }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
      {modelBoxes(picks, spreadName).map((b) => (
        <StatCard key={b.label} {...b} />
      ))}
    </div>
  );
}

/** `big`: the Team / Players switch from the team pages. Otherwise their underlined tabs. */
function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  big,
}: {
  tabs: { id: T; name: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  big?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={
        big
          ? "flex gap-1 rounded-lg border border-line/10 bg-panel p-1"
          : "flex justify-between overflow-x-auto border-b border-line/10"
      }
    >
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={
              big
                ? `flex-1 rounded-md px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                    on ? "bg-acc text-black" : "text-mute hover:text-foreground"
                  }`
                : `flex-1 whitespace-nowrap border-b-2 px-1 py-2.5 text-[13px] font-medium transition-colors ${
                    on
                      ? "border-acc text-foreground"
                      : "border-transparent text-mute hover:text-foreground"
                  }`
            }
          >
            {t.name}
          </button>
        );
      })}
    </div>
  );
}

function RecordRow({
  name,
  t,
  sub,
  strong,
}: {
  name: ReactNode;
  t: Tally;
  sub?: ReactNode;
  strong?: boolean;
}) {
  const s = winShare(t);
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5">
      <div className="min-w-0 text-sm">
        <p className={strong ? "font-semibold" : ""}>{name}</p>
        {sub}
      </div>
      <p className="shrink-0 text-right font-mono text-[13px] tabular-nums">
        {recordText(t)}
        <span className="block text-[11px] text-mute">
          {s === null ? "no results yet" : `${s.toFixed(1)}%`}
          {t.n ? <span className={`ml-1.5 ${tone(t.u)}`}>{unitsText(t.u)}</span> : null}
        </span>
      </p>
    </li>
  );
}

function Rules({ rows }: { rows: RuleRow[] }) {
  if (!rows.length) return null;
  return (
    <>
      <p className="label-mono border-t border-line/10 px-4 pt-3">By rule</p>
      <ul className="divide-y divide-line/5">
        {rows.map((r) => {
          // a rule with only backtests this season shows them, marked
          const back = !(r.live.w + r.live.l) && r.back.w + r.back.l > 0;
          return (
            <RecordRow
              key={r.id}
              name={
                <>
                  {r.stars ? <span className="mr-1 text-acc">{starText(r.stars)}</span> : null}
                  {r.name}
                </>
              }
              t={back ? r.back : r.live}
              sub={
                <p className="mt-0.5 font-mono text-[10px] leading-relaxed text-faint">
                  {[
                    r.stars ? "" : "Tracked",
                    back ? "Backtest" : "",
                    !back && r.back.w + r.back.l
                      ? `backtest ${recordText(r.back)} ${unitsText(r.back.u)}`
                      : "",
                    r.past
                      ? `all seasons ${r.past.won.toLocaleString("en-US")}-${r.past.lost.toLocaleString("en-US")}, ${r.past.roi > 0 ? "+" : ""}${r.past.roi.toFixed(1)}%`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              }
            />
          );
        })}
      </ul>
    </>
  );
}

function More({ total, shown, onClick }: { total: number; shown: number; onClick: () => void }) {
  if (total <= PAGE) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full border-t border-line/10 px-4 py-3 text-center font-mono text-[11px] uppercase tracking-wider text-acc hover:bg-line/5"
    >
      {shown < total ? `Show more (${total - shown} left)` : "Show fewer"}
    </button>
  );
}

const Chip = ({ children }: { children: ReactNode }) => (
  <span className="rounded border border-line/20 px-1 font-mono text-[9px] uppercase tracking-wider text-faint">
    {children}
  </span>
);

function ResultText({ r, units, priced }: { r: string; units: number; priced: boolean }) {
  const color =
    r === "win"
      ? "text-win"
      : r === "loss"
        ? "text-loss"
        : r === "void"
          ? "text-void"
          : "text-mute";
  return (
    <span className={`font-mono text-[11px] uppercase ${color}`}>
      {r}
      {r === "win" || r === "loss" ? (
        <span className="ml-1 normal-case">{priced ? unitsText(units, 2) : ""}</span>
      ) : null}
    </span>
  );
}

type Logo = (g: GameRef, side: "away" | "home") => ReactNode;

/** The pick with its team's logo: "[logo] +7.5", "[logo] ML", "Over 44.5". */
function PickName({ p, logo }: { p: LinePick; logo?: Logo }) {
  if (p.side === "over" || p.side === "under")
    return (
      <>
        {p.side === "over" ? "Over" : "Under"} {p.line}
      </>
    );
  return (
    <>
      {logo?.(p.game, p.side) ?? p.game[p.side]}
      {p.market === "moneyline"
        ? "ML"
        : p.market === "total"
          ? `over ${p.line}`
          : signed(p.line ?? 0)}
    </>
  );
}

function LineRow({
  p,
  to,
  logo,
  league,
}: {
  p: LinePick;
  to: string;
  logo?: Logo;
  league: LogoLeague;
}) {
  const g = p.game;
  const s = g.status === "scheduled" ? null : g.score;
  const at = bookedAt(p) ?? { books: [], price: null };
  const teamTotal = p.market === "total" && (p.side === "home" || p.side === "away");
  const shop =
    p.game.names && !teamTotal
      ? {
          league,
          when: p.game.when,
          shop: { ...p.game.names, market: p.market, side: p.side },
          line: p.line,
        }
      : null;
  return (
    <li>
      <Link
        to={to as "/games/$gameId"}
        params={{ gameId: g.id }}
        className="flex items-start gap-3 px-4 py-2.5 hover:bg-line/5"
      >
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-sm font-semibold">
            {p.stars ? <span className="text-acc">{starText(p.stars)}</span> : null}
            <PickName p={p} logo={logo} />
            <span className="text-xs font-normal text-mute">
              {shop ? <LinePrice {...shop} {...at} /> : <BookedPrice {...at} />}
            </span>
            {p.tracked ? <Chip>Tracked</Chip> : null}
            {!p.stars && !p.tracked ? <Chip>Lean</Chip> : null}
            {p.backtest ? <Chip>Backtest</Chip> : null}
          </p>
          {shop && !p.result ? <WhereLine moved {...shop} /> : null}
          <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-mute">
            {logo?.(g, "away") ?? g.away}
            {s ? <span className="tabular-nums text-foreground">{s[0]}</span> : null}
            <span className="text-faint">@</span>
            {logo?.(g, "home") ?? g.home}
            {s ? <span className="tabular-nums text-foreground">{s[1]}</span> : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          {p.result ? (
            <ResultText r={p.result} units={p.units} priced={p.priced} />
          ) : (
            <span className="font-mono text-[11px] text-mute">{p.model}</span>
          )}
          <p suppressHydrationWarning className="mt-1 font-mono text-[10px] text-faint">
            {p.result ? day(g.when) : g.status === "live" ? "Live" : when(g.when)}
          </p>
        </div>
      </Link>
    </li>
  );
}

const STAT_UNITS: Record<string, string> = {
  "Pass yds": "passing yards",
  "Rec yds": "receiving yards",
  "Rush yds": "rushing yards",
  "Pass TDs": "passing TDs",
  "Rush+Rec yds": "rush + receiving yards",
  "Tackles+Ast": "tackles + assists",
  "Reb+Ast": "rebounds + assists",
  "FGs made": "field goals made",
};
const statName = (m: string) => STAT_UNITS[m] ?? m.toLowerCase();

function Matchup({ text, team }: { text: string; team?: (abbr: string) => ReactNode }) {
  const m = team ? splitMatchup(text) : null;
  if (!m) return <>{text}</>;
  return (
    <span className="inline-flex items-center gap-1">
      {team!(m[0])} {m[1]} {team!(m[2])}
    </span>
  );
}

function PropRow({
  p,
  team,
  league,
}: {
  p: PropPick;
  team?: (abbr: string) => ReactNode;
  league: LogoLeague;
}) {
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
          {p.stars ? <span className="font-mono text-acc">{starText(p.stars)}</span> : null}
          {team?.(p.team)}
          <span className="font-semibold">{p.player}</span>
          {p.tracked ? <Chip>Tracked</Chip> : null}
          {p.backtest ? <Chip>Backtest</Chip> : null}
        </p>
        <p className="mt-0.5 font-mono text-[12px]">
          {p.side === "over" ? "Over" : "Under"} {p.line} {statName(p.market)}
          <span className="ml-1.5 text-mute">
            {p.result ? (
              <BookedPrice books={p.book} price={p.price} />
            ) : (
              <PropPrice league={league} when={p.when} bet={p} price={p.price} books={p.book} />
            )}
          </span>
        </p>
        {p.result ? null : <WhereProp moved league={league} when={p.when} bet={p} limit={limitOf(p.note)} />}
        <p className="mt-1 flex flex-wrap items-center gap-x-1 font-mono text-[10px] text-faint">
          <Matchup text={p.game} team={team} />
          {p.note ? ` · ${p.note}` : ""}
        </p>
      </div>
      <div className="shrink-0 text-right">
        {p.result ? (
          <>
            <ResultText r={p.result} units={p.units} priced />
            {p.actual !== undefined && p.result !== "void" ? (
              <p className="mt-0.5 font-mono text-[11px] text-mute">had {p.actual}</p>
            ) : null}
          </>
        ) : null}
        <p suppressHydrationWarning className="mt-0.5 font-mono text-[10px] text-faint">
          {p.result ? day(p.when) : when(p.when)}
        </p>
      </div>
    </li>
  );
}

function PickList<T extends { key: string }>({
  title,
  aside,
  picks,
  empty,
  row,
}: {
  title: string;
  aside?: string;
  picks: T[];
  empty: string;
  row: (p: T) => ReactNode;
}) {
  const [n, setN] = useState(PAGE);
  return (
    <Panel padded={false}>
      <PanelHeader
        title={title}
        aside={aside ? <span className="label-mono">{aside}</span> : undefined}
      />
      {picks.length ? (
        <>
          <ul className="divide-y divide-line/5">{picks.slice(0, n).map(row)}</ul>
          <More
            total={picks.length}
            shown={Math.min(n, picks.length)}
            onClick={() => setN((x) => (x < picks.length ? x + 30 : PAGE))}
          />
        </>
      ) : (
        <p className="px-4 py-5 text-sm text-faint">{empty}</p>
      )}
    </Panel>
  );
}

export interface LinesTab {
  /** The sport, for logos in pick text. */
  league: LogoLeague;
  picks: LinePick[];
  /** "Puck line", "Run line". */
  spreadName?: string;
  loading?: boolean;
  /** The page also has Live results: the picks as they were posted. */
  posted?: boolean;
  /** How far ahead the next picks go. */
  days?: number;
  /** The game page's route, with $gameId. */
  to: string;
  logo?: Logo;
  /** The ★ list with the opener, the line now and the best book. */
  bestBets?: {
    items: BestBetItem[];
    footnote?: ReactNode;
    league?: ShopLeague;
  };
  /** Shown only on that market's tab. */
  extra?: Partial<Record<LineMarket, ReactNode>>;
  /** Everything about the lines model as a whole, under whichever market is open. */
  more?: ReactNode;
}
export interface PropsTab {
  sport: PropSport;
  picks: PropPick[];
  loading?: boolean;
  /** A player's team logo. */
  team?: (abbr: string) => ReactNode;
  extra?: Record<string, ReactNode>;
  more?: ReactNode;
  /** Why this sport has no prop picks. */
  none?: string;
}

function LinesView(o: LinesTab) {
  const [market, setMarket] = useState<LineMarket>("moneyline");
  const mine = o.picks.filter((p) => p.market === market);
  const every = mine.filter((p) => p.every);
  const best = bestPicks(mine);
  const { next, done } = splitPicks(onePickAGame(mine), (p) => p.game.when, o.days ?? 2.5);
  const spread = o.spreadName ?? "Spread";
  const name = market === "spread" ? spread : market === "total" ? "Total" : "Moneyline";
  const items = (o.bestBets?.items ?? []).filter((b) =>
    market === "moneyline" ? false : market === "spread" ? b.spread : !b.spread,
  );
  const upcoming = items.filter((b) => Date.parse(b.when) > Date.now());
  const row = (p: LinePick) => (
    <LineRow key={p.key} p={p} to={o.to} logo={o.logo} league={o.league} />
  );
  return (
    <>
      <Tabs
        label="Lines"
        value={market}
        onChange={setMarket}
        tabs={[
          { id: "moneyline", name: "Moneyline" },
          { id: "spread", name: spread },
          { id: "total", name: "Total" },
        ]}
      />
      <Panel padded={false}>
        <PanelHeader
          title={`${name} record`}
          aside={<span className="label-mono">1 unit a pick</span>}
        />
        <ul className="divide-y divide-line/5">
          <RecordRow name="Every game (leans, not bets)" t={tally(every)} strong />
          {best.list.length ? (
            <RecordRow
              name={best.backtest ? "★ Best bets, backtest" : "★ Best bets"}
              t={tally(best.list)}
              strong
            />
          ) : o.loading ? null : (
            <li className="px-4 py-2.5 text-sm text-mute">
              No ★ {name.toLowerCase()} picks this season yet.
            </li>
          )}
        </ul>
        {every.some((p) => p.result) ? (
          <>
            <p className="label-mono border-t border-line/10 px-4 pt-3">
              What the picks have in common
            </p>
            <ul className="divide-y divide-line/5">
              {inCommon(mine, market).map((x) => (
                <RecordRow key={x.name} name={x.name} t={x.t} />
              ))}
            </ul>
          </>
        ) : null}
        <Rules rows={ruleRows(mine)} />
        {o.posted ? (
          <p className="border-t border-line/10 px-4 py-3 text-[11px] text-faint">
            These replay the season with today&apos;s rules, each game from earlier games only. Live
            results, further down, has the picks as they were posted.
          </p>
        ) : null}
      </Panel>
      {upcoming.length ? (
        <BestBetsNow
          league={o.bestBets?.league}
          teams={o.league}
          items={upcoming}
          empty=""
          footnote={o.bestBets?.footnote}
        />
      ) : null}
      {o.extra?.[market]}
      <PickList
        key={`${market}-next`}
        title="Next picks"
        aside={next.length ? "★ first" : undefined}
        picks={next}
        empty={o.loading ? "Loading…" : "No picks on upcoming games yet."}
        row={row}
      />
      <PickList
        key={`${market}-done`}
        title="Graded"
        aside={done.length ? `${done.length} picks` : undefined}
        picks={done}
        empty={o.loading ? "Loading…" : "Nothing graded yet this season."}
        row={row}
      />
      {o.more}
    </>
  );
}

function PropsView(o: PropsTab & { league: LogoLeague }) {
  const groups = propGroups(o.sport);
  const count = (id: string) => o.picks.filter((p) => groupOf(o.sport, p.market) === id).length;
  const [chosen, setChosen] = useState<string | null>(null);
  if (o.none && !o.picks.length)
    return (
      <Panel>
        <p className="py-6 text-center text-sm text-mute">{o.none}</p>
      </Panel>
    );
  const group = chosen ?? groups.find((g) => count(g.id))?.id ?? groups[0].id;
  const name = groups.find((g) => g.id === group)!.name;
  const raw = o.picks.filter((p) => groupOf(o.sport, p.market) === group);
  const mine = mergePropPicks(raw);
  const live = mine.filter((p) => !p.backtest);
  const back = mine.filter((p) => p.backtest);
  const { next, done } = splitPicks(oneSideAProp(mine), (p) => p.when, 8);
  const common = propsInCommon(mine);
  const row = (p: PropPick) => <PropRow key={p.key} p={p} team={o.team} league={o.league} />;
  return (
    <>
      <Tabs label="Props" value={group} onChange={setChosen} tabs={groups} />
      {!mine.length ? (
        <Panel>
          <p className="py-6 text-center text-sm text-mute">
            {o.loading ? "Loading…" : `No ${name.toLowerCase()} picks yet this season.`}
          </p>
        </Panel>
      ) : (
        <>
          <Panel padded={false}>
            <PanelHeader
              title={`${name} record`}
              aside={<span className="label-mono">1 unit a pick</span>}
            />
            <ul className="divide-y divide-line/5">
              {live.some((p) => p.stars) ? (
                <RecordRow name="★ Best bets" t={propTally(live.filter((p) => p.stars))} strong />
              ) : null}
              {live.some((p) => !p.stars) ? (
                <RecordRow name="Tracked" t={propTally(live.filter((p) => !p.stars))} strong />
              ) : null}
              {back.length ? (
                <RecordRow name="Backtest, all rules" t={propTally(back)} strong />
              ) : null}
            </ul>
            {common.length ? (
              <>
                <p className="label-mono border-t border-line/10 px-4 pt-3">
                  What the picks have in common
                </p>
                <ul className="divide-y divide-line/5">
                  {common.map((x) => (
                    <RecordRow key={x.name} name={x.name} t={x.t} />
                  ))}
                </ul>
              </>
            ) : null}
            <Rules rows={ruleRows(raw)} />
            {back.length ? (
              <p className="border-t border-line/10 px-4 py-3 text-[11px] text-faint">
                Backtest: what a rule would have picked before it went live. Overs, unders and home
                or road count both.
              </p>
            ) : null}
          </Panel>
          <PickList
            key={`${group}-next`}
            title="Next picks"
            aside={next.length ? "★ first" : undefined}
            picks={next}
            empty={o.loading ? "Loading…" : "Nobody fits the posted lines right now."}
            row={row}
          />
          <PickList
            key={`${group}-done`}
            title="Graded"
            aside={done.length ? `${done.length} picks` : undefined}
            picks={done}
            empty="Nothing graded yet this season."
            row={row}
          />
        </>
      )}
      {o.extra?.[group]}
      {o.more}
    </>
  );
}

export function ModelTabs({ lines, props }: { lines: LinesTab; props: PropsTab }) {
  const [tab, setTab] = useState<"lines" | "props">("lines");
  return (
    <div className="space-y-4">
      <Tabs
        big
        label="Model picks"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "lines", name: "Lines" },
          { id: "props", name: "Props" },
        ]}
      />
      {tab === "lines" ? <LinesView {...lines} /> : <PropsView {...props} league={lines.league} />}
    </div>
  );
}

/** Team logos for LinesTab from a league's own games. */
export function sideLogos<T>(
  games: { id: string; away: { team: T }; home: { team: T } }[],
  draw: (team: T) => ReactNode,
): Logo {
  const by = new Map(games.map((g) => [g.id, g]));
  return (g, side) => {
    const game = by.get(g.id);
    return game ? draw(game[side].team) : null;
  };
}

/** Long write-ups under the picks, closed until tapped. */
export function ModelDetails({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between rounded-xl bg-panel2/40 px-4 py-3 text-left font-mono text-xs text-mute ring-1 ring-line/10 hover:text-acc"
      >
        {title}
        <span aria-hidden>{open ? "−" : "+"}</span>
      </button>
      {open ? <div className="space-y-6">{children}</div> : null}
    </div>
  );
}

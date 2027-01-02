/** The day's top bets, drawn the same on the Top Bets page and in the home page's Top 3. */
import { Link } from "@tanstack/react-router";
import {
  BookedPrice,
  LinePrice,
  PropPrice,
  WhereLine,
  WhereProp,
} from "@/components/shared/WhereToBet";
import { AbbrLogo } from "@/components/shared/TeamText";
import { LEAGUE_LOGOS } from "@/lib/shared/league-logos";
import { LEAGUES } from "@/lib/shared/leagues";
import { limitOf, lineOf, propOf } from "@/lib/shared/where-to-bet";
import { returnOf } from "@/lib/shared/star-tiers";
import type { BetStatus } from "@/lib/shared/bet-status";
import { isBestBet, PODIUM, ruleOf, type TopBet, type TopRecord } from "@/lib/shared/top-bets";

const units = (u: number) => `${u >= 0.05 ? "+" : u <= -0.05 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
export const recordOf = (r: TopRecord) =>
  r.won + r.lost + r.pushed ? `${r.won}-${r.lost}${r.pushed ? `-${r.pushed}` : ""}` : "—";
export const unitsOf = (r: TopRecord) => (r.won + r.lost ? units(r.units) : "");
/** A graded bet's color: green, red, yellow for a void, gray for a push. */
export const resultTone = (r: string | null) =>
  r === "win" ? "text-win" : r === "loss" ? "text-loss" : r === "void" ? "text-void" : "text-mute";
export const toneOf = (u: number) =>
  u >= 0.05 ? "text-win" : u <= -0.05 ? "text-loss" : "text-mute";

const gamePath = (b: TopBet) => (b.league === "nfl" ? "" : `/${b.league}`);

/** Ids of the day's live bets, from useBetStatus. */
export type StatusMap = Map<string, BetStatus>;

/** The bet while its game is on: the clock's in the corner, this is how it stands. */
function Live({ s }: { s: BetStatus }) {
  const color = s.tone === "good" ? "text-win" : s.tone === "bad" ? "text-loss" : "text-foreground";
  const fill = s.tone === "good" ? "bg-win" : s.tone === "bad" ? "bg-loss" : "bg-mute";
  return (
    <div className="mt-1.5" suppressHydrationWarning>
      <p className={`font-mono text-xs font-semibold ${color}`}>{s.text}</p>
      {s.bar !== undefined ? (
        <div className="mt-1 h-1 max-w-48 overflow-hidden rounded-full bg-line/10" aria-hidden>
          <div className={`h-full rounded-full ${fill}`} style={{ width: `${100 * s.bar}%` }} />
        </div>
      ) : null}
    </div>
  );
}

const Score = ({ n }: { n?: number }) =>
  n === undefined ? null : (
    <span className="font-mono text-xs font-semibold tabular-nums text-foreground">{n}</span>
  );

function Result({ b, s }: { b: TopBet; s?: BetStatus }) {
  if (s?.state === "in")
    return (
      <span suppressHydrationWarning className="block max-w-24 font-mono text-[11px] text-acc">
        <span className="flex items-center justify-end gap-1 font-semibold uppercase">
          <span className="size-1.5 animate-pulse rounded-full bg-acc" />
          Live
        </span>
        <span className="text-mute">{s.detail}</span>
      </span>
    );
  if (s) return <span className="font-mono text-[11px] uppercase text-mute">Final</span>;
  // over, but its box score or picks file isn't in yet
  if (!b.result && Date.parse(b.when) < Date.now() - 5 * 3_600_000)
    return (
      <span suppressHydrationWarning className="font-mono text-[11px] uppercase text-faint">
        Pending
      </span>
    );
  if (!b.result)
    return (
      <span suppressHydrationWarning className="font-mono text-[11px] text-mute">
        {new Date(b.when).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
      </span>
    );
  const color = resultTone(b.result);
  return (
    <span className={`font-mono text-[11px] uppercase ${color}`}>
      {b.result}
      {b.result === "win" || b.result === "loss" ? (
        <span className="ml-1 normal-case">{units(b.units)}</span>
      ) : null}
    </span>
  );
}

/** The best price before the game with every book that had it; for a graded bet, the one saved as it started. */
function Price({ b, size }: { b: TopBet; size?: number }) {
  const own = b.at ?? { books: b.book ? [b.book] : [], price: b.price };
  const posted = { ...own, size };
  const prop = b.result ? null : propOf(b);
  if (prop) return <PropPrice league={b.league} when={b.when} bet={prop} {...posted} />;
  return b.shop ? (
    <LinePrice league={b.league} when={b.when} shop={b.shop} line={lineOf(b.text)} {...posted} />
  ) : (
    <BookedPrice {...posted} />
  );
}

/** Where the number is now, when no book has the pick's own any more. */
function BetAt({ b }: { b: TopBet }) {
  if (b.result) return null;
  const prop = propOf(b);
  if (prop)
    return <WhereProp moved league={b.league} when={b.when} bet={prop} limit={limitOf(b.note)} />;
  return b.shop ? (
    <WhereLine moved league={b.league} when={b.when} shop={b.shop} line={lineOf(b.text)} />
  ) : null;
}

/** `rank` null: a plain list, not a ranking. */
function BetRow({ b, rank, s }: { b: TopBet; rank: number | null; s?: BetStatus }) {
  const rule = ruleOf(b);
  const top = rank !== null && rank <= PODIUM;
  const league = LEAGUES.find((l) => l.id === b.league)?.short ?? b.league;
  const body = (
    <>
      {rank !== null ? (
        <span
          className={`w-7 shrink-0 text-center font-disp font-bold tabular-nums ${top ? "text-3xl leading-8 text-acc" : "text-xl leading-7 text-mute"}`}
        >
          {rank}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
          {b.unranked ? (
            <span className="font-mono text-[10px] uppercase text-faint">Tracked</span>
          ) : (
            <span className="font-mono text-acc" aria-label={`${b.stars} stars`}>
              {"★".repeat(b.stars)}
            </span>
          )}
          {b.team ? <AbbrLogo league={b.league} abbr={b.team} /> : null}
          <span className="font-semibold">{b.player ?? b.text}</span>
          {!b.player ? (
            <span className="font-mono text-xs text-mute">
              <Price b={b} />
            </span>
          ) : null}
        </p>
        {b.player ? (
          <p className="mt-0.5 font-mono text-[12px]">
            {b.text}
            <span className="ml-1.5 text-mute">
              <Price b={b} />
            </span>
          </p>
        ) : null}
        <p className="mt-1 flex items-center gap-1.5 text-faint">
          {LEAGUE_LOGOS[b.league] ? (
            <img src={LEAGUE_LOGOS[b.league]} alt={league} className="h-4 w-5 object-contain" />
          ) : (
            <span className="font-mono text-[10px]">{league}</span>
          )}
          <AbbrLogo league={b.league} abbr={b.away} className="size-4" />
          <Score n={s?.away} />
          <span className="text-[10px]">@</span>
          <AbbrLogo league={b.league} abbr={b.home} className="size-4" />
          <Score n={s?.home} />
        </p>
        {s ? <Live s={s} /> : null}
        <p className="mt-1 text-[11px] leading-snug text-mute">
          {rule?.name ?? b.ruleName}
          {rule ? (
            <span className="font-mono text-faint">
              {" "}
              · {rule.won}-{rule.lost}, {returnOf(rule) > 0 ? "+" : "−"}
              {Math.abs(100 * returnOf(rule)).toFixed(0)}%
            </span>
          ) : null}
        </p>
        <BetAt b={b} />
      </div>
      <div className="shrink-0 pt-0.5 text-right">
        <Result b={b} s={s} />
      </div>
    </>
  );
  const cls = `flex items-start gap-3 px-4 ${top ? "py-3.5" : "py-3"}`;
  return (
    <li className={top ? "bg-acc/5" : ""}>
      {b.gameId ? (
        <Link
          to={`${gamePath(b)}/games/$gameId` as "/games/$gameId"}
          params={{ gameId: b.gameId }}
          className={`${cls} hover:bg-line/5`}
        >
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/** The day's highest graded pick, on its own: the Bet of the day at ★★ or better, else just the top pick. */
export function BetOfTheDay({
  b,
  s,
  label = isBestBet(b) ? "Bet of the day" : "Top pick · no ★★ bet today",
  lockedAt,
}: {
  b: TopBet;
  s?: BetStatus;
  label?: string;
  /** When it was locked for the day; null when it still can change, undefined to say nothing. */
  lockedAt?: string | null;
}) {
  const rule = ruleOf(b);
  const league = LEAGUES.find((l) => l.id === b.league)?.short ?? b.league;
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-acc">
          {label}
          {b.result || lockedAt === undefined ? null : (
            <span className="block font-normal normal-case tracking-normal text-faint">
              {lockedAt ? "Locked for today" : "Can change until it locks around 10 AM Central"}
            </span>
          )}
        </h2>
        <Result b={b} s={s} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        {b.team ? <AbbrLogo league={b.league} abbr={b.team} className="size-12" /> : null}
        <div className="min-w-0">
          <p className="font-disp text-2xl font-bold leading-tight">{b.player ?? b.text}</p>
          {b.player ? <p className="mt-0.5 text-base">{b.text}</p> : null}
        </div>
      </div>
      <p className="mt-2 font-mono text-lg tabular-nums text-foreground empty:hidden">
        <Price b={b} size={24} />
      </p>
      <p className="mt-3 flex items-center gap-2 text-faint">
        <span className="font-mono text-base text-acc" aria-label={`${b.stars} stars`}>
          {"★".repeat(b.stars)}
        </span>
        {LEAGUE_LOGOS[b.league] ? (
          <img src={LEAGUE_LOGOS[b.league]} alt={league} className="h-5 w-6 object-contain" />
        ) : (
          <span className="font-mono text-[11px]">{league}</span>
        )}
        <AbbrLogo league={b.league} abbr={b.away} />
        <Score n={s?.away} />
        <span className="text-xs">@</span>
        <AbbrLogo league={b.league} abbr={b.home} />
        <Score n={s?.home} />
      </p>
      {s ? <Live s={s} /> : null}
      <p className="mt-2 text-xs leading-snug text-mute">
        {rule?.name ?? b.ruleName}
        {rule ? (
          <span className="font-mono text-faint">
            {" "}
            · {rule.won}-{rule.lost}, {returnOf(rule) > 0 ? "+" : "−"}
            {Math.abs(100 * returnOf(rule)).toFixed(0)}%
          </span>
        ) : null}
      </p>
      <BetAt b={b} />
    </>
  );
  const cls = "glass mb-4 block p-4 ring-1 ring-acc/50";
  return b.gameId ? (
    <Link
      to={`${gamePath(b)}/games/$gameId` as "/games/$gameId"}
      params={{ gameId: b.gameId }}
      className={`${cls} hover:glow`}
    >
      {body}
    </Link>
  ) : (
    <section className={cls}>{body}</section>
  );
}

export function TopBetList({
  bets,
  from = 0,
  ranked = true,
  status,
}: {
  bets: TopBet[];
  status?: StatusMap;
  from?: number;
  ranked?: boolean;
}) {
  return (
    <ol className="divide-y divide-line/5">
      {bets.map((b, i) => (
        <BetRow key={b.key} b={b} s={status?.get(b.key)} rank={ranked ? from + i + 1 : null} />
      ))}
    </ol>
  );
}

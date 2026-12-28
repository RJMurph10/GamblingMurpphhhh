/** The day's top bets, drawn the same on the Top Bets page and in the home page's Top 3. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookLogo } from "@/components/shared/BookLogo";
import { AbbrLogo } from "@/components/shared/TeamText";
import { LEAGUE_LOGOS } from "@/lib/shared/league-logos";
import { LEAGUES } from "@/lib/shared/leagues";
import { bestLineFor, SHOP_LEAGUES, type ShopLeague } from "@/lib/shared/best-lines";
import { getBestLines } from "@/lib/shared/best-lines.functions";
import { returnOf } from "@/lib/shared/star-tiers";
import { PODIUM, ruleOf, type TopBet, type TopRecord } from "@/lib/shared/top-bets";

const odds = (p: number) => (p > 0 ? `+${p}` : `−${-p}`);
const units = (u: number) => `${u >= 0.05 ? "+" : u <= -0.05 ? "−" : ""}${Math.abs(u).toFixed(1)}u`;
export const recordOf = (r: TopRecord) =>
  r.won + r.lost + r.pushed ? `${r.won}-${r.lost}${r.pushed ? `-${r.pushed}` : ""}` : "—";
export const unitsOf = (r: TopRecord) => (r.won + r.lost ? units(r.units) : "");
export const toneOf = (u: number) =>
  u >= 0.05 ? "text-win" : u <= -0.05 ? "text-loss" : "text-mute";

const gamePath = (b: TopBet) => (b.league === "nfl" ? "" : `/${b.league}`);

function Result({ b }: { b: TopBet }) {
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
  const color = b.result === "win" ? "text-win" : b.result === "loss" ? "text-loss" : "text-mute";
  return (
    <span className={`font-mono text-[11px] uppercase ${color}`}>
      {b.result}
      {b.result === "win" || b.result === "loss" ? (
        <span className="ml-1 normal-case">{units(b.units)}</span>
      ) : null}
    </span>
  );
}

const PRICES_FRESH = 6 * 3_600_000;

/** Where a game bet that hasn't started has its best number, from the last save of every big book's lines. */
function BestPrice({ b }: { b: TopBet }) {
  const league = SHOP_LEAGUES.includes(b.league as ShopLeague) ? (b.league as ShopLeague) : null;
  const on = Boolean(league && b.shop && !b.result && Date.parse(b.when) > Date.now());
  const q = useQuery({
    queryKey: ["best-lines", league],
    queryFn: () => getBestLines({ data: { league: league! } }),
    enabled: on,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const best = on ? bestLineFor(q.data, b.shop!, b.when) : null;
  if (!best || best.books < 2 || !best.at || Date.now() - Date.parse(best.at) > PRICES_FRESH)
    return null;
  const number =
    b.shop!.market === "moneyline"
      ? ""
      : b.shop!.market === "spread"
        ? best.line > 0
          ? `+${best.line}`
          : best.line < 0
            ? `−${-best.line}`
            : "PK"
        : String(best.line);
  return (
    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-mute" suppressHydrationWarning>
      Best price now
      <BookLogo book={best.book} />
      <span className="font-mono font-semibold text-foreground">
        {[number, best.price !== null ? odds(best.price) : ""].filter(Boolean).join(" ")}
      </span>
    </p>
  );
}

/** `rank` null: a plain list, not a ranking. */
function BetRow({ b, rank }: { b: TopBet; rank: number | null }) {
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
          <span className="font-mono text-acc" aria-label={`${b.stars} stars`}>
            {"★".repeat(b.stars)}
          </span>
          {b.team ? <AbbrLogo league={b.league} abbr={b.team} /> : null}
          <span className="font-semibold">{b.player ?? b.text}</span>
          {!b.player && b.price !== null ? (
            <span className="font-mono text-xs text-mute">{odds(b.price)}</span>
          ) : null}
        </p>
        {b.player ? (
          <p className="mt-0.5 font-mono text-[12px]">
            {b.text}
            {b.price !== null ? <span className="ml-1 text-mute">{odds(b.price)}</span> : null}
          </p>
        ) : null}
        <p className="mt-1 flex items-center gap-1.5 text-faint">
          {LEAGUE_LOGOS[b.league] ? (
            <img src={LEAGUE_LOGOS[b.league]} alt={league} className="h-4 w-5 object-contain" />
          ) : (
            <span className="font-mono text-[10px]">{league}</span>
          )}
          <AbbrLogo league={b.league} abbr={b.away} className="size-4" />
          <span className="text-[10px]">@</span>
          <AbbrLogo league={b.league} abbr={b.home} className="size-4" />
        </p>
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
        <BestPrice b={b} />
      </div>
      <div className="shrink-0 pt-0.5 text-right">
        <Result b={b} />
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

/** The day's highest graded pick, on its own. */
export function BetOfTheDay({ b, label = "Bet of the day" }: { b: TopBet; label?: string }) {
  const rule = ruleOf(b);
  const league = LEAGUES.find((l) => l.id === b.league)?.short ?? b.league;
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-acc">
          {label}
        </h2>
        <Result b={b} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        {b.team ? <AbbrLogo league={b.league} abbr={b.team} className="size-12" /> : null}
        <div className="min-w-0">
          <p className="font-disp text-2xl font-bold leading-tight">{b.player ?? b.text}</p>
          {b.player ? <p className="mt-0.5 text-base">{b.text}</p> : null}
        </div>
        {b.price !== null ? (
          <span className="ml-auto shrink-0 font-mono text-lg tabular-nums text-mute">
            {odds(b.price)}
          </span>
        ) : null}
      </div>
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
        <span className="text-xs">@</span>
        <AbbrLogo league={b.league} abbr={b.home} />
      </p>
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
      <BestPrice b={b} />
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
}: {
  bets: TopBet[];
  from?: number;
  ranked?: boolean;
}) {
  return (
    <ol className="divide-y divide-line/5">
      {bets.map((b, i) => (
        <BetRow key={b.key} b={b} rank={ranked ? from + i + 1 : null} />
      ))}
    </ol>
  );
}

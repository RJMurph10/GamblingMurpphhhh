/**
 * A college basketball game's ★ best bets, shown under the score on the game page like the college
 * football banner: the bet, the rule behind it, and its result once final. Two kinds of ★: the
 * model's total 6+ points off the opener (or a conference under), and the spread pick 6+ points off
 * the opening spread (both home-court games only; see src/lib/cbb/cbb-model.ts).
 */
import { Link } from "@tanstack/react-router";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { UNDER_CONFERENCES, type CbbModelRow, type PickResult } from "@/lib/cbb/cbb-model";

export interface CbbBestBet {
  key: string;
  /** "Over 134.5", or the team and its line. */
  bet: { text: string; team?: CbbModelRow["game"]["home"]["team"] };
  why: string;
  stars: 1 | 2;
  result: PickResult | null;
}

const signed = (n: number) => (n === 0 ? "PK" : n > 0 ? `+${n}` : String(n));
const one = (n: number) => n.toFixed(1).replace(/\.0$/, "");

/** The ★ picks on one game's model row, in the order the banner lists them. */
export function cbbBestBets(row: CbbModelRow | null | undefined): CbbBestBet[] {
  if (!row) return [];
  const out: CbbBestBet[] = [];
  const b = row.best;
  if (b) {
    out.push({
      key: "total",
      bet: { text: `${b.pick === "over" ? "Over" : "Under"} ${b.line}` },
      why:
        b.rule === "conf"
          ? `${UNDER_CONFERENCES[row.game.home.team.confId] ?? "Conference"} conference game: the under · closing total`
          : `Model total ${one(row.pred.total)} vs the opener · bet at the opener`,
      stars: b.stars,
      result: b.result,
    });
  }
  const s = row.spread;
  if (s) {
    const side = s.pick === "home" ? row.game.home : row.game.away;
    const line = s.pick === "home" ? s.line : -s.line;
    out.push({
      key: "spread",
      bet: { text: `${side.team.abbr} ${signed(line)}`, team: side.team },
      why: `Model has ${side.team.abbr} ${one(s.edge)} pts better than the opening spread · bet at the opener`,
      stars: s.stars,
      result: s.result,
    });
  }
  return out;
}

export function CbbBestBetBanner({ row }: { row: CbbModelRow | null | undefined }) {
  const picks = cbbBestBets(row);
  if (!picks.length) return null;
  return (
    <section
      className="mt-4 space-y-2 rounded-xl border border-acc/30 bg-acc/5 px-4 py-3"
      aria-label="Best bet"
    >
      {picks.map((p) => (
        <div key={p.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-mono text-[11px] uppercase tracking-wider text-acc">
            {"★".repeat(p.stars)} Best bet
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono font-semibold">
            {p.bet.team ? <CbbLogo team={p.bet.team} className="size-4" /> : null}
            {p.bet.text}
          </span>
          <span className="text-mute">{p.why}</span>
          <Link to="/cbb/model" className="font-mono text-[11px] text-acc hover:underline">
            Why →
          </Link>
          {p.result ? (
            <span
              className={`ml-auto font-mono text-[11px] uppercase ${
                p.result === "win" ? "text-win" : p.result === "loss" ? "text-loss" : "text-mute"
              }`}
            >
              {p.result}
            </span>
          ) : null}
        </div>
      ))}
    </section>
  );
}

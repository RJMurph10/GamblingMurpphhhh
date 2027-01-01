/**
 * A college basketball game's ★ best bets, shown under the score on the game page like the college
 * football banner: the bet, the rule behind it, and its result once final. Two kinds of ★: the
 * model's total 6+ points off the opener (or a conference under), and the spread pick 6+ points off
 * the opening spread (both home-court games only; see src/lib/cbb/cbb-model.ts).
 */
import { hoopsQuote } from "@/lib/shared/model-tabs";
import { GameBestBets } from "@/components/shared/GameBestBets";
import { CbbLogo } from "@/components/cbb/CbbBits";
import { UNDER_CONFERENCES, type CbbModelRow, type PickResult } from "@/lib/cbb/cbb-model";

export interface CbbBestBet {
  key: string;
  /** "Over 134.5", or the team and its line. */
  bet: { text: string; team?: CbbModelRow["game"]["home"]["team"] };
  why: string;
  stars: 1 | 2 | 3;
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
      why: `Model has them ${one(s.edge)} pts better than the opening spread · bet at the opener`,
      stars: s.stars,
      result: s.result,
    });
  }
  return out;
}

export function CbbBestBetBanner({ row }: { row: CbbModelRow | null | undefined }) {
  const sides = row ? [row.game.home.team, row.game.away.team] : [];
  return (
    <GameBestBets
      game={
        row
          ? {
              league: "cbb",
              when: row.game.date,
              home: row.game.home.team,
              away: row.game.away.team,
              odds: hoopsQuote(row.game),
            }
          : undefined
      }
      bets={cbbBestBets(row).map((p) => ({
        key: p.key,
        stars: p.stars,
        label: "Best bet",
        text: p.bet.text,
        team: p.bet.team?.abbr,
        why: p.why,
        to: "/cbb/model",
        result: p.result,
      }))}
      logo={(abbr) => {
        const t = sides.find((x) => x.abbr === abbr);
        return t ? <CbbLogo team={t} className="size-4 shrink-0" /> : null;
      }}
    />
  );
}

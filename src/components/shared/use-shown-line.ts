import { fullName } from "@/components/nfl/MoreMarkets";
import type { Game } from "@/data/shared/games";
import type { Team } from "@/data/shared/teams";
import { fullGameRows, mainLine } from "@/lib/nfl/more-markets";
import { useLineGame } from "@/lib/shared/use-all-lines";

/**
 * The spread and total a football game shows: ESPN's when it has them; otherwise the line most major
 * books posted (the saved lines the Markets tab's All lines shares). ESPN drops its line once a game
 * kicks off, so live games (and games ESPN leaves blank, like many bowls) still show their numbers.
 */
export function useShownLine(
  game: Game,
  away: Team | undefined,
  home: Team | undefined,
  league: "nfl" | "cfb",
): { spread: string; total: number } {
  const needSpread = !game.spread || game.spread === "—";
  const needTotal = !(Number.isFinite(game.total) && game.total > 0);
  const need = Boolean(away && home) && (needSpread || needTotal);
  const q = useLineGame(
    league,
    need ? fullName(home!) : "",
    need ? fullName(away!) : "",
    game.kickoffIso ?? game.kickoff,
    game.id,
  );
  if (!need || !away || !home) return { spread: game.spread, total: game.total };
  const rows = fullGameRows(q.data?.books ?? []);
  const sp = rows.find((r) => r[1] === "sp");
  const ou = rows.find((r) => r[1] === "ou");
  const homeSpread = sp ? mainLine(sp) : null;
  const bookTotal = ou ? mainLine(ou) : null;
  const spread = !needSpread
    ? game.spread
    : homeSpread == null
      ? game.spread
      : homeSpread === 0
        ? "PK"
        : homeSpread < 0
          ? `${home.abbr} ${homeSpread}`
          : `${away.abbr} -${homeSpread}`;
  const total = !needTotal ? game.total : (bookTotal ?? game.total);
  return { spread, total: total ?? 0 };
}

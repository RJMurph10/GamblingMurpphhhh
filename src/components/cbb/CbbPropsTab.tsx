/**
 * The men's college basketball game page's Props tab: each player's line from the morning SportsGameOdds
 * pull (DraftKings first, else FanDuel / BetMGM / Caesars, tagged), the best price per side across those
 * books, and once the game starts, what each player has done (graded from ESPN's box score).
 */
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Panel } from "@/components/shared/booth";
import { GamePropLines } from "@/components/shared/PropHistory";
import { getCbbGameProps, type CbbPropBoard } from "@/lib/cbb/cbb-props.functions";
import type { CbbBoxTeam, CbbGame } from "@/lib/cbb/cbb";
import type { UpcomingPropGame } from "@/lib/shared/prop-history.server";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.'’-]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Box-score columns behind each market (all summed for combos). */
const PARTS: Record<string, string[]> = {
  Points: ["PTS"],
  Rebounds: ["REB"],
  Assists: ["AST"],
  "3-pointers": ["3PT"],
  "Pts+Reb+Ast": ["PTS", "REB", "AST"],
  "Pts+Reb": ["PTS", "REB"],
  "Pts+Ast": ["PTS", "AST"],
  "Reb+Ast": ["REB", "AST"],
  Steals: ["STL"],
  Blocks: ["BLK"],
  Turnovers: ["TO"],
};

/** Each player's number so far, keyed "player|market" as the board names them ("dnp" = didn't play). */
export function cbbPropResults(board: UpcomingPropGame, box: CbbBoxTeam[]) {
  const players = new Map<string, Map<string, string> | "dnp">();
  for (const t of box)
    for (const p of t.players) {
      if (p.dnp) {
        players.set(norm(p.name), "dnp");
        continue;
      }
      players.set(norm(p.name), new Map(t.labels.map((l, i) => [l, p.stats[i] ?? ""])));
    }
  const out = new Map<string, number | null | "dnp">();
  for (const r of board.props) {
    const stats = players.get(norm(r[0]));
    const parts = PARTS[r[2]];
    if (!stats || !parts) continue;
    if (stats === "dnp") {
      out.set(`${r[0]}|${r[2]}`, "dnp");
      continue;
    }
    let sum = 0;
    let ok = true;
    for (const k of parts) {
      // "3PT" is made-attempted ("2-5")
      const v = Number(String(stats.get(k) ?? "").split("-")[0]);
      if (!Number.isFinite(v) || stats.get(k) === "") ok = false;
      else sum += v;
    }
    out.set(`${r[0]}|${r[2]}`, ok ? sum : null);
  }
  return out;
}

/** The pull's board in the shared table's shape, with ESPN's team abbreviations. */
export function boardForGame(
  board: CbbPropBoard,
  flipped: boolean,
  game: CbbGame,
): UpcomingPropGame {
  const abbr = (side: "home" | "away") =>
    (flipped ? (side === "home" ? "away" : "home") : side) === "home"
      ? game.home.team.abbr
      : game.away.team.abbr;
  return {
    id: game.id,
    date: game.date,
    name: `${game.away.team.abbr} @ ${game.home.team.abbr}`,
    at: board.at,
    away: { abbr: game.away.team.abbr, name: game.away.team.name, logo: game.away.team.logo },
    home: { abbr: game.home.team.abbr, name: game.home.team.name, logo: game.home.team.logo },
    props: board.props.map(([player, side, ...rest]) => [player, abbr(side), ...rest]),
    ...(board.bk ? { bk: board.bk } : {}),
    ...(board.bp ? { bp: board.bp } : {}),
  };
}

export function CbbPropsTab({ game, box }: { game: CbbGame; box: CbbBoxTeam[] }) {
  const names = (t: CbbGame["home"]["team"]) => [t.name, t.short].filter(Boolean);
  const q = useQuery({
    queryKey: ["cbb-game-props", game.id],
    queryFn: () =>
      getCbbGameProps({
        data: { when: game.date, home: names(game.home.team), away: names(game.away.team) },
      }),
    staleTime: 10 * 60_000,
  });
  const board = useMemo(
    () => (q.data ? boardForGame(q.data.board, q.data.flipped, game) : null),
    [q.data, game],
  );
  const started = game.status !== "scheduled";
  const results = useMemo(
    () => (board && started && box.length ? cbbPropResults(board, box) : undefined),
    [board, started, box],
  );
  if (!board)
    return (
      <Panel>
        <p className="py-6 text-center font-mono text-[11px] text-mute">
          {q.isLoading
            ? "Loading player props…"
            : "No player props were posted for this game. Books list college props for only a few games a day, mostly the bigger ones."}
        </p>
      </Panel>
    );
  return (
    <GamePropLines
      league="cbb"
      game={board}
      title="Player props"
      sub="Lines from the morning pull: DraftKings where posted, else FanDuel, BetMGM or Caesars (tagged). Best price per side across those books."
      results={results}
      live={game.status === "live"}
      lineLabel="Line"
    />
  );
}

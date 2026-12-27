/**
 * The NFL player-prop rules on one game, for the card under the score: ★ QB passing overs and ★ big-play receiver
 * unders in bad weather, then the tracked ones (QB unders in wind, rushing unders, next man up). Their files
 * have no game id, so a pick matches on the two teams and the kickoff.
 */
import { starsLive, starsOf, trackedStars, type StarCount } from "@/lib/shared/star-tiers";
import type { GameBet } from "@/lib/shared/game-bets";
import { propText } from "@/lib/shared/game-bets";
import { NEXT_MAN_UP_OUT, type NextManUpFile } from "./next-man-up";
import { isQbStar, QB_STAR_EDGE, type QbStarsFile } from "./qb-stars";
import { isTailored, type RushUndersFile } from "./rush-unders";
import { weatherText, type WeatherUndersFile } from "./weather-unders";

export interface NflPropFiles {
  qb?: QbStarsFile | null;
  weather?: WeatherUndersFile | null;
  rush?: RushUndersFile | null;
  next?: NextManUpFile | null;
}

const HALF_DAY = 12 * 3_600_000;
/** The two teams in any order: neutral-site games are written "SF VS LAR". */
const teamsOf = (game: string) =>
  game
    .split(/\s+(?:@|vs)\s+/i)
    .sort()
    .join(" ");

export function nflPropBets(files: NflPropFiles, game: string, kickoff: string): GameBet[] {
  const at = Date.parse(kickoff);
  const teams = teamsOf(game);
  // a graded pick wins over the same player's upcoming row, which stays in the file until the next daily run
  const seen = new Set<string>();
  const mine = <T extends readonly unknown[]>(list: readonly T[] | undefined, kind: string) =>
    (list ?? []).filter((p) => {
      if (teamsOf(String(p[1])) !== teams || !(Math.abs(Date.parse(String(p[0])) - at) < HALF_DAY))
        return false;
      const key = `${kind}|${String(p[2])}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const bet = (
    kind: string,
    stars: StarCount,
    p: { player: string; team: string; side: "over" | "under"; line: number; price: number | null },
    market: string,
    why: string,
    result: GameBet["result"],
    /** The day the rule's picks started going out live. */
    since?: string,
  ): GameBet => ({
    key: `${kind}-${p.player}`,
    stars,
    label: stars ? "Best bet" : "Tracked",
    text: propText({ ...p, market }),
    team: p.team,
    why,
    to: "/model",
    result,
    prop: { player: p.player, market, side: p.side },
    backtest: Boolean(result && since && kickoff.slice(0, 10) < since) || undefined,
    track: { player: p.player, market, side: p.side, line: p.line },
  });
  const out: GameBet[] = [];
  // tracked rules turn into a ★ by themselves once they pass on live picks
  const live = (r: readonly number[] | undefined): [number, number] | undefined =>
    r ? [r[0] + r[1], r[3]] : undefined;
  const weatherStars = {
    wr: starsLive("nfl-weather-wr", live(files.weather?.record?.wr.live)),
    qb: trackedStars("nfl-weather-qb", live(files.weather?.record?.qb.live)),
  };
  const rushStars = trackedStars("nfl-rush", live(files.rush?.record?.strong.live));
  const nextStars = trackedStars("nfl-next-man", live(files.next?.record?.all.live));

  const { qb, weather, rush, next } = files;
  // picks posted under the old 8% bar keep the ★ they had
  const qbStars = (edge: number) => (edge >= QB_STAR_EDGE ? starsOf("nfl-qb-over") : 1);
  const qbWhy = (proj: number, line: number) =>
    `QB model projects ${Math.round(proj)} yards, ${Math.round(100 * (proj / line - 1))}% over the line`;
  for (const p of mine(qb?.picks, "qb"))
    out.push(
      bet(
        "qb",
        qbStars(p[6] / p[4] - 1),
        { player: p[2], team: p[3], side: "over", line: p[4], price: p[5] },
        "Pass yds",
        qbWhy(p[6], p[4]),
        p[8],
      ),
    );
  const minStarts = qb?.rule.minStarts ?? 3;
  const stars = qb?.upcoming.filter(
    (u) => isQbStar(u[0], u[7]) && (u[8] ?? minStarts) >= minStarts,
  );
  for (const u of mine(stars, "qb"))
    out.push(
      bet(
        "qb",
        qbStars(u[7]),
        { player: u[2], team: u[3], side: "over", line: u[4], price: u[5] },
        "Pass yds",
        qbWhy(u[6], u[4]),
        null,
      ),
    );

  for (const kind of ["wr", "qb"] as const) {
    const market = kind === "wr" ? "Rec yds" : "Pass yds";
    const what = kind === "wr" ? "Big-play receiver in bad weather" : "Quarterback in 15+ mph wind";
    for (const p of mine(
      weather?.picks.filter((x) => x[4] === kind),
      `weather-${kind}`,
    ))
      out.push(
        bet(
          `weather-${kind}`,
          weatherStars[kind],
          { player: p[2], team: p[3], side: "under", line: p[5], price: p[6] },
          market,
          [what, weatherText(p[9], weather?.rule)].filter(Boolean).join(" · "),
          p[8],
          weather?.liveFrom,
        ),
      );
    for (const u of mine(
      weather?.upcoming.filter((x) => x[4] === kind),
      `weather-${kind}`,
    ))
      out.push(
        bet(
          `weather-${kind}`,
          weatherStars[kind],
          { player: u[2], team: u[3], side: "under", line: u[5], price: u[6] },
          market,
          [what, weatherText(u[8], weather?.rule)].filter(Boolean).join(" · "),
          null,
        ),
      );
  }

  const rushWhy = "Rushing under, 35.5 to 49.5 yard line at −112 or better";
  for (const p of mine(
    rush?.picks.filter((x) => isTailored(x[8])),
    "rush",
  ))
    out.push(
      bet(
        "rush",
        rushStars,
        { player: p[2], team: p[3], side: "under", line: p[4], price: p[5] },
        "Rush yds",
        rushWhy,
        p[7],
        rush?.liveFrom,
      ),
    );
  for (const u of mine(
    rush?.upcoming.filter((x) => isTailored(x[7])),
    "rush",
  ))
    out.push(
      bet(
        "rush",
        rushStars,
        { player: u[2], team: u[3], side: "under", line: u[4], price: u[5] },
        "Rush yds",
        rushWhy,
        null,
      ),
    );

  for (const p of mine(next?.picks, "next"))
    out.push(
      bet(
        "next",
        nextStars,
        { player: p[2], team: p[3], side: "under", line: p[6], price: p[7] },
        "Rec yds",
        `Next man up: ${p[4]} out`,
        p[9],
        next?.liveFrom,
      ),
    );
  for (const u of mine(
    next?.upcoming.filter((x) => NEXT_MAN_UP_OUT.has(x[5])),
    "next",
  ))
    out.push(
      bet(
        "next",
        nextStars,
        { player: u[2], team: u[3], side: "under", line: u[7], price: u[8] },
        "Rec yds",
        `Next man up: ${u[4]} ${u[5].toLowerCase()}`,
        null,
      ),
    );
  return out;
}

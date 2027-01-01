/**
 * Server-only: the NFL season schedule and results from ESPN (every week, live scoring alerts, and
 * last season's finals for the model).
 *
 * (Split out of the old lib/espn.server.ts; the code is unchanged.)
 */

import { scheduleBusy } from "@/lib/shared/schedule-busy";
import { finalCached, readFinal, writeFinal } from "@/lib/shared/final-cache.server";
import type { Game } from "@/data/shared/games";
import { fetchFinalWeek, restingSides } from "@/lib/nfl/final-week.server";
import { gameScore, NFL_PLAYOFF_WEEKS } from "@/data/shared/games";
import { teamByAbbr } from "@/data/shared/teams";
import {
  REGULAR_SEASON_WEEKS,
  SCOREBOARD,
  SEASON,
  SUMMARY,
  backfillHistoricalOdds,
  cached,
  fetchJson,
  hasMoneylines,
  mapEvent,
  teamOf,
} from "@/lib/shared/espn-core.server";

/** One final score from last season, for the models' head start. */
export interface PriorSeasonResult {
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  week: number;
}

/**
 * Last regular season's final scores (2025 when this season is 2026). Finished seasons never
 * change, so this is fetched once and kept for 12 hours.
 */
export async function fetchPriorSeasonResults(): Promise<PriorSeasonResult[]> {
  // Last season can't change: keep it long-term once it has loaded.
  return finalCached(
    `nfl-prior-season-${SEASON - 1}`,
    loadPriorSeasonResults,
    (r) => r.length > 200,
  );
}

function loadPriorSeasonResults(): Promise<PriorSeasonResult[]> {
  return cached(
    "prior-season-results",
    async () => {
      const weeks = await Promise.all(
        Array.from({ length: REGULAR_SEASON_WEEKS }, (_, i) =>
          fetchJson(`${SCOREBOARD}?dates=${SEASON - 1}&seasontype=2&week=${i + 1}&limit=100`)
            .then((d) => ({ week: i + 1, events: d?.events ?? [] }))
            .catch(() => ({ week: i + 1, events: [] as any[] })),
        ),
      );
      const out: PriorSeasonResult[] = [];
      for (const { week, events } of weeks) {
        for (const event of events) {
          const game = mapEvent(event, week);
          if (!game || game.status !== "final") continue;
          const score = gameScore(game);
          out.push({
            homeTeamId: game.homeTeamId,
            awayTeamId: game.awayTeamId,
            homeScore: score.home,
            awayScore: score.away,
            week,
          });
        }
      }
      return out;
    },
    12 * 60 * 60 * 1000,
  );
}

const eventFinal = (e: any) =>
  (e?.competitions?.[0]?.status?.type ?? e?.status?.type)?.completed === true;

/** A finished event whose quarter lines add up to each team's final score (a 0-0 "final" doesn't). */
const scoresAddUp = (e: any) =>
  (e?.competitions?.[0]?.competitors ?? []).every((c: any) => {
    const lines = (c?.linescores ?? []).map((l: any) => Number(l?.value ?? 0));
    return (
      lines.length > 0 && lines.reduce((a: number, b: number) => a + b, 0) === Number(c?.score)
    );
  });
/** A playoff round is listed as its games are set, so it's done only with all of them. */
const weekDone = (w: { week: number; events: any[] }) =>
  w.events.length >= (NFL_PLAYOFF_WEEKS[w.week]?.games ?? 1) &&
  w.events.every((e) => eventFinal(e) && scoresAddUp(e));

/** ESPN's postseason week for each round (its week 4 is the Pro Bowl). */
const ESPN_PLAYOFF_WEEK: Record<number, number> = { 19: 1, 20: 2, 21: 3, 22: 5 };
/** The bracket is set after the last regular-season Sunday; before January there's nothing to ask for. */
const PLAYOFFS_FROM = Date.UTC(SEASON + 1, 0, 1);

/** Regular-season weeks, and the playoff rounds once they're near. */
export const nflWeeks = (now = Date.now()) => [
  ...Array.from({ length: REGULAR_SEASON_WEEKS }, (_, i) => i + 1),
  ...(now >= PLAYOFFS_FROM ? Object.keys(NFL_PLAYOFF_WEEKS).map(Number) : []),
];

/**
 * One week's scoreboard events. A week whose games are all final (and whose scores add up) is kept
 * long-term; a stored copy that fails that check is thrown away and reloaded.
 */
async function scheduleWeek(week: number): Promise<{ week: number; events: any[] }> {
  const key = `nfl-week-${SEASON}-${week}-v2`;
  const hit = await readFinal<{ week: number; events: any[] }>(key);
  if (hit && weekDone(hit)) return hit;
  const round = ESPN_PLAYOFF_WEEK[week];
  const loaded = await fetchJson(
    `${SCOREBOARD}?dates=${SEASON}&seasontype=${round ? 3 : 2}&week=${round ?? week}&limit=100`,
  )
    .then((d) => ({ week, events: (d?.events ?? []) as any[] }))
    .catch(() => ({ week, events: [] as any[] }));
  if (weekDone(loaded)) await writeFinal(key, loaded);
  return loaded;
}

/** How long a quiet schedule (no game on or about to start) is reused before asking ESPN again. */
const QUIET_TTL_MS = 2 * 60_000;
let lastSchedule: { at: number; games: Game[] } | null = null;

/**
 * The full season's schedule with results, grouped by week, the playoffs included once they're set. Rebuilt from ESPN every 1.5 seconds
 * while a game is on (scores and scoring transitions); otherwise the last build is reused for 2 minutes,
 * so pages don't wait on ESPN's ten-odd scoreboards when nothing can have changed.
 */
export async function fetchSchedule(): Promise<Game[]> {
  const now = Date.now();
  if (
    lastSchedule &&
    now - lastSchedule.at < QUIET_TTL_MS &&
    !scheduleBusy(lastSchedule.games, now)
  )
    return lastSchedule.games;
  const games = await buildSchedule();
  if (games.length) lastSchedule = { at: Date.now(), games };
  else if (lastSchedule) return lastSchedule.games; // ESPN hiccup: keep showing the last good schedule
  return games;
}

function buildSchedule(): Promise<Game[]> {
  return cached("schedule", () => loadWeeks(nflWeeks()), 1_500);
}

/**
 * Only the given weeks, built the same way as the full schedule (live scoring alerts, kept odds): the live
 * games laid over the saved schedule (src/lib/shared/snapshots.server.ts).
 */
export function fetchNflWeeks(weeks: number[]): Promise<Game[]> {
  const list = [...new Set(weeks)].filter((w) => nflWeeks().includes(w)).sort((a, b) => a - b);
  return cached(`schedule-weeks-${list.join(",")}`, () => loadWeeks(list), 1_500);
}

async function loadWeeks(list: number[]): Promise<Game[]> {
  const [weeks, resting] = await Promise.all([
    Promise.all(list.map((w) => scheduleWeek(w))),
    list.includes(REGULAR_SEASON_WEEKS) ? fetchFinalWeek().then(restingSides) : null,
  ]);
  const games: Game[] = [];
  for (const { week, events } of weeks) {
    for (const event of events) {
      const game = mapEvent(event, week);
      const round = NFL_PLAYOFF_WEEKS[week]?.round;
      if (!game) continue;
      if (round) game.playoffRound = round;
      const rests = week === REGULAR_SEASON_WEEKS ? resting?.get(String(event.id)) : undefined;
      if (rests) game.resting = rests;
      games.push(game);
    }
  }

  // Build the scoring transition only from the scoring play that matches the
  // scoreboard's CURRENT score. Never fall back to an old drive result: that
  // can show a previous field goal after a newer touchdown.
  const liveGames = games.filter((game) => game.status === "live");
  await Promise.all(
    liveGames.map(async (game) => {
      const eventId = game.id.replace(/^espn-/, "");
      const summary = await cached(
        `live-scoring-${eventId}`,
        async () => {
          try {
            return await fetchJson(`${SUMMARY}?event=${eventId}`);
          } catch {
            return null;
          }
        },
        750,
      );

      const scoringPlays = Array.isArray(summary?.scoringPlays) ? summary.scoringPlays : [];
      const currentScore = gameScore(game);
      const asScore = (value: unknown): number | undefined => {
        if (value === undefined || value === null || value === "") return undefined;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : undefined;
      };

      // Search backward for the latest play whose resulting score agrees with
      // the live scoreboard. This prevents stale scoring data from other plays
      // or games from being displayed as the latest event.
      for (let i = scoringPlays.length - 1; i >= 0; i--) {
        const play = scoringPlays[i];
        const playHomeScore = asScore(play?.homeScore);
        const playAwayScore = asScore(play?.awayScore);
        if (playHomeScore === undefined || playAwayScore === undefined) continue;
        if (playHomeScore !== currentScore.home || playAwayScore !== currentScore.away) continue;

        const playText = String(play?.text ?? play?.shortText ?? "");
        const typeText = String(
          play?.scoringType?.name ?? play?.type?.text ?? play?.type?.name ?? "",
        );
        const description = `${typeText} ${playText}`;
        const type = /touchdown|\bTD\b/i.test(description)
          ? "TD"
          : /field goal|\bFG\b/i.test(description) &&
              !/missed|no good|blocked|failed/i.test(description)
            ? "FG"
            : undefined;
        if (!type) break;

        // Prefer the actual scoreboard change over play.team. That correctly
        // handles defensive fumble/interception-return touchdowns.
        const previous = scoringPlays[i - 1];
        const previousHomeScore = asScore(previous?.homeScore);
        const previousAwayScore = asScore(previous?.awayScore);
        let scoringTeamId: string | undefined;
        if (previousHomeScore !== undefined && previousAwayScore !== undefined) {
          const homeDelta = playHomeScore - previousHomeScore;
          const awayDelta = playAwayScore - previousAwayScore;
          if (homeDelta > 0 && awayDelta <= 0) scoringTeamId = game.homeTeamId;
          else if (awayDelta > 0 && homeDelta <= 0) scoringTeamId = game.awayTeamId;
        }
        if (!scoringTeamId) {
          const apiTeam = play?.team;
          const team = teamOf(apiTeam) ?? teamByAbbr(String(apiTeam?.shortDisplayName ?? ""));
          if (team && (team.id === game.homeTeamId || team.id === game.awayTeamId)) {
            scoringTeamId = team.id;
          }
        }
        if (!scoringTeamId) break;

        const yardsMatch =
          type === "FG" ? description.match(/\b(\d{1,2})\s*(?:-?\s*(?:yard|yd)s?)\b/i) : null;
        game.scoringAlert = {
          type,
          teamId: scoringTeamId,
          ...(yardsMatch ? { yards: Number(yardsMatch[1]) } : {}),
        };
        break;
      }
    }),
  );

  // Keep the pregame spread/total available after kickoff if the live
  // scoreboard drops the odds fields. Historical odds are also used for finals.
  // Finals also need moneylines and prices so the model's picks can be graded in units.
  await backfillHistoricalOdds(
    games,
    "nfl",
    (game) => game.spread === "—" || !game.total || !hasMoneylines(game.odds),
  );

  return games;
}

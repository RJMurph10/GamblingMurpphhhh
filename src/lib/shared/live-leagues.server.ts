/**
 * Which leagues have a game in progress right now, from each ESPN scoreboard (today's games). Kept for
 * 45 seconds so the league menu's pulsing squares cost at most one round of requests a minute.
 */
import { fetchJson } from "./espn-core.server";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports";

/** League id → ESPN scoreboard (the college ones ask for all of Division I, not just the top 25). */
const BOARDS: Record<string, string> = {
  nfl: "football/nfl/scoreboard",
  cfb: "football/college-football/scoreboard?groups=80&limit=300",
  nba: "basketball/nba/scoreboard",
  nhl: "hockey/nhl/scoreboard",
  mlb: "baseball/mlb/scoreboard",
  cbb: "basketball/mens-college-basketball/scoreboard?groups=50&limit=400",
  wnba: "basketball/wnba/scoreboard",
  wcbb: "basketball/womens-college-basketball/scoreboard?groups=50&limit=400",
  cbase: "baseball/college-baseball/scoreboard?limit=400",
  clax: "lacrosse/mens-college-lacrosse/scoreboard?limit=300",
  pll: "lacrosse/pll/scoreboard",
  nll: "lacrosse/nll/scoreboard",
};

let cache: { at: number; ids: string[] } | null = null;

type Event = {
  status?: { type?: { state?: string } };
  competitions?: { competitors?: { team?: { displayName?: string } }[] }[];
};

/**
 * A national-team game ("USA Men", "Canada Women"…): ESPN files the international games under the
 * PLL, but they aren't PLL games and don't make the PLL square pulse.
 */
const nationalGame = (e: Event) =>
  (e.competitions?.[0]?.competitors ?? []).some((c) =>
    /\b(men|women)$|united states|\busa\b|canada|australia|haudenosaunee|iroquois|england/i.test(
      c.team?.displayName ?? "",
    ),
  );

/** true / false, or null when ESPN didn't answer. */
async function isLive(path: string): Promise<boolean | null> {
  try {
    // the shared ESPN fetch: sends a User-Agent (ESPN turns away requests without one) and waits 12 s
    const j = (await fetchJson(`${ESPN}/${path}`)) as { events?: Event[] };
    return (j.events ?? []).some((e) => e.status?.type?.state === "in" && !nationalGame(e));
  } catch {
    return null;
  }
}

export async function fetchLiveLeagues(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 45_000) return cache.ids;
  const entries = Object.entries(BOARDS);
  const live: (boolean | null)[] = new Array(entries.length).fill(null);
  // four at a time: a Worker keeps only six connections open at once, and a queued request's timeout
  // would otherwise run out while it waits
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < entries.length) {
        const i = next++;
        live[i] = await isLive(entries[i][1]);
      }
    }),
  );
  const ids = entries.filter((_, i) => live[i]).map(([id]) => id);
  // when ESPN didn't answer at all, ask again on the next check instead of keeping "nothing live"
  if (live.some((v) => v !== null)) cache = { at: Date.now(), ids };
  return ids;
}

/* ---------- today's games in every league (the home page) ---------- */

export interface TodaySide {
  id: string;
  name: string;
  abbr: string;
  logo: string;
  score: number | null;
}

export interface TodayGame {
  league: string;
  id: string;
  start: string;
  state: "pre" | "in" | "post";
  /** ESPN's short status: "Q3 6:12", "7:00 PM EST", "Final". */
  detail: string;
  away: TodaySide;
  home: TodaySide;
}

/** The Eastern date of a time ("2026-12-20"). */
export const easternDay = (iso: string | number | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(iso));

type FullEvent = {
  id?: string;
  date?: string;
  status?: { type?: { state?: string; shortDetail?: string; detail?: string } };
  competitions?: {
    competitors?: {
      homeAway?: string;
      score?: string;
      team?: {
        id?: string;
        displayName?: string;
        shortDisplayName?: string;
        abbreviation?: string;
        logo?: string;
      };
    }[];
  }[];
};

const kept = new Map<string, { at: number; games: TodayGame[] }>();

/**
 * Every league's games on today's Eastern date, from each ESPN scoreboard (30-second cache). Yesterday's can be
 * asked for too: late games run past midnight. Any other day is empty.
 */
export async function fetchTodayGames(want?: string): Promise<TodayGame[]> {
  const days = [easternDay(Date.now()), easternDay(Date.now() - 86_400_000)];
  const day = want ?? days[0];
  if (!days.includes(day)) return [];
  const hit = kept.get(day);
  if (hit && Date.now() - hit.at < 30_000) return hit.games;
  const ymd = day.replace(/-/g, "");
  const entries = Object.entries(BOARDS);
  const out: TodayGame[][] = entries.map(() => []);
  let answered = false;
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < entries.length) {
        const i = next++;
        const [league, path] = entries[i];
        try {
          const sep = path.includes("?") ? "&" : "?";
          const j = (await fetchJson(`${ESPN}/${path}${sep}dates=${ymd}`)) as {
            events?: FullEvent[];
          };
          answered = true;
          for (const e of j.events ?? []) {
            if (!e.id || !e.date || easternDay(e.date) !== day || nationalGame(e as Event))
              continue;
            const cs = e.competitions?.[0]?.competitors ?? [];
            const side = (h: string): TodaySide => {
              const c = cs.find((x) => x.homeAway === h) ?? {};
              const n = c.score == null || c.score === "" ? null : Number(c.score);
              return {
                id: String(c.team?.id ?? ""),
                name: String(c.team?.shortDisplayName ?? c.team?.displayName ?? ""),
                abbr: String(c.team?.abbreviation ?? ""),
                logo: String(c.team?.logo ?? ""),
                score: n != null && Number.isFinite(n) ? n : null,
              };
            };
            const st = e.status?.type?.state;
            out[i].push({
              league,
              id: String(e.id),
              start: e.date,
              state: st === "in" ? "in" : st === "post" ? "post" : "pre",
              detail: String(e.status?.type?.shortDetail ?? e.status?.type?.detail ?? ""),
              away: side("away"),
              home: side("home"),
            });
          }
        } catch {
          // a league ESPN didn't answer is left out this time
        }
      }
    }),
  );
  const games = out.flat().sort((a, b) => a.start.localeCompare(b.start));
  if (answered) {
    for (const d of kept.keys()) if (!days.includes(d)) kept.delete(d);
    kept.set(day, { at: Date.now(), games });
  }
  return games;
}

let week: { at: number; day: string; ids: string[] } | null = null;

/**
 * Leagues with a game from tomorrow through six days out, so a league that's off today (the NFL on a
 * Tuesday) still has its tab on the home page. One event per league is enough; kept for 30 minutes.
 */
export async function fetchWeekLeagues(): Promise<string[]> {
  const day = easternDay(Date.now());
  if (week && week.day === day && Date.now() - week.at < 30 * 60_000) return week.ids;
  const ymd = (d: number) => easternDay(Date.now() + d * 86_400_000).replace(/-/g, "");
  const range = `${ymd(1)}-${ymd(6)}`;
  const entries = Object.entries(BOARDS);
  const has: (boolean | null)[] = new Array(entries.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < entries.length) {
        const i = next++;
        const [base, query = ""] = entries[i][1].split("?");
        const q = new URLSearchParams(query);
        q.set("limit", "5");
        q.set("dates", range);
        try {
          const j = (await fetchJson(`${ESPN}/${base}?${q}`)) as { events?: Event[] };
          has[i] = (j.events ?? []).some((e) => !nationalGame(e));
        } catch {
          // no answer: left out until the next check
        }
      }
    }),
  );
  const ids = entries.filter((_, i) => has[i]).map(([id]) => id);
  // keep a full answer only, so one failed request doesn't hide a league for half an hour
  if (has.every((v) => v !== null)) week = { at: Date.now(), day, ids };
  return ids;
}

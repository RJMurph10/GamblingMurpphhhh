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

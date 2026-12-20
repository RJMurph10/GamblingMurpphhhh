/**
 * Which leagues have a game in progress right now, from each ESPN scoreboard (today's games). Kept for
 * 45 seconds so the league menu's pulsing squares cost at most one round of requests a minute.
 */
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

async function isLive(path: string): Promise<boolean> {
  try {
    const r = await fetch(`${ESPN}/${path}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return false;
    const j = (await r.json()) as { events?: { status?: { type?: { state?: string } } }[] };
    return (j.events ?? []).some((e) => e.status?.type?.state === "in");
  } catch {
    return false;
  }
}

export async function fetchLiveLeagues(): Promise<string[]> {
  if (cache && Date.now() - cache.at < 45_000) return cache.ids;
  const entries = Object.entries(BOARDS);
  const live = await Promise.all(entries.map(([, path]) => isLive(path)));
  const ids = entries.filter((_, i) => live[i]).map(([id]) => id);
  cache = { at: Date.now(), ids };
  return ids;
}

/**
 * Server-only men's college lacrosse data. Each season comes from the saved NCAA season file
 * (props-site clax/ncaa-<year>.json, written by scripts/clax/export-ncaa.mjs every 3 hours in season), and
 * this season's live and upcoming days (yesterday through next week) are read straight from the NCAA's
 * scoreboard feed so scores move during games. The owner's saved lines (clax/lines-<year>.json) go on top.
 * Missing data stays missing.
 */
import {
  claxConfName,
  claxSeasonOf,
  ncaaLogo,
  teamsOf,
  withSavedLines,
  type ClaxGame,
  type ClaxLinesFile,
  type ClaxSeason,
  type ClaxTeamRef,
} from "./clax";

const FILES = "https://raw.githubusercontent.com/RJMurph10/gamblingnfl/props-site/clax";

const cache = new Map<string, { at: number; value: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const p = load()
    .then((value) => {
      cache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (gamblingnfl research)", Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/** The saved season file's layout (scripts/clax/export-ncaa.mjs). */
interface NcaaSeasonFile {
  season: number;
  updated?: string;
  teams: Record<string, [string, string, string]>;
  games: [
    string,
    string,
    string,
    string,
    number | null,
    string,
    string,
    number | null,
    string,
    string,
    string,
  ][];
}

function teamRef(seo: string, info?: [string, string, string]): ClaxTeamRef {
  const short = info?.[0] || seo.replace(/-/g, " ");
  return {
    id: seo,
    abbr:
      short
        .replace(/[^A-Za-z ]/g, "")
        .split(" ")
        .filter(Boolean).length > 1
        ? short
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .toUpperCase()
            .slice(0, 4)
        : short.slice(0, 4).toUpperCase(),
    name: info?.[1] || short,
    short,
    nickname: "",
    color: "#8899aa",
    logo: ncaaLogo(seo),
    confId: claxConfName(info?.[2]),
  };
}

const rank = (r: string) => {
  const n = Number(r);
  return Number.isFinite(n) && n >= 1 && n <= 25 ? n : undefined;
};

export function gameFromRow(
  row: NcaaSeasonFile["games"][number],
  teams: NcaaSeasonFile["teams"],
): ClaxGame {
  const [id, start, state, hSeo, hScore, hRank, aSeo, aScore, aRank, final] = row;
  const status = state === "final" ? "final" : state === "live" ? "live" : "scheduled";
  const ot = /OT/i.exec(final)?.[0];
  // only the day saved (no faceoff time from the NCAA): noon Eastern keeps it on that day everywhere
  const dayOnly = start.length === 10;
  return {
    id,
    date: dayOnly ? `${start}T17:00:00Z` : start,
    ...(dayOnly ? { noTime: true } : {}),
    status,
    statusDetail: final || (status === "final" ? "Final" : ""),
    period: ot ? 5 : status === "final" ? 4 : 0,
    clock: "",
    part:
      new Date(start).getUTCMonth() >= 4 && /tournament|championship/i.test(final) ? "post" : "reg",
    neutral: false,
    conference: false,
    away: {
      team: teamRef(aSeo, teams[aSeo]),
      score: aScore,
      ...(rank(aRank) ? { rank: rank(aRank) } : {}),
      periods: [],
    },
    home: {
      team: teamRef(hSeo, teams[hSeo]),
      score: hScore,
      ...(rank(hRank) ? { rank: rank(hRank) } : {}),
      periods: [],
    },
  };
}

function seasonFile(year: number): Promise<NcaaSeasonFile | null> {
  const ttl = year === claxSeasonOf() ? 10 * 60_000 : 6 * 3_600_000;
  return cached(`clax-file-${year}`, ttl, async () => {
    try {
      return (await fetchJson(`${FILES}/ncaa-${year}.json`)) as NcaaSeasonFile;
    } catch {
      return null;
    }
  });
}

function savedLines(year: number): Promise<ClaxLinesFile | null> {
  return cached(`clax-lines-${year}`, 10 * 60_000, async () => {
    try {
      return (await fetchJson(`${FILES}/lines-${year}.json`)) as ClaxLinesFile;
    } catch {
      return null;
    }
  });
}

/** One day straight from the NCAA's scoreboard (live scores), cached a minute. */
function liveDay(day: string): Promise<ClaxGame[]> {
  return cached(`clax-day-${day}`, 60_000, async () => {
    const j = await fetchJson(
      `https://data.ncaa.com/casablanca/scoreboard/lacrosse-men/d1/${day.replace(/-/g, "/")}/scoreboard.json`,
    ).catch(() => null);
    const out: ClaxGame[] = [];
    for (const { game: g } of j?.games ?? []) {
      if (!g?.gameID || !g.home?.names?.seo || !g.away?.names?.seo) continue;
      const side = (s: any) => {
        const r = rank(String(s.rank ?? ""));
        return {
          team: teamRef(s.names.seo, [
            s.names.short,
            s.names.full,
            s.conferences?.[0]?.conferenceName ?? "",
          ]),
          score: s.score === "" || s.score == null ? null : Number(s.score),
          ...(r ? { rank: r } : {}),
          periods: [] as number[],
        };
      };
      const st = String(g.gameState ?? "").toLowerCase();
      const status = st.startsWith("final")
        ? "final"
        : st === "live" || st.startsWith("in")
          ? "live"
          : "scheduled";
      const q = /(\d)/.exec(String(g.currentPeriod ?? ""))?.[1];
      out.push({
        id: String(g.gameID),
        date: g.startTimeEpoch
          ? new Date(Number(g.startTimeEpoch) * 1000).toISOString()
          : `${day}T17:00:00Z`,
        status,
        statusDetail: String(g.finalMessage || g.currentPeriod || ""),
        period: /OT/i.test(String(g.currentPeriod ?? g.finalMessage ?? ""))
          ? 5
          : q
            ? Number(q)
            : status === "final"
              ? 4
              : 0,
        clock: String(g.contestClock ?? ""),
        part: "reg",
        neutral: false,
        conference: false,
        away: side(g.away),
        home: side(g.home),
      });
    }
    return out;
  });
}

export async function fetchClaxSeason(year = claxSeasonOf()): Promise<ClaxSeason> {
  const [file, lines] = await Promise.all([seasonFile(year), savedLines(year)]);
  const byId = new Map<string, ClaxGame>();
  for (const row of file?.games ?? []) byId.set(row[0], gameFromRow(row, file!.teams));
  // this season: today's (and the next week's) games from the NCAA directly, so live scores move
  if (year === claxSeasonOf()) {
    const days = Array.from({ length: 9 }, (_, i) =>
      new Date(Date.now() + (i - 1) * 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10),
    ).filter((d) => d.startsWith(String(year)));
    for (const g of (await Promise.all(days.map(liveDay))).flat()) {
      const saved = byId.get(g.id);
      byId.set(g.id, saved ? { ...saved, ...g, odds: saved.odds } : g);
    }
  }
  const games = withSavedLines(
    [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)),
    lines,
  );
  return {
    season: year,
    games,
    teams: teamsOf(games),
    linesUpdated: lines?.updated ?? null,
    resultsUpdated: file?.updated ?? null,
  };
}

/** One game, from the season files (this season first, then back to 2019). */
export async function fetchClaxGame(gameId: string): Promise<ClaxGame | null> {
  for (let y = claxSeasonOf(); y >= 2019; y--) {
    const s = await fetchClaxSeason(y);
    const g = s.games.find((x) => x.id === gameId);
    if (g) return g;
  }
  return null;
}

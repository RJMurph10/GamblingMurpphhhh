/**
 * College lacrosse play-by-play and box scores (ncaa.com's game center, saved by scripts/clax/pbp.mjs to
 * props-site clax/pbp/<year>/<game id>.json). Play-by-play: 2022 onward, nearly every Division I game.
 */
import { useQueries, useQuery } from "@tanstack/react-query";
import type { ClaxGame } from "./clax";

/** [period, clock left "MM:SS", side (1 home, 0 away, -1 neither), text, home score, away score]. */
export type ClaxPlay = [number, string, number, string, number | null, number | null];

const FILES = "https://raw.githubusercontent.com/RJMurph10/GamblingMurpphhhh/props-site/clax/pbp";

/** The first season with saved play-by-play (ncaa.com has none for lacrosse before 2022). */
export const CLAX_PBP_FIRST = 2022;

const seasonOfGame = (g: ClaxGame) => Number(g.date.slice(0, 4));

/** [number, name, goals, assists, shots, shots on goal, ground balls, turnovers, caused turnovers,
 * penalties, penalty seconds, man-up goals, game-winners, starter 1/0, position (box scores saved from
 * Dec 2026 on: "A", "M", "D", "LSM", "SSDM", "FO", "G" or "")]. */
export type ClaxBoxPlayer = [
  number,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string?,
];
/** [number, name, minutes, goals allowed, saves]. */
export type ClaxBoxGoalie = [number, string, number, number, number];
export interface ClaxBoxTeam {
  players: ClaxBoxPlayer[];
  goalies: ClaxBoxGoalie[];
  team: {
    goals: number;
    assists: number;
    shots: number;
    sog: number;
    gb: number;
    to: number;
    ct: number;
    pen: number;
    penSec: number;
    ppg: number;
    ppo: number;
    ga: number;
    saves: number;
  };
}
export interface ClaxGameFile {
  plays: ClaxPlay[];
  box?: { home: ClaxBoxTeam; away: ClaxBoxTeam; fromPlays?: boolean };
}

async function load(year: number, id: string): Promise<ClaxGameFile | null> {
  try {
    const r = await fetch(`${FILES}/${year}/${encodeURIComponent(id)}.json`);
    if (!r.ok) return null;
    const j = (await r.json()) as Partial<ClaxGameFile>;
    const plays = cleanPlays(j.plays ?? []);
    // an empty box score (the NCAA has none before 2023): build one from the plays instead
    // names saved title-cased from capitals ("Mccool"): McCool
    const mc = (t?: ClaxBoxTeam) => {
      if (!t) return;
      for (const p of t.players)
        p[1] = p[1].replace(/\b(Mc)([a-z])/g, (_, a, b: string) => a + b.toUpperCase());
      for (const g of t.goalies)
        g[1] = g[1].replace(/\b(Mc)([a-z])/g, (_, a, b: string) => a + b.toUpperCase());
    };
    mc(j.box?.home);
    mc(j.box?.away);
    const fromPlays = plays.length ? boxFromPlays(plays) : undefined;
    let box = j.box?.home.players.length && j.box.away.players.length ? j.box : fromPlays;
    // the NCAA box score often leaves its goalies out: the plays name them
    if (box && fromPlays && box !== fromPlays)
      box = {
        away: {
          ...box.away,
          goalies: box.away.goalies.length ? box.away.goalies : fromPlays.away.goalies,
        },
        home: {
          ...box.home,
          goalies: box.home.goalies.length ? box.home.goalies : fromPlays.home.goalies,
        },
      };
    return { plays, box };
  } catch {
    return null;
  }
}

/** A finished game's saved play-by-play and box score, or null when there's neither. */
export function useClaxGameFile(game: ClaxGame | null | undefined): ClaxGameFile | null {
  const year = game ? seasonOfGame(game) : 0;
  const enabled = Boolean(game && game.status === "final" && year >= CLAX_BOX_FIRST);
  const q = useQuery({
    queryKey: ["clax-pbp", year, game?.id],
    queryFn: () => load(year, game!.id),
    enabled,
    staleTime: Infinity,
  });
  return enabled ? (q.data ?? null) : null;
}

/** The saved files for a team's finished games (2022 on), by game id; still loading ones are left out. */
export function useClaxGameFiles(games: ClaxGame[]): {
  files: Map<string, ClaxGameFile>;
  loading: boolean;
} {
  const wanted = games.filter((g) => g.status === "final" && seasonOfGame(g) >= CLAX_PBP_FIRST);
  const qs = useQueries({
    queries: wanted.map((g) => ({
      queryKey: ["clax-pbp", seasonOfGame(g), g.id],
      queryFn: () => load(seasonOfGame(g), g.id),
      staleTime: Infinity,
    })),
  });
  const files = new Map<string, ClaxGameFile>();
  qs.forEach((q, i) => {
    if (q.data?.box) files.set(wanted[i].id, q.data);
  });
  return { files, loading: qs.some((q) => q.isLoading) };
}

/** The first season the NCAA may have a box score for (play-by-play starts in 2022). */
export const CLAX_BOX_FIRST = 2019;

/** A shouted word in normal case: "CARACCIOLO" → "Caracciolo", "O'ROURKE" → "O'Rourke", "McGOVERN" → "McGovern". */
const wordCase = (w: string) => {
  if (!/[A-Z]{3,}/.test(w)) return w;
  const mc = /^(Mc|Mac)(.+)$/.exec(w);
  const cap = (x: string) =>
    x.toLowerCase().replace(/(^|['-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
  return mc ? mc[1] + cap(mc[2]) : cap(w);
};

/** "McMeekin, Andrew" → "Andrew McMeekin"; "CARACCIOLO, Luke" → "Luke Caracciolo". */
export const firstLast = (name: string) => {
  const m = /^([^,]+),\s*(.+)$/.exec(name.trim());
  const full = m ? `${m[2]} ${m[1]}` : name.trim();
  return full.split(/\s+/).map(wordCase).join(" ");
};

/** The player after the team abbreviation: "PU Wade, Tucker HIGH, SAVE X" → "Wade, Tucker". */
export const nameAfterTeam = (rest: string) =>
  rest
    .replace(/^\S+\s+/, "")
    .split(/\s+\(|, SAVE |, Assist by |, goal number /i)[0]
    .replace(/\s+(WIDE|HIGH|BLOCKED|LOW|HIT POST|HIT CROSSBAR|POST|CROSSBAR)\.?$/i, "")
    .replace(/\.$/, "")
    .trim();

/** "Assist by GROENINGER, Kevin, goal number 7…" → "Kevin Groeninger". */
export const assistOf = (text: string) => {
  const m = /Assist by (.+?)(?:, goal number|\.?$)/i.exec(text);
  return m ? firstLast(m[1].replace(/\.$/, "")) : undefined;
};

/**
 * The NCAA feed repeats plays (2022 games list most plays several times; a corrected goal can appear
 * twice with different clocks): keep the first of each period + clock + text, and one goal per score.
 */
export function cleanPlays(plays: ClaxPlay[]): ClaxPlay[] {
  const seen = new Set<string>();
  const scores = new Set<string>();
  const out: ClaxPlay[] = [];
  for (const p of plays) {
    const k = `${p[0]}|${p[1]}|${p[3]}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (/^GOAL\b/i.test(p[3]) && p[4] != null && p[5] != null) {
      const sc = `${p[4]}-${p[5]}`;
      if (scores.has(sc)) continue;
      scores.add(sc);
    }
    out.push(p);
  }
  return out;
}

/** A box score counted from the plays, for games the NCAA has plays but no box score for (2022). */
export function boxFromPlays(plays: ClaxPlay[]): ClaxGameFile["box"] | undefined {
  if (!plays.some((p) => /^GOAL\b/i.test(p[3]))) return undefined;
  const sides = [0, 1].map(() => ({
    players: new Map<string, ClaxBoxPlayer>(),
    goalies: new Map<string, ClaxBoxGoalie>(),
    goalie: "",
    ppg: 0,
    ppo: 0,
  }));
  const player = (s: number, raw: string) => {
    const name = firstLast(raw);
    const m = sides[s].players;
    if (!m.has(name)) m.set(name, [0, name, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    return m.get(name)!;
  };
  const goalie = (s: number, name: string) => {
    const m = sides[s].goalies;
    if (!m.has(name)) m.set(name, [0, name, 0, 0, 0]);
    return m.get(name)!;
  };

  for (const [, , side, text] of plays) {
    if (side !== 0 && side !== 1) continue;
    const other = 1 - side;
    let m: RegExpExecArray | null;
    if ((m = /^(.+?) at goalie for /i.exec(text))) {
      sides[side].goalie = firstLast(m[1]);
      goalie(side, sides[side].goalie);
    } else if ((m = /^GOAL by (.+)$/i.exec(text))) {
      const w = nameAfterTeam(m[1]);
      if (w) {
        const p = player(side, w);
        p[2] += 1;
        p[4] += 1;
        p[5] += 1;
        if (/MAN-UP/i.test(text)) {
          p[11] += 1;
          sides[side].ppg += 1;
        }
      }
      const a = assistOf(text);
      if (a) player(side, a)[3] += 1;
      if (sides[other].goalie) goalie(other, sides[other].goalie)[3] += 1;
    } else if ((m = /^Shot by (.+)$/i.exec(text))) {
      const w = nameAfterTeam(m[1]);
      if (w) {
        const p = player(side, w);
        p[4] += 1;
        const sv = /SAVE (.+?)\.?$/i.exec(text);
        if (sv) {
          p[5] += 1;
          goalie(other, firstLast(sv[1]))[4] += 1;
        }
      }
    } else if ((m = /^Turnover by (.+)$/i.exec(text))) {
      const w = nameAfterTeam(m[1]);
      if (w) player(side, w)[7] += 1;
      const ct = /caused by ([^)]+)\)/i.exec(text);
      if (ct) player(other, ct[1])[8] += 1;
    } else if ((m = /^Penalty on (.+)$/i.exec(text))) {
      const w = nameAfterTeam(m[1]);
      const t = /\/(\d+):(\d{2})\)/.exec(text);
      if (w) {
        const p = player(side, w);
        p[9] += 1;
        if (t) p[10] += Number(t[1]) * 60 + Number(t[2]);
      }
      sides[other].ppo += 1;
    }
    // ground balls, including the one folded into a faceoff ("…won by ND, [11:04] Ground ball pickup by ND X.")
    for (const g of text.matchAll(/Ground ball pickup by \S+ ([^.[]+?)\.?(?=$|\s*\[)/gi))
      player(side, g[1])[6] += 1;
  }
  const team = (s: number) => {
    const players = [...sides[s].players.values()];
    const sum = (i: number) => players.reduce((t, p) => t + (p[i] as number), 0);
    const goalies = [...sides[s].goalies.values()].filter((g) => g[3] + g[4] > 0);
    return {
      players,
      goalies,
      team: {
        goals: sum(2),
        assists: sum(3),
        shots: sum(4),
        sog: sum(5),
        gb: sum(6),
        to: sum(7),
        ct: sum(8),
        pen: sum(9),
        penSec: sum(10),
        ppg: sides[s].ppg,
        ppo: sides[s].ppo,
        ga: goalies.reduce((t, g) => t + g[3], 0),
        saves: goalies.reduce((t, g) => t + g[4], 0),
      },
    };
  };
  return { away: team(0), home: team(1), fromPlays: true };
}

/** What a play is, for the feed's filters and the team stats. */
export type ClaxPlayKind =
  "goal" | "shot" | "fo" | "gb" | "to" | "clear" | "pen" | "timeout" | "other";

export function playKind(text: string): ClaxPlayKind {
  if (/^GOAL\b/i.test(text)) return "goal";
  if (/^Shot\b/i.test(text)) return "shot";
  if (/^Faceoff\b/i.test(text)) return "fo";
  if (/^Ground ball/i.test(text)) return "gb";
  if (/^Turnover\b/i.test(text)) return "to";
  if (/^Clear attempt/i.test(text)) return "clear";
  if (/^Penalty\b/i.test(text)) return "pen";
  if (/^Timeout\b/i.test(text)) return "timeout";
  return "other";
}

export interface ClaxPlayStats {
  /** Faceoffs won: [away, home]. */
  faceoffs: [number, number];
  /** Clears: [[good, tries] away, [good, tries] home]. */
  clears: [[number, number], [number, number]];
  /** Faceoffs each player took: name → [won, lost]. */
  foPlayers: Map<string, [number, number]>;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/**
 * Faceoffs and clears from the play-by-play (the NCAA box score doesn't carry them). A faceoff play is
 * the winner's ("Faceoff A vs B won by ND"): of the two names, the one on the winning side's box score
 * won it.
 */
export function claxPlayStats(plays: ClaxPlay[], box?: ClaxGameFile["box"]): ClaxPlayStats {
  const faceoffs: [number, number] = [0, 0];
  const clears: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const foPlayers = new Map<string, [number, number]>();
  const roster = [box?.away, box?.home].map(
    (t) => new Set((t?.players ?? []).map((p) => norm(p[1]))),
  );
  for (const [, , side, text] of plays) {
    if (side !== 0 && side !== 1) continue;
    const kind = playKind(text);
    if (kind === "fo") {
      faceoffs[side] += 1;
      const m = /^Faceoff (.+?) vs (.+?) won by/i.exec(text);
      if (!m) continue;
      const names = [firstLast(m[1]), firstLast(m[2])];
      const winner = names.find((n) => roster[side].has(norm(n)));
      if (!winner) continue;
      const loser = names.find((n) => n !== winner)!;
      const w = foPlayers.get(winner) ?? [0, 0];
      foPlayers.set(winner, [w[0] + 1, w[1]]);
      const l = foPlayers.get(loser) ?? [0, 0];
      foPlayers.set(loser, [l[0], l[1] + 1]);
    } else if (kind === "clear") {
      clears[side][1] += 1;
      if (/good/i.test(text)) clears[side][0] += 1;
    }
  }
  return { faceoffs, clears, foPlayers };
}

/** A player's faceoffs by box score name. */
export const foOf = (stats: ClaxPlayStats, name: string) => {
  for (const [k, v] of stats.foPlayers) if (norm(k) === norm(name)) return v;
  return undefined;
};

export interface ClaxGoal {
  period: number;
  clock: string;
  home: boolean;
  scorer: string;
  assist?: string;
  /** "MAN-UP", "EMPTY NET"… */
  tags: string[];
  homeScore: number;
  awayScore: number;
}

/** Every goal with its scorer, assist and the score after it. */
export function claxGoals(plays: ClaxPlay[]): ClaxGoal[] {
  const out: ClaxGoal[] = [];
  for (const [period, clock, side, text, hs, as] of plays) {
    const m = /^GOAL by (.+)$/i.exec(text);
    if (!m || hs == null || as == null) continue;
    const scorer = firstLast(nameAfterTeam(m[1]));
    const head = m[1].split(/, Assist by |, goal number /i)[0];
    const tags = [...head.matchAll(/\(([^)]+)\)/g)]
      .map((t) => t[1])
      .filter((t) => !/FIRST GOAL/i.test(t));
    const assist = assistOf(text);
    out.push({
      period,
      clock,
      home: side === 1,
      scorer,
      assist,
      tags,
      homeScore: hs,
      awayScore: as,
    });
  }
  return out;
}

/** A team's season totals (or its opponents'). */
export interface ClaxTotals {
  gp: number;
  goals: number;
  assists: number;
  shots: number;
  sog: number;
  ppg: number;
  ppo: number;
  fo: number;
  foTotal: number;
  gb: number;
  clears: number;
  clearTries: number;
  to: number;
  ct: number;
  saves: number;
  ga: number;
  pen: number;
  penSec: number;
}

export interface ClaxSeasonPlayer {
  name: string;
  number: number;
  gp: number;
  g: number;
  a: number;
  sh: number;
  sog: number;
  gb: number;
  to: number;
  ct: number;
  ppg: number;
  gwg: number;
  pen: number;
  penSec: number;
  foW: number;
  foL: number;
  /** The NCAA's roster position from the box scores ("" when none is saved yet). */
  pos: string;
}

export interface ClaxSeasonGoalie {
  name: string;
  number: number;
  gp: number;
  ga: number;
  saves: number;
}

const zero = (): ClaxTotals => ({
  gp: 0,
  goals: 0,
  assists: 0,
  shots: 0,
  sog: 0,
  ppg: 0,
  ppo: 0,
  fo: 0,
  foTotal: 0,
  gb: 0,
  clears: 0,
  clearTries: 0,
  to: 0,
  ct: 0,
  saves: 0,
  ga: 0,
  pen: 0,
  penSec: 0,
});

/**
 * A team's season from its games' box scores and play-by-play: its totals, its opponents' totals, and
 * every player's and goalie's season line (players matched by name; a jersey change keeps the latest).
 */
export function claxTeamSeason(
  teamId: string,
  games: ClaxGame[],
  files: Map<string, ClaxGameFile>,
) {
  const team = zero();
  const opp = zero();
  const players = new Map<string, ClaxSeasonPlayer>();
  const goalies = new Map<string, ClaxSeasonGoalie>();
  const key = (n: string) => norm(n);
  for (const g of games) {
    const f = files.get(g.id);
    if (!f?.box) continue;
    const home = g.home.team.id === teamId;
    const mine = home ? f.box.home : f.box.away;
    const theirs = home ? f.box.away : f.box.home;
    const ps = f.plays.length ? claxPlayStats(f.plays, f.box) : null;
    const add = (t: ClaxTotals, b: ClaxBoxTeam, side: 0 | 1) => {
      t.gp += 1;
      t.goals += b.team.goals;
      t.assists += b.team.assists;
      t.shots += b.team.shots;
      t.sog += b.team.sog;
      t.ppg += b.team.ppg;
      t.ppo += b.team.ppo;
      t.gb += b.team.gb;
      t.to += b.team.to;
      t.ct += b.team.ct;
      t.saves += b.team.saves;
      t.ga += b.team.ga;
      t.pen += b.team.pen;
      t.penSec += b.team.penSec;
      if (ps) {
        t.fo += ps.faceoffs[side];
        t.foTotal += ps.faceoffs[0] + ps.faceoffs[1];
        t.clears += ps.clears[side][0];
        t.clearTries += ps.clears[side][1];
      }
    };
    add(team, mine, home ? 1 : 0);
    add(opp, theirs, home ? 0 : 1);
    for (const p of mine.players) {
      const k = key(p[1]);
      const cur =
        players.get(k) ??
        ({
          name: p[1],
          number: p[0],
          gp: 0,
          g: 0,
          a: 0,
          sh: 0,
          sog: 0,
          gb: 0,
          to: 0,
          ct: 0,
          ppg: 0,
          gwg: 0,
          pen: 0,
          penSec: 0,
          foW: 0,
          foL: 0,
          pos: "",
        } as ClaxSeasonPlayer);
      cur.gp += 1;
      cur.g += p[2];
      cur.a += p[3];
      cur.sh += p[4];
      cur.sog += p[5];
      cur.gb += p[6];
      cur.to += p[7];
      cur.ct += p[8];
      cur.pen += p[9];
      cur.penSec += p[10];
      cur.ppg += p[11];
      cur.gwg += p[12];
      if (p[0]) cur.number = p[0];
      if (p[14]) cur.pos = p[14];
      const fo = ps ? foOf(ps, p[1]) : undefined;
      if (fo) {
        cur.foW += fo[0];
        cur.foL += fo[1];
      }
      players.set(k, cur);
    }
    for (const gl of mine.goalies) {
      const k = key(gl[1]);
      const cur = goalies.get(k) ?? { name: gl[1], number: gl[0], gp: 0, ga: 0, saves: 0 };
      cur.gp += 1;
      cur.ga += gl[3];
      cur.saves += gl[4];
      if (gl[0]) cur.number = gl[0];
      goalies.set(k, cur);
    }
  }
  return {
    team,
    opp,
    players: [...players.values()].filter(
      (p) => p.g + p.a + p.sh + p.gb + p.ct + p.foW + p.foL > 0,
    ),
    // the box score sometimes logs team saves and goalie changes as "by Team" / "Thomas by Ricciardelli"
    goalies: [...goalies.values()].filter(
      (g) => g.ga + g.saves > 0 && !/\bby\b|\bteam\b/i.test(g.name),
    ),
  };
}

/** The position groups of a team's player sheet, in order. */
export const CLAX_GROUPS = ["Attack", "Midfield", "Faceoff", "Defense", "Goalies"] as const;
export type ClaxGroup = (typeof CLAX_GROUPS)[number] | "Attack & midfield";

/**
 * A player's group: the NCAA's position when the box scores have it, else from his season — a goalie,
 * a faceoff man (most of his touches are faceoffs), a defender (hardly shoots or scores), else an attackman
 * or midfielder (the box scores can't tell those two apart).
 */
export function claxGroupOf(p: ClaxSeasonPlayer, goalie: boolean): ClaxGroup {
  const pos = p.pos.toUpperCase();
  if (pos === "G" || pos === "GK" || goalie) return "Goalies";
  if (pos === "FO" || pos === "FOGO") return "Faceoff";
  if (pos === "A") return "Attack";
  if (pos === "M" || pos === "MF") return "Midfield";
  if (pos === "D" || pos === "LSM" || pos === "SSDM" || pos === "DM") return "Defense";
  const fo = p.foW + p.foL;
  if (fo >= Math.max(20, 3 * p.gp) && fo > 2 * (p.sh + p.gb)) return "Faceoff";
  if (p.gp && p.sh / p.gp < 0.75 && (p.g + p.a) / p.gp < 0.4 && (p.gb + p.ct) / p.gp >= 0.5)
    return "Defense";
  return "Attack & midfield";
}

/** A player's link key within his team: "josh-yago". */
export const claxPlayerSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export interface ClaxPlayerGame {
  game: ClaxGame;
  home: boolean;
  g: number;
  a: number;
  sh: number;
  sog: number;
  gb: number;
  to: number;
  ct: number;
  foW: number;
  foL: number;
  saves: number | null;
  ga: number | null;
}

/** One player's games for his team (from the box scores; faceoffs from the play-by-play). */
export function claxPlayerGames(
  teamId: string,
  slug: string,
  games: ClaxGame[],
  files: Map<string, ClaxGameFile>,
): { name: string; number: number; pos: string; log: ClaxPlayerGame[] } | null {
  let name = "";
  let number = 0;
  let pos = "";
  const log: ClaxPlayerGame[] = [];
  for (const g of [...games].sort((a, b) => a.date.localeCompare(b.date))) {
    const f = files.get(g.id);
    if (!f?.box) continue;
    const home = g.home.team.id === teamId;
    const mine = home ? f.box.home : f.box.away;
    const p = mine.players.find((x) => claxPlayerSlug(x[1]) === slug);
    const gl = mine.goalies.find((x) => claxPlayerSlug(x[1]) === slug);
    if (!p && !gl) continue;
    name = (p ?? gl)![1];
    if ((p ?? gl)![0]) number = (p ?? gl)![0];
    if (p?.[14]) pos = p[14];
    const ps = p && f.plays.length ? claxPlayStats(f.plays, f.box) : null;
    const fo = ps ? foOf(ps, p![1]) : undefined;
    log.push({
      game: g,
      home,
      g: p?.[2] ?? 0,
      a: p?.[3] ?? 0,
      sh: p?.[4] ?? 0,
      sog: p?.[5] ?? 0,
      gb: p?.[6] ?? 0,
      to: p?.[7] ?? 0,
      ct: p?.[8] ?? 0,
      foW: fo?.[0] ?? 0,
      foL: fo?.[1] ?? 0,
      saves: gl ? gl[4] : null,
      ga: gl ? gl[3] : null,
    });
  }
  return log.length ? { name, number, pos, log } : null;
}

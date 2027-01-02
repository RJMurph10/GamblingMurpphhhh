/**
 * Prop leads: rules that won in past seasons, tracked live before any becomes a ★. Picks come from
 * scripts/line-history/prop-leads.mjs (hourly) → props-site/leads/props.json. The past records below are from the
 * December 25, 2026 research at saved prices; the cuts were chosen on the same seasons, so expect less live.
 */
export type LeadLeague = "nfl" | "nba" | "mlb";

export interface LeadPick {
  lead: string;
  league: LeadLeague;
  id: string;
  date: string;
  game: string;
  player: string;
  team: string;
  market: string;
  side: "over" | "under";
  /** Line and price when the pick first qualified. */
  line: number;
  price: number;
  /** The book, or its tag on the saved board; picks from before January 2027 have none and were DraftKings'. */
  book?: string;
  /** Why this player fits, e.g. "121 yards last game". */
  note: string;
  at: string;
  actual?: number;
  result?: "win" | "loss" | "push" | "void";
}
export interface LeadsFile {
  updated: string;
  liveFrom: string;
  picks: LeadPick[];
}

export interface Lead {
  key: string;
  league: LeadLeague;
  name: string;
  /** Past seasons: wins, losses, return in %. */
  past: [wins: number, losses: number, roi: number];
  seasons: string;
}

export const LEADS: Lead[] = [
  {
    key: "qb-carries",
    league: "nfl",
    name: "Road QB carries under, line 4+ and no higher than his average",
    past: [85, 33, 36.7],
    seasons: "2024–26",
  },
  {
    key: "qb-carries-other",
    league: "nfl",
    name: "Other road QB carries unders, line 4+",
    past: [52, 35, 5.5],
    seasons: "2024–26",
  },
  {
    key: "playoff-qb-carries",
    league: "nfl",
    name: "Playoffs: QB who averages 5+ carries, carries over, -150 or better",
    past: [8, 6, 12.3],
    seasons: "2024–25 playoffs",
  },
  {
    key: "playoff-top-wr",
    league: "nfl",
    name: "Playoffs: team's top WR, 5+ catches a game, getting 6+ points, receiving yards over, -130 or better",
    past: [42, 14, 40],
    seasons: "1999–2025, lines estimated",
  },
  {
    key: "first-back",
    league: "nfl",
    name: "First game back, receptions under, -130 or better",
    past: [57, 29, 38.1],
    seasons: "2024–26",
  },
  {
    key: "big-back",
    league: "nfl",
    name: "225+ lb back vs a light front, rush yards under",
    past: [53, 30, 19.1],
    seasons: "2024–26",
  },
  {
    key: "west-early",
    league: "nfl",
    name: "West team, early road kickoff, rush yards under",
    past: [74, 49, 14.1],
    seasons: "2024–26",
  },
  {
    key: "after-100",
    league: "nfl",
    name: "100+ yards last game, receptions under",
    past: [147, 91, 13.3],
    seasons: "2024–26",
  },
  {
    key: "running-qb",
    league: "nfl",
    name: "Road running QB, rush yards under, line 30+",
    past: [53, 25, 23.4],
    seasons: "2024–26",
  },
  {
    key: "running-qb-other",
    league: "nfl",
    name: "Home running QB, rush yards under, line 30+",
    past: [44, 34, 1.5],
    seasons: "2024–26",
  },
  {
    key: "tackles",
    league: "nfl",
    name: "Tackles + assists under, average 20%+ below the line",
    past: [122, 76, 11.9],
    seasons: "2024–26",
  },
  {
    key: "solo-tackles",
    league: "nfl",
    name: "Solo tackles under, line above his usual line",
    past: [193, 109, 13.7],
    seasons: "2025 and since Nov 15, 2026",
  },
  {
    key: "line-out",
    league: "nfl",
    name: "O-line starter out, RB rush + receiving yards under",
    past: [164, 107, 12.6],
    seasons: "2024–26",
  },
  {
    key: "dog-kicker",
    league: "nfl",
    name: "3+ underdog's kicker, field goals over, -130 or better",
    past: [179, 138, 13.8],
    seasons: "2024–26",
  },
  {
    key: "b2b-blocks",
    league: "nba",
    name: "Blocks under on the second night of a back-to-back, line 1.5+ or plus money",
    past: [460, 417, 8.2],
    seasons: "2022–26",
  },
  {
    key: "line-jump",
    league: "nba",
    name: "Rebounds + assists under, line up 1+ since his last game, on the road",
    past: [1168, 837, 6.8],
    seasons: "2024–26",
  },
  {
    key: "long-absence",
    league: "nba",
    name: "First game back after missing 6+, rebounds under, on the road",
    past: [72, 38, 25.7],
    seasons: "2022–26",
  },
  {
    key: "long-absence-other",
    league: "nba",
    name: "First game back after missing 6+, rebounds under, at home",
    past: [85, 74, 1.2],
    seasons: "2022–26",
  },
  {
    key: "good-pen",
    league: "mlb",
    name: "Day game, total 8.5 or lower, better-than-average bullpen: starter's earned runs under",
    past: [397, 264, 15],
    seasons: "2024–26",
  },
];

const payout = (price: number) => (price > 0 ? price / 100 : 100 / -price);

export interface LeadRecord {
  wins: number;
  losses: number;
  pushes: number;
  units: number;
}
/** Live record at 1 unit a pick; voids (the player didn't play) don't count. */
export function leadRecord(picks: LeadPick[]): LeadRecord {
  const r: LeadRecord = { wins: 0, losses: 0, pushes: 0, units: 0 };
  for (const p of picks) {
    if (p.result === "win") {
      r.wins += 1;
      r.units += payout(p.price);
    } else if (p.result === "loss") {
      r.losses += 1;
      r.units -= 1;
    } else if (p.result === "push") r.pushes += 1;
  }
  return r;
}

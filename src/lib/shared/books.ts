/**
 * Sportsbook identity for logos: any way the site writes a book (SportsGameOdds / Odds API keys, display
 * names, the short tags "DK", "FD"…) → one key with an icon in public/books/<key>.png (each book's own
 * site icon, 64px). Bally Bet (no usable icon) and PointsBet (its US site is now Fanatics) stay as text.
 */
const ALIASES: Record<string, string> = {
  draftkings: "draftkings",
  dk: "draftkings",
  fanduel: "fanduel",
  fd: "fanduel",
  betmgm: "betmgm",
  mgm: "betmgm",
  caesars: "caesars",
  williamhill: "caesars",
  williamhillus: "caesars",
  czr: "caesars",
  thescorebet: "thescorebet",
  thescore: "thescorebet",
  score: "thescorebet",
  espnbet: "thescorebet",
  fanatics: "fanatics",
  fan: "fanatics",
  hardrock: "hardrockbet",
  hardrockbet: "hardrockbet",
  hr: "hardrockbet",
  bet365: "bet365",
  "365": "bet365",
  betrivers: "betrivers",
  bovada: "bovada",
  betonline: "betonline",
  betonlineag: "betonline",
  unibet: "unibet",
  unibetus: "unibet",
  pinnacle: "pinnacle",
  betparx: "betparx",
};

export const BOOK_DISPLAY: Record<string, string> = {
  draftkings: "DraftKings",
  fanduel: "FanDuel",
  betmgm: "BetMGM",
  caesars: "Caesars",
  thescorebet: "theScore Bet",
  fanatics: "Fanatics",
  hardrockbet: "Hard Rock Bet",
  bet365: "bet365",
  betrivers: "BetRivers",
  bovada: "Bovada",
  betonline: "BetOnline",
  unibet: "Unibet",
  pinnacle: "Pinnacle",
  betparx: "BetParx",
};

/** The logo key for a book however it's written, or null for an unknown book ("Consensus"…). */
export function bookKey(book: string | null | undefined): string | null {
  if (!book) return null;
  const k = book.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ALIASES[k] ?? null;
}

/** Icons drawn dark on dark (Fanatics' black F): shown on a white tile so they read on the dark panels. */
export const DARK_ICONS = new Set(["fanatics"]);

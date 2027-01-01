/**
 * Sportsbook identity for logos: any way the site writes a book (SportsGameOdds / Odds API keys, display
 * names, the short tags "DK", "FD"…) → one key with an icon in public/books/<key>.png (64px).
 * Icons are each book's sportsbook app icon from the US App Store (DraftKings Sports & Casino, Caesars
 * Sportsbook, Fanatics Sports & Casino…), not the parent brand's logo. Offshore books with no US app
 * (Bovada, BetOnline, Pinnacle) and Unibet use their site icon. PointsBet (its US site is now Fanatics)
 * stays as text.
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
  ballybet: "ballybet",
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
  ballybet: "Bally Bet",
};

/** The logo key for a book however it's written, or null for an unknown book ("Consensus"…). */
export function bookKey(book: string | null | undefined): string | null {
  if (!book) return null;
  const k = book.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ALIASES[k] ?? null;
}

/** Icons drawn dark on dark: shown on a white tile so they read on the dark panels (none today). */
export const DARK_ICONS = new Set<string>();

/** One book, or every book tied at a price. */
export type Books = string | readonly string[] | null | undefined;

/** The books we have a logo for, once each, in the order given. */
export function knownBooks(books: Books): string[] {
  const seen = new Set<string>();
  return (typeof books === "string" ? [books] : (books ?? [])).filter((b) => {
    const key = bookKey(b);
    return key !== null && !seen.has(key) && seen.add(key);
  });
}

/** A price and the books that have it. No price: the books have the line, but what they charged wasn't saved. */
export interface BookedAt {
  books: string[];
  price: number | null;
}

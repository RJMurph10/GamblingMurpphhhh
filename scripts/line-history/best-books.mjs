/**
 * The best price on each side of a prop across the sportsbooks, and every book that has it:
 *   [player, market, line, best over, its book, best under, its book, books tied on the over?, on the under?]
 * The two lists are there only when more than one book is tied at the best price.
 */
const pay = (p) => (p > 0 ? p / 100 : 100 / -p);

/** Puts one book's price into a row when it's the best so far, or adds the book when it ties. `at`: 3 over, 5 under. */
export function offer(row, at, price, book) {
  if (price == null) return;
  const gain = row[at] == null ? 1 : pay(price) - pay(row[at]);
  if (gain < -1e-9) return;
  const ties = (row.ties ??= {});
  if (gain > 1e-9) {
    [row[at], row[at + 1]] = [price, book];
    ties[at] = [book];
  } else if (!ties[at].includes(book)) ties[at].push(book);
}

/** The row as saved: the tied books go on the end, when a side has any. */
export function saved(row) {
  const { 3: over, 5: under } = row.ties ?? {};
  const list = (b) => (b && b.length > 1 ? b : null);
  return list(over) || list(under)
    ? [...row.slice(0, 7), list(over), list(under)]
    : row.slice(0, 7);
}

const HOUR = 3_600_000;
const chance = (p) => (p < 0 ? -p / (100 - p) : 100 / (100 + p));
/** How much dearer (in the chance a price needs) a better number may be before it's just an alternate line: −112 to −123. */
const DEARER = 0.025;
/** Two price sources count together when their pulls are this close. */
const TOGETHER = 16 * HOUR;

/**
 * One prop across the sportsbooks, from the newest pull of each price source (SportsGameOdds has Caesars, The Odds
 * API has Hard Rock). `pulls`: [{ at, rows, carries }], rows: Map(line → [over, book, under, book, tied?, tied?]),
 * carries: the books in the whole pull. The newest pull is the base; an older one only adds books the newer ones lack.
 */
export function shop(pulls) {
  const byLine = new Map(); // line → a row for offer(): [, , line, over, book, under, book]
  const order = [...pulls].sort((a, b) => b.at - a.at);
  const have = new Set();
  for (const p of order) {
    if (order[0].at - p.at > TOGETHER) break;
    for (const [line, s] of p.rows) {
      const row = byLine.get(line) ?? ["", "", line, null, null, null, null];
      for (const [i, at, tied] of [
        [0, 3, 4],
        [2, 5, 5],
      ])
        for (const book of s[tied] ?? [s[i + 1]])
          if (book && !have.has(book)) offer(row, at, s[i], book);
      byLine.set(line, row);
    }
    for (const b of p.carries) have.add(b);
  }
  return {
    /** The best price on each side at this number: [over, book, under, book, tied?, tied?] | null. */
    at: (line) => (byLine.has(line) ? saved(byLine.get(line)).slice(3) : null),
    /**
     * Each side's better number than `line`, at about the same price: [over, under], each [line, price, books] | null.
     * Nothing when no book had `line` itself at the pull: the market has moved since.
     */
    better(line) {
      const now = byLine.get(line);
      if (!now) return null;
      const side = (at, up) => {
        const base = now[at] == null ? chance(-115) : chance(now[at]);
        const best = [...byLine.values()]
          .filter((r) => r[at] != null && (up ? r[2] > line : r[2] < line))
          .filter((r) => chance(r[at]) <= base + DEARER)
          .sort((a, b) => (up ? b[2] - a[2] : a[2] - b[2]))[0];
        return best ? [best[2], best[at], best.ties[at]] : null;
      };
      const out = [side(3, false), side(5, true)];
      return out[0] || out[1] ? out : null;
    },
  };
}

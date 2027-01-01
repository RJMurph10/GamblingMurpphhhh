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

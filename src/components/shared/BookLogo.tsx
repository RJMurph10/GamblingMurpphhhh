/**
 * A sportsbook's logo (its site icon, public/books/<key>.png) in place of its name or short tag, with the
 * full name on hover and for screen readers. Unknown books fall back to the name as text.
 */
import { useState } from "react";
import { BOOK_DISPLAY, DARK_ICONS, bookKey, knownBooks, type Books } from "@/lib/shared/books";

export function BookLogo({
  book,
  size = 14,
  className = "",
  textFallback = true,
}: {
  book: string | null | undefined;
  /** Pixels (square). */
  size?: number;
  className?: string;
  /** Unknown book: show its name (default) or nothing (when the name is already shown beside it). */
  textFallback?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const key = bookKey(book);
  if (!book) return null;
  const name = key ? BOOK_DISPLAY[key] : book;
  if (!key || broken) return textFallback ? <span className={className}>{book}</span> : null;
  return (
    <img
      src={`/books/${key}.png`}
      alt={name}
      title={name}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setBroken(true)}
      // max-w-none: in a tight table column an image otherwise shrinks to a sliver
      className={`inline-block max-w-none shrink-0 rounded-[3px] align-[-0.15em] ${DARK_ICONS.has(key) ? "bg-white p-px" : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/** The logos of every book tied at a price, side by side. */
export function BookLogos({ books, size = 14 }: { books: Books; size?: number }) {
  const list = knownBooks(books);
  if (!list.length) return null;
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${list.length > 3 ? "flex-wrap" : "shrink-0"}`}
    >
      {list.map((b) => (
        <BookLogo key={bookKey(b)} book={b} size={size} />
      ))}
    </span>
  );
}

/** "(logos) −105": a price with every book that has it in front. */
export function BookPrice({
  book,
  children,
  size = 14,
  className = "",
}: {
  book: Books;
  children: React.ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <BookLogos books={book} size={size} />
      <span>{children}</span>
    </span>
  );
}

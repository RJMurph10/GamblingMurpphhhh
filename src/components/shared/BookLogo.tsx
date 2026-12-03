/**
 * A sportsbook's logo (its site icon, public/books/<key>.png) in place of its name or short tag, with the
 * full name on hover and for screen readers. Unknown books fall back to the name as text.
 */
import { useState } from "react";
import { BOOK_DISPLAY, DARK_ICONS, bookKey } from "@/lib/shared/books";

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
      className={`inline-block shrink-0 rounded-[3px] align-[-0.15em] ${DARK_ICONS.has(key) ? "bg-white p-px" : ""} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/** "(logo) −105": a price with its book's logo in front. */
export function BookPrice({
  book,
  children,
  size = 14,
  className = "",
}: {
  book: string | null | undefined;
  children: React.ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      {book ? <BookLogo book={book} size={size} /> : null}
      <span>{children}</span>
    </span>
  );
}

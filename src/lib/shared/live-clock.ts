/**
 * A live basketball game's clock, short enough for a phone's dashboard table: "10:32 - 3rd Quarter" → "3rd 10:32",
 * "10:32 - 1st Half" → "1H 10:32", "End of 3rd Quarter" → "End 3rd". Anything else ("Halftime") stays as it is.
 */
export function shortClock(text: string): string {
  const t = text
    .replace(/^LIVE\s*·\s*/i, "")
    .replace(/\s*\b(Quarter|Qtr)\b\.?/i, "")
    .replace(/\b([12])(?:st|nd) Half\b/i, "$1H")
    .replace(/^End of (the )?/i, "End ")
    .trim();
  const m = t.match(/^(\d{0,2}:\d{2}|\d{1,2}\.\d)\s*-\s*(.+)$/);
  return m ? `${m[2]} ${m[1]}` : t;
}

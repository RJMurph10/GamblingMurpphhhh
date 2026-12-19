import type { Team } from "@/data/shared/teams";

/**
 * The team a line's abbreviation names. Exact abbreviation first; then, since the books' and ESPN's short
 * forms differ for some schools ("AF" for Air Force's "AFA"), one that starts the other's abbreviation or
 * spells its school's initials, when only one of the two teams fits.
 */
export function spreadFavorite(code: string, away?: Team, home?: Team): Team | undefined {
  const c = code.toUpperCase();
  const teams = [away, home].filter((t): t is Team => Boolean(t));
  const exact = teams.find((t) => t.abbr.toUpperCase() === c);
  if (exact) return exact;
  const initials = (t: Team) =>
    (t.city || t.name)
      .split(/[\s.&-]+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  const loose = teams.filter((t) => {
    const a = t.abbr.toUpperCase();
    return a.startsWith(c) || c.startsWith(a) || initials(t) === c;
  });
  return loose.length === 1 ? loose[0] : undefined;
}

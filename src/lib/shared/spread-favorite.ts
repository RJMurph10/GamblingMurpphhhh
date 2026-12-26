import type { Team } from "@/data/shared/teams";

/** Letters and digits only, upper case ("TA&M" → "TAM", "Texas A&M" → "TEXASAM"). */
const bare = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Whether every letter of the code appears, in order, in the text ("TAM" in "TEXASAM"). */
function inOrder(code: string, text: string): boolean {
  let i = 0;
  for (const ch of text) if (ch === code[i]) i += 1;
  return i === code.length;
}

/**
 * The team a line's abbreviation names. The books' and ESPN's short forms differ from ours for some
 * schools ("AF" for Air Force's "AFA", "TA&M" for Texas A&M's "TAMU"), so after the exact abbreviation it
 * tries, each only when one of the two teams fits: a matching abbreviation with punctuation ignored, one
 * starting the other or spelling the school's initials, the code's letters in order in the school's name,
 * and last the first letter. The favorite is always one of the two teams, so this nearly never comes back
 * empty; when it does, the caller shows the code.
 */
export function spreadFavorite(code: string, away?: Team, home?: Team): Team | undefined {
  const c = bare(code);
  const teams = [away, home].filter((t): t is Team => Boolean(t));
  if (!c || !teams.length) return undefined;
  const only = (fits: (t: Team) => boolean) => {
    const hit = teams.filter(fits);
    return hit.length === 1 ? hit[0] : undefined;
  };
  const initials = (t: Team) =>
    (t.city || t.name)
      .split(/[\s.&()'-]+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join("")
      .toUpperCase();
  const full = (t: Team) => bare(`${t.city} ${t.name}`);
  return (
    teams.find((t) => t.abbr.toUpperCase() === code.toUpperCase()) ??
    only((t) => bare(t.abbr) === c) ??
    only((t) => {
      const a = bare(t.abbr);
      return a.startsWith(c) || c.startsWith(a) || initials(t) === c;
    }) ??
    only((t) => inOrder(c, bare(t.city || t.name))) ??
    only((t) => inOrder(c, full(t))) ??
    only((t) => bare(t.abbr)[0] === c[0] || full(t)[0] === c[0])
  );
}

/**
 * A line's favorite code and points ("TA&M -16.5" → ["TA&M", "-16.5"], "AF -3" → ["AF", "-3"]): every
 * place that reads ESPN's or the books' spread text goes through this, so a code with "&", "." or "'"
 * is read the same everywhere.
 */
export function parseSpread(
  text: string | null | undefined,
): [code: string, points: string] | null {
  const m = String(text ?? "")
    .trim()
    // Miami (Ohio) is "M-OH": a hyphen counts when a letter follows it
    .match(/^([A-Za-z][A-Za-z0-9&.']*(?:-[A-Za-z][A-Za-z0-9&.']*)*)\s*([+-]?\d+(?:\.\d+)?)/);
  return m ? [m[1], m[2]] : null;
}

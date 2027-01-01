/** The New Year's Six bowls, whose logos the owner supplied (public/logos/bowls). */

export interface Bowl {
  name: string;
  logo: string;
  /** "Quarterfinal" / "Semifinal" when the bowl was a playoff game. */
  round?: string;
}

const BOWLS: [RegExp, string, string][] = [
  [/\bcotton bowl\b/i, "Cotton Bowl", "cotton"],
  [/\bfiesta bowl\b/i, "Fiesta Bowl", "fiesta"],
  [/\borange bowl\b/i, "Orange Bowl", "orange"],
  // the Peach Bowl went by "Chick-fil-A Bowl" through the 2013 season
  [/\b(peach|chick-fil-a) bowl\b/i, "Peach Bowl", "peach"],
  [/\brose bowl\b/i, "Rose Bowl", "rose"],
  [/\bsugar bowl\b/i, "Sugar Bowl", "sugar"],
];

/** Which bowl a college football game is, from ESPN's note ("... Quarterfinal at the Vrbo Fiesta Bowl"). */
export function bowlOf(note: string | undefined): Bowl | undefined {
  const found = note ? BOWLS.find(([re]) => re.test(note)) : undefined;
  if (!found) return undefined;
  const round = /quarterfinal/i.test(note!)
    ? "Quarterfinal"
    : /semifinal/i.test(note!)
      ? "Semifinal"
      : undefined;
  return { name: found[1], logo: `/logos/bowls/${found[2]}.png`, ...(round ? { round } : {}) };
}

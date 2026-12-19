/**
 * Conference tournament games from ESPN's game note: "Phillips 66 Big 12 Tournament - Quarterfinal",
 * "SEC Tournament - Final", "Atlantic 10 Championship - Semifinal". The final is the conference
 * championship game; every other round is the tournament. Exempt events ("Baha Mar Championship") and
 * the NCAA / NIT aren't conference tournaments.
 */

/** Conference (as ConferenceMark names it) by the words ESPN's notes use, most specific first. */
const CONFERENCES: [RegExp, string][] = [
  [/America East/i, "America East"],
  [/(?<!Mid-)\bAmerican\b/i, "American"],
  [/\bACC\b|Atlantic Coast/i, "ACC"],
  [/Atlantic 10|\bA-10\b/i, "Atlantic 10"],
  [/\bASUN\b|Atlantic Sun/i, "ASUN"],
  [/Big 12/i, "Big 12"],
  [/Big Ten/i, "Big Ten"],
  [/Big East/i, "Big East"],
  [/Big Sky/i, "Big Sky"],
  [/Big South/i, "Big South"],
  [/Big West/i, "Big West"],
  [/\bCAA\b|Coastal Athletic|Colonial Athletic/i, "CAA"],
  [/\bC-?USA\b|Conference USA/i, "Conference USA"],
  [/Horizon League/i, "Horizon League"],
  [/Ivy League/i, "Ivy League"],
  [/\bMAAC\b|Metro Atlantic/i, "MAAC"],
  [/\bMAC\b|Mid-American/i, "MAC"],
  [/\bMEAC\b|Mid-Eastern/i, "MEAC"],
  [/\bMVC\b|Missouri Valley/i, "Missouri Valley"],
  [/Mountain West/i, "Mountain West"],
  [/Northeast Conference|\bNEC\b/i, "NEC"],
  [/\bOVC\b|Ohio Valley/i, "Ohio Valley"],
  [/Pac-12/i, "Pac-12"],
  [/Patriot League/i, "Patriot League"],
  [/\bSEC\b|Southeastern Conference/i, "SEC"],
  [/\bSWAC\b|Southwestern Athletic/i, "SWAC"],
  [/\bSoCon\b|Southern Conference/i, "SoCon"],
  [/Southland/i, "Southland"],
  [/Summit League/i, "Summit League"],
  [/Sun Belt/i, "Sun Belt"],
  [/\bWAC\b|Western Athletic/i, "WAC"],
  [/West Coast Conference|\bWCC\b/i, "WCC"],
];

export interface ConferenceTourney {
  /** The conference, as ConferenceMark names it ("Big 12", "SEC", "Atlantic 10"). */
  conference: string;
  /** The tournament final: the conference championship game. */
  championship: boolean;
}

export function conferenceTourney(note: string | undefined): ConferenceTourney | undefined {
  if (!note) return undefined;
  const [head, round = ""] = note.split(" - ");
  if (!/\b(Tournament|Championship|Playoffs)\b/i.test(head)) return undefined;
  if (/\bNCAA\b|\bNIT\b|\bCBI\b|\bCIT\b|Crown|WBIT/i.test(head)) return undefined;
  const conference = CONFERENCES.find(([re]) => re.test(head))?.[1];
  if (!conference) return undefined;
  return { conference, championship: /^(final|championship)$/i.test(round.trim()) };
}

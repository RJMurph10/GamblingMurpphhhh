/**
 * College basketball conferences by the number ESPN gave them in the saved past seasons (the live
 * schedule names them by letters, "pac12"), with the short names the team pages already use.
 */
const CONFERENCE: Record<string, string> = {
  "1": "America East",
  "2": "Atlantic Coast",
  "3": "Atlantic 10",
  "4": "Big East",
  "5": "Big Sky",
  "6": "Big South",
  "7": "Big Ten",
  "8": "Big 12",
  "9": "Big West",
  "10": "Coastal Athletic Association",
  "11": "Conference USA",
  "12": "Ivy League",
  "13": "Metro",
  "14": "Mid-American",
  "16": "Mid-Eastern Athletic",
  "18": "Missouri Valley",
  "19": "Northeast",
  "20": "Ohio Valley",
  "21": "Pac-12",
  "22": "Patriot League",
  "23": "Southeastern",
  "24": "SoCon",
  "25": "Southland",
  "26": "SWAC",
  "27": "Sun Belt",
  "29": "WCC",
  "30": "WAC",
  "44": "Mountain West",
  "45": "Horizon League",
  "46": "Atlantic Sun",
  "47": "Summit",
  "49": "Summit",
  "62": "American",
};

interface Side {
  team: { id: string; confId?: string };
}

/** The conference a school was in, from its games that season; "" for an independent or while loading. */
export function pastHoopsConference(games: { home: Side; away: Side }[], teamId: string): string {
  const g = games[0];
  const side = g && (g.home.team.id === teamId ? g.home : g.away);
  return CONFERENCE[side?.team.confId ?? ""] ?? "";
}

/**
 * Bowl logos the owner supplied (public/logos/bowls). A logo names its sponsor, so it only goes on the
 * seasons that sponsor had the bowl; other seasons show the game's name until their own logo is added.
 */
export interface Bowl {
  name: string;
  logo: string;
}

/** What ESPN's note says when the logo is right for that season, the bowl, and the logo's file. */
const BOWLS: [RegExp, string, string][] = [
  [/goodyear cotton bowl/i, "Cotton Bowl", "cotton"],
  [/vrbo fiesta bowl/i, "Fiesta Bowl", "fiesta"],
  [/playstation fiesta bowl/i, "Fiesta Bowl", "fiesta-playstation"],
  [/battlefrog fiesta bowl/i, "Fiesta Bowl", "fiesta-battlefrog"],
  [/vizio fiesta bowl/i, "Fiesta Bowl", "fiesta-vizio"],
  [/tostitos fiesta bowl/i, "Fiesta Bowl", "fiesta-tostitos"],
  [/capital one orange bowl/i, "Orange Bowl", "orange"],
  [/discover orange bowl/i, "Orange Bowl", "orange-discover"],
  [/chick-fil-a peach bowl/i, "Peach Bowl", "peach"],
  // no sponsor on this one, so it's right for every season
  [/rose bowl/i, "Rose Bowl", "rose"],
  [/allstate sugar bowl/i, "Sugar Bowl", "sugar"],
  [/valero alamo bowl/i, "Alamo Bowl", "alamo"],
  [/duke['’]s mayo bowl/i, "Duke's Mayo Bowl", "mayo"],
  [/taxslayer gator bowl/i, "Gator Bowl", "gator"],
  [/san diego county credit union holiday bowl/i, "Holiday Bowl", "holiday"],
  [/srs distribution las vegas bowl/i, "Las Vegas Bowl", "las-vegas"],
  [/transperfect music city bowl/i, "Music City Bowl", "music-city"],
  [/bad boy mowers pinstripe bowl/i, "Pinstripe Bowl", "pinstripe"],
  [/pop-tarts bowl/i, "Pop-Tarts Bowl", "pop-tarts"],
  [/reliaquest bowl/i, "ReliaQuest Bowl", "reliaquest"],
  [/tony the tiger sun bowl/i, "Sun Bowl", "sun"],
  [/taxact texas bowl/i, "Texas Bowl", "texas"],
];

/** The note without what follows a dash ("Goodyear Cotton Bowl Classic - CFP Semifinal"). */
const head = (note: string) => note.split(" - ")[0];

/** The bowl whose logo belongs on a college football game, from ESPN's note, or undefined. */
export function bowlOf(note: string | undefined): Bowl | undefined {
  const found = note ? BOWLS.find(([re]) => re.test(head(note))) : undefined;
  return found && { name: found[1], logo: `/logos/bowls/${found[2]}.png` };
}

/** A bowl's name as it was that season ("Belk Bowl"), for the games with no logo yet. */
export function bowlName(note: string | undefined): string | undefined {
  if (!note || !/\bbowl\b/i.test(head(note))) return undefined;
  return head(note)
    .replace(/^.*\b(?:quarterfinal|semifinal) at the /i, "")
    .replace(/\s+(?:pres\.|presented) by .*$/i, "")
    .trim();
}

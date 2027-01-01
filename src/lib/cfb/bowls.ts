/**
 * Bowl logos the owner supplied (public/logos/bowls). A logo names its sponsor, so it only goes on the
 * seasons that sponsor had the bowl; other seasons show the game's name until their own logo is added.
 */
export interface Bowl {
  name: string;
  logo: string;
  /** Words beside the logo, for the playoff games that aren't bowls: the CFP logo alone doesn't say which. */
  label?: string;
}

/**
 * What ESPN's note says when the logo is right, the bowl, the logo's file, and the seasons it's for when
 * the sponsor changed it along the way (an anniversary, a redesign). The first match wins.
 */
const BOWLS: [note: RegExp, name: string, file: string, from?: number, to?: number][] = [
  [/goodyear cotton bowl/i, "Cotton Bowl", "cotton-2026", 2026],
  [/goodyear cotton bowl/i, "Cotton Bowl", "cotton"],
  [/at&t cotton bowl/i, "Cotton Bowl", "cotton-att"],
  [/vrbo fiesta bowl/i, "Fiesta Bowl", "fiesta"],
  [/playstation fiesta bowl/i, "Fiesta Bowl", "fiesta-playstation"],
  [/battlefrog fiesta bowl/i, "Fiesta Bowl", "fiesta-battlefrog"],
  [/vizio fiesta bowl/i, "Fiesta Bowl", "fiesta-vizio"],
  [/tostitos fiesta bowl/i, "Fiesta Bowl", "fiesta-tostitos"],
  [/capital one orange bowl/i, "Orange Bowl", "orange"],
  [/discover orange bowl/i, "Orange Bowl", "orange-discover"],
  [/chick-fil-a peach bowl/i, "Peach Bowl", "peach-50", 2017, 2017],
  [/chick-fil-a peach bowl/i, "Peach Bowl", "peach"],
  [/chick-fil-a bowl/i, "Chick-fil-A Bowl", "peach-chick-fil-a"],
  // no sponsor on this one, so it's right for every season
  [/rose bowl/i, "Rose Bowl", "rose"],
  [/allstate sugar bowl/i, "Sugar Bowl", "sugar"],
  [/valero alamo bowl/i, "Alamo Bowl", "alamo"],
  [/duke['’]s mayo bowl/i, "Duke's Mayo Bowl", "mayo"],
  [/belk bowl/i, "Belk Bowl", "mayo-belk-2013", 2011, 2014],
  [/belk bowl/i, "Belk Bowl", "mayo-belk-2015", 2015, 2016],
  [/belk bowl/i, "Belk Bowl", "mayo-belk-2017"],
  [/taxslayer gator bowl/i, "Gator Bowl", "gator-2018", 2018, 2018],
  [/taxslayer gator bowl/i, "Gator Bowl", "gator"],
  [/taxslayer\.com gator bowl/i, "Gator Bowl", "gator-taxslayer-com"],
  [/taxslayer bowl/i, "TaxSlayer Bowl", "gator-taxslayer-bowl"],
  [/national university holiday bowl/i, "Holiday Bowl", "holiday-national-university"],
  [/national funding holiday bowl/i, "Holiday Bowl", "holiday-plain", 2015, 2015],
  [/national funding holiday bowl/i, "Holiday Bowl", "holiday-national-funding"],
  [/san diego county credit union holiday bowl/i, "Holiday Bowl", "holiday-40", 2017, 2017],
  [/san diego county credit union holiday bowl/i, "Holiday Bowl", "holiday-petco", 2021],
  [/san diego county credit union holiday bowl/i, "Holiday Bowl", "holiday"],
  [/directv holiday bowl/i, "Holiday Bowl", "holiday-directv"],
  [/trust & will holiday bowl/i, "Holiday Bowl", "holiday-trust-will"],
  [/the onion holiday bowl/i, "Holiday Bowl", "holiday-onion"],
  [/royal purple las vegas bowl/i, "Las Vegas Bowl", "las-vegas-royal-purple"],
  [/las vegas bowl presented by geico/i, "Las Vegas Bowl", "las-vegas-25"],
  [/^las vegas bowl$/i, "Las Vegas Bowl", "las-vegas-plain", 2017, 2017],
  // the 35th, with no sponsor
  [/^las vegas bowl$/i, "Las Vegas Bowl", "las-vegas-35", 2026, 2026],
  [/mitsubishi (motors )?las vegas bowl/i, "Las Vegas Bowl", "las-vegas-mitsubishi"],
  [/srs distribution las vegas bowl/i, "Las Vegas Bowl", "las-vegas"],
  [/franklin american.* music city bowl/i, "Music City Bowl", "music-city-franklin-20", 2017, 2017],
  [/franklin american.* music city bowl/i, "Music City Bowl", "music-city-franklin"],
  [/transperfect music city bowl/i, "Music City Bowl", "music-city"],
  [/liberty mutual music city bowl/i, "Music City Bowl", "music-city-liberty-mutual"],
  [/new era pinstripe bowl/i, "Pinstripe Bowl", "pinstripe-new-era"],
  [/bad boy mowers pinstripe bowl/i, "Pinstripe Bowl", "pinstripe"],
  [/russell athletic bowl/i, "Russell Athletic Bowl", "pop-tarts-russell"],
  [/camping world bowl/i, "Camping World Bowl", "pop-tarts-camping-world"],
  // Orlando's; the Cheez-It Bowl of 2018 and 2019 was the one in Phoenix
  [/cheez-it bowl/i, "Cheez-It Bowl", "pop-tarts-cheez-it", 2020],
  [/pop-tarts bowl/i, "Pop-Tarts Bowl", "pop-tarts"],
  [/outback bowl/i, "Outback Bowl", "reliaquest-outback-30", 2015, 2015],
  [/outback bowl/i, "Outback Bowl", "reliaquest-outback-35", 2020, 2020],
  [/outback bowl/i, "Outback Bowl", "reliaquest-outback"],
  [/reliaquest bowl/i, "ReliaQuest Bowl", "reliaquest"],
  [/hyundai sun bowl/i, "Sun Bowl", "sun-hyundai"],
  [/tony the tiger sun bowl/i, "Sun Bowl", "sun"],
  [/^texas bowl$/i, "Texas Bowl", "texas-plain", 2013, 2013],
  [/advocare.* texas bowl/i, "Texas Bowl", "texas-advocare"],
  [/academy.* texas bowl/i, "Texas Bowl", "texas-academy"],
  [/taxact texas bowl/i, "Texas Bowl", "texas"],
  [/^capital one bowl/i, "Capital One Bowl", "citrus-capital-one"],
  [/buffalo wild wings citrus bowl/i, "Citrus Bowl", "citrus-buffalo-wild-wings"],
  [/citrus bowl.*overton/i, "Citrus Bowl", "citrus-overtons"],
  [/vrbo citrus bowl/i, "Citrus Bowl", "citrus-vrbo-2018", 2018, 2018],
  [/vrbo citrus bowl/i, "Citrus Bowl", "citrus-vrbo"],
  [/cheez-it citrus bowl/i, "Citrus Bowl", "citrus-cheez-it"],
  [/ethos citrus bowl/i, "Citrus Bowl", "citrus-ethos"],
  [/popeyes bahamas bowl/i, "Bahamas Bowl", "bahamas-popeyes"],
  [/^bahamas bowl$/i, "Bahamas Bowl", "bahamas-2017", 2017, 2017],
  [/makers wanted bahamas bowl/i, "Bahamas Bowl", "bahamas-makers-wanted"],
  [/^bahamas bowl$/i, "Bahamas Bowl", "bahamas-2021", 2020, 2021],
  [/hometown lenders bahamas bowl/i, "Bahamas Bowl", "bahamas-hometown"],
  [/^bahamas bowl presented by atlantis/i, "Bahamas Bowl", "bahamas-2024"],
  // Phoenix's bowl
  [/^buffalo wild wings bowl/i, "Buffalo Wild Wings Bowl", "phoenix-buffalo-wild-wings"],
  [/ticketcity cactus bowl/i, "Cactus Bowl", "phoenix-ticketcity"],
  [/motel 6 cactus bowl/i, "Cactus Bowl", "phoenix-motel-6"],
  [/^cactus bowl$/i, "Cactus Bowl", "phoenix-cactus", 2017, 2017],
  // the name came back in 2026, with no sponsor
  [/^cactus bowl$/i, "Cactus Bowl", "phoenix-cactus-2026", 2026, 2026],
  [/^cheez-it bowl/i, "Cheez-It Bowl", "phoenix-cheez-it", 2018, 2019],
  [/guaranteed rate bowl/i, "Guaranteed Rate Bowl", "phoenix-guaranteed-rate"],
  [/^rate bowl/i, "Rate Bowl", "phoenix-rate"],
  [/little caesars (pizza )?bowl/i, "Little Caesars Pizza Bowl", "detroit-little-caesars"],
  [/quick lane bowl/i, "Quick Lane Bowl", "detroit-quick-lane-2014", 2014, 2019],
  [/quick lane bowl/i, "Quick Lane Bowl", "detroit-quick-lane"],
  [/gameabove sports bowl/i, "GameAbove Sports Bowl", "detroit-gameabove"],
  // the note's okina is an apostrophe some years, a letter in others
  [/sheraton hawai.?i bowl/i, "Hawai'i Bowl", "hawaii-sheraton-2013", 2012, 2013],
  [/sheraton hawai.?i bowl/i, "Hawai'i Bowl", "hawaii-sheraton", 2025],
  [/^hawai.?i bowl$/i, "Hawai'i Bowl", "hawaii-plain", 2014, 2017],
  [/^hawai.?i bowl$/i, "Hawai'i Bowl", "hawaii-2024", 2024, 2024],
  [/sofi hawai.?i bowl/i, "Hawai'i Bowl", "hawaii-sofi-2018", 2018, 2018],
  [/sofi hawai.?i bowl/i, "Hawai'i Bowl", "hawaii-sofi-2019"],
  [/easypost hawai.?i bowl/i, "Hawai'i Bowl", "hawaii-easypost", 2022],
  [/^military bowl/i, "Military Bowl", "military-2013", 2010, 2013],
  [/^military bowl.*northrop/i, "Military Bowl", "military-10th", 2017, 2017],
  [/^military bowl.*northrop/i, "Military Bowl", "military-northrop-grumman"],
  [/^military bowl.*peraton/i, "Military Bowl", "military-peraton"],
  [/^military bowl.*go ?bowling/i, "Military Bowl", "military-go-bowling"],
  [/go bowling military bowl/i, "Military Bowl", "military-go-bowling"],
  [/freedom mortgage military bowl/i, "Military Bowl", "military-freedom-mortgage"],
  [/r\+l carriers new orleans bowl/i, "New Orleans Bowl", "new-orleans-rl-carriers"],
  [/awm new orleans bowl/i, "New Orleans Bowl", "new-orleans-awm"],
  // no sponsor that year
  [/^new orleans bowl$/i, "New Orleans Bowl", "new-orleans-2025", 2025, 2025],
  [/kinder['’]s texas bowl/i, "Texas Bowl", "texas-kinders"],
  [/^advocare v100 bowl/i, "AdvoCare V100 Bowl", "independence-advocare"],
  [/duck commander independence bowl/i, "Independence Bowl", "independence-duck-commander"],
  [/camping world independence bowl/i, "Independence Bowl", "independence-camping-world"],
  [/walk-on['’]s independence bowl/i, "Independence Bowl", "independence-walk-ons"],
  [/radiance technologies independence bowl/i, "Independence Bowl", "independence-radiance"],
  [/bell helicopter armed forces bowl/i, "Armed Forces Bowl", "armed-forces-bell-2013", 2013, 2013],
  // the 15th and the 20th have their numerals on them
  [/lockheed martin armed forces bowl/i, "Armed Forces Bowl", "armed-forces-2017", 2017, 2017],
  [/lockheed martin armed forces bowl/i, "Armed Forces Bowl", "armed-forces-2022", 2022, 2022],
  [/lockheed martin armed forces bowl/i, "Armed Forces Bowl", "armed-forces"],
  [/famous idaho potato bowl/i, "Famous Idaho Potato Bowl", "potato-20", 2016, 2016],
  [/famous idaho potato bowl/i, "Famous Idaho Potato Bowl", "potato"],
  [/autozone liberty bowl/i, "Liberty Bowl", "liberty"],
];

/** The playoff games with no bowl: the CFP logo, and what to say beside it. */
const PLAYOFF: [note: RegExp, label: string][] = [
  [/^(cfp|college football playoff) first round/i, "Playoffs · First Round"],
  [/^(cfp|college football playoff) national championship/i, "National Championship"],
];

/** The note without what follows a dash ("Goodyear Cotton Bowl Classic - CFP Semifinal"). */
const head = (note: string) => note.split(" - ")[0];

/** The season of a bowl played on this day: January's belong to the fall before. */
function seasonOf(kickoff: string | undefined): number | undefined {
  const day = kickoff ? new Date(kickoff) : undefined;
  if (!day || Number.isNaN(day.getTime())) return undefined;
  return day.getUTCMonth() < 6 ? day.getUTCFullYear() - 1 : day.getUTCFullYear();
}

/** The bowl whose logo belongs on a college football game, from ESPN's note and the kickoff, or undefined. */
export function bowlOf(note: string | undefined, kickoff?: string): Bowl | undefined {
  if (!note) return undefined;
  const playoff = PLAYOFF.find(([re]) => re.test(note));
  if (playoff)
    return {
      name: "College Football Playoff",
      logo: "/logos/bowls/playoff.png",
      label: playoff[1],
    };
  const season = seasonOf(kickoff);
  const found = BOWLS.find(
    ([re, , , from, to]) =>
      re.test(head(note)) &&
      (from === undefined ||
        (season !== undefined && season >= from && season <= (to ?? Infinity))),
  );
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

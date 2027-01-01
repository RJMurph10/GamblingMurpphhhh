import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bowlName, bowlOf } from "@/lib/cfb/bowls";

describe("bowl logos", () => {
  it.each([
    [
      "College Football Playoff Quarterfinal at the Rose Bowl Game Pres. by Prudential",
      "Rose Bowl",
    ],
    ["ROSE BOWL GAME PRESENTED BY VIZIO", "Rose Bowl"],
    ["CFP Semifinal at the Chick-fil-A Peach Bowl", "Peach Bowl"],
    ["Goodyear Cotton Bowl Classic - CFP Semifinal", "Cotton Bowl"],
    ["CFP Semifinal at the Vrbo Fiesta Bowl", "Fiesta Bowl"],
    ["Capital One Orange Bowl", "Orange Bowl"],
    ["DISCOVER ORANGE BOWL", "Orange Bowl"],
    ["ALLSTATE SUGAR BOWL", "Sugar Bowl"],
    ["VALERO ALAMO BOWL", "Alamo Bowl"],
    ["Duke's Mayo Bowl", "Duke's Mayo Bowl"],
    ["TAXSLAYER GATOR BOWL", "Gator Bowl"],
    ["SAN DIEGO COUNTY CREDIT UNION HOLIDAY BOWL", "Holiday Bowl"],
    ["SRS Distribution Las Vegas Bowl", "Las Vegas Bowl"],
    ["TransPerfect Music City Bowl", "Music City Bowl"],
    ["Bad Boy Mowers Pinstripe Bowl", "Pinstripe Bowl"],
    ["Pop-Tarts Bowl", "Pop-Tarts Bowl"],
    ["ReliaQuest Bowl", "ReliaQuest Bowl"],
    ["TONY THE TIGER SUN BOWL", "Sun Bowl"],
    ["TaxAct Texas Bowl", "Texas Bowl"],
  ])("%s", (note, name) => {
    const bowl = bowlOf(note);
    expect(bowl?.name).toBe(name);
    expect(existsSync(`public${bowl?.logo}`)).toBe(true);
  });

  it("uses each sponsor's own logo, and the version from that season", () => {
    const file = (note: string, kickoff?: string) =>
      bowlOf(note, kickoff)?.logo.replace(/^.*\/|\.png$/g, "");
    expect(file("TOSTITOS FIESTA BOWL", "2014-01-02T01:30Z")).toBe("fiesta-tostitos");
    expect(file("PlayStation Fiesta Bowl - CFP Semifinal")).toBe("fiesta-playstation");
    expect(file("CFP Semifinal at the Vrbo Fiesta Bowl")).toBe("fiesta");
    // redrawn for the 2026 season; a January game belongs to the fall before
    const cotton = "College Football Playoff Quarterfinal at the Goodyear Cotton Bowl Classic";
    expect(file(cotton, "2027-01-01T17:00Z")).toBe("cotton-2026");
    expect(file(cotton, "2026-01-01T00:30Z")).toBe("cotton");
    expect(file("BELK BOWL", "2014-12-30T23:30Z")).toBe("mayo-belk-2013");
    expect(file("BELK BOWL", "2016-12-29T22:30Z")).toBe("mayo-belk-2015");
    expect(file("BELK BOWL", "2019-12-31T17:00Z")).toBe("mayo-belk-2017");
    expect(file("OUTBACK BOWL", "2021-01-02T17:30Z")).toBe("reliaquest-outback-35");
    // the Cheez-It Bowl was in Phoenix before it was in Orlando
    expect(file("CHEEZ-IT BOWL", "2018-12-27T02:00Z")).toBe("phoenix-cheez-it");
    expect(file("CHEEZ-IT BOWL", "2020-12-29T22:30Z")).toBe("pop-tarts-cheez-it");
    // January games belong to the fall before
    expect(file("Cheez-It Citrus Bowl", "2023-01-02T18:00Z")).toBe("citrus-cheez-it");
    expect(file("VRBO CITRUS BOWL", "2019-01-01T18:00Z")).toBe("citrus-vrbo-2018");
    expect(file("VRBO CITRUS BOWL", "2020-01-01T18:00Z")).toBe("citrus-vrbo");
    expect(file("CITRUS BOWL PRESENTED BY OVERTON'S", "2018-01-01T18:00Z")).toBe("citrus-overtons");
    expect(file("MILITARY BOWL - PRES. BY NORTHROP GRUMMAN", "2013-12-27T19:30Z")).toBe(
      "military-2013",
    );
    expect(file("EasyPost Hawaiʻi Bowl", "2023-12-24T03:30Z")).toBe("hawaii-easypost");
    expect(file("SHERATON HAWAI'I BOWL", "2013-12-25T01:00Z")).toBe("hawaii-sheraton-2013");
    expect(file("Sheraton Hawaiʻi Bowl", "2025-12-25T01:00Z")).toBe("hawaii-sheraton");
    expect(file("CACTUS BOWL", "2017-12-27T02:00Z")).toBe("phoenix-cactus");
    expect(file("Cactus Bowl", "2026-12-26T21:30Z")).toBe("phoenix-cactus-2026");
    expect(file("Guaranteed Rate Bowl", "2023-12-27T02:00Z")).toBe("phoenix-guaranteed-rate");
    expect(file("Rate Bowl", "2024-12-26T22:30Z")).toBe("phoenix-rate");
    expect(file("LITTLE CAESARS BOWL", "2013-12-26T23:00Z")).toBe("detroit-little-caesars");
    expect(file("GameAbove Sports Bowl", "2025-12-26T18:00Z")).toBe("detroit-gameabove");
    expect(file("AWM New Orleans Bowl", "2026-12-19T17:00Z")).toBe("new-orleans-awm");
    expect(file("Ethos Citrus Bowl", "2027-01-01T18:00Z")).toBe("citrus-ethos");
    expect(file("Military Bowl Presented by Peraton", "2022-12-28T19:00Z")).toBe(
      "military-peraton",
    );
    for (const note of ["Military Bowl Presented by GoBowling.com", "Go Bowling Military Bowl"])
      expect(file(note, "2023-12-27T19:00Z")).toBe("military-go-bowling");
    expect(file("Freedom Mortgage Military Bowl", "2026-12-28T19:00Z")).toBe(
      "military-freedom-mortgage",
    );
    expect(file("New Orleans Bowl", "2025-12-23T22:30Z")).toBe("new-orleans-2025");
    expect(file("Hawaiʻi Bowl", "2024-12-25T01:00Z")).toBe("hawaii-2024");
    expect(file("HAWAI'I BOWL", "2016-12-25T01:00Z")).toBe("hawaii-plain");
    expect(file("Bahamas Bowl Presented by Atlantis Resorts", "2025-01-04T16:00Z")).toBe(
      "bahamas-2024",
    );
    expect(file("AdvoCare V100 BOWL", "2013-12-31T17:30Z")).toBe("independence-advocare");
    expect(file("ADVOCARE V100 TEXAS BOWL", "2015-12-30T02:00Z")).toBe("texas-advocare");
    expect(file("CAMPING WORLD INDEPENDENCE BOWL", "2015-12-26T22:45Z")).toBe(
      "independence-camping-world",
    );
    const forces = "LOCKHEED MARTIN ARMED FORCES BOWL";
    expect(file(forces, "2017-12-23T20:30Z")).toBe("armed-forces-2017");
    expect(file(forces, "2022-12-23T00:30Z")).toBe("armed-forces-2022");
    expect(file(forces, "2024-01-01T18:00Z")).toBe("armed-forces");
    expect(file("FAMOUS IDAHO POTATO BOWL", "2016-12-23T00:00Z")).toBe("potato-20");
    expect(file("Famous Idaho Potato Bowl", "2026-12-22T19:00Z")).toBe("potato");
    expect(file("DirecTV Holiday Bowl", "2024-12-28T01:00Z")).toBe("holiday-directv");
    expect(file("Trust & Will Holiday Bowl", "2026-01-03T01:00Z")).toBe("holiday-trust-will");
    expect(file("The Onion Holiday Bowl", "2026-12-28T22:00Z")).toBe("holiday-onion");
    expect(file("Liberty Mutual Music City Bowl", "2025-12-30T22:30Z")).toBe(
      "music-city-liberty-mutual",
    );
    expect(file("Kinder's Texas Bowl", "2027-01-01T00:30Z")).toBe("texas-kinders");
    expect(file("LAS VEGAS BOWL", "2017-12-16T20:30Z")).toBe("las-vegas-plain");
    expect(file("Las Vegas Bowl", "2026-12-31T20:45Z")).toBe("las-vegas-35");
    expect(file("Las Vegas Bowl", "2027-12-31T20:45Z")).toBeUndefined();
  });

  it("puts words beside the CFP logo on the playoff games that aren't bowls", () => {
    for (const [note, label] of [
      ["College Football Playoff First Round Presented by Allstate", "Playoffs · First Round"],
      ["College Football Playoff First Round Game", "Playoffs · First Round"],
      ["CFP NATIONAL CHAMPIONSHIP GAME PRES. BY AT&T", "National Championship"],
      ["College Football Playoff National Championship", "National Championship"],
    ]) {
      const bowl = bowlOf(note);
      expect(bowl).toMatchObject({ logo: "/logos/bowls/playoff.png", label });
      expect(existsSync(`public${bowl?.logo}`)).toBe(true);
    }
    // the quarterfinals and semifinals show the bowl alone
    expect(bowlOf("College Football Playoff Quarterfinal at the Allstate Sugar Bowl")).toEqual({
      name: "Sugar Bowl",
      logo: "/logos/bowls/sugar.png",
    });
  });

  it("has a file for every logo it names", () => {
    const named = [
      ...readFileSync("src/lib/cfb/bowls.ts", "utf8").matchAll(
        /^ {2}\[\/.*\/i, "[^"]+", "([\w-]+)"/gm,
      ),
    ].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(45);
    for (const f of named) expect(existsSync(`public/logos/bowls/${f}.png`)).toBe(true);
  });

  it("keeps a sponsor's logo off the seasons it didn't have the bowl", () => {
    for (const note of [
      "Mercari Texas Bowl",
      "Liberty Mutual Music City Kickoff",
      "Old El Paso Sun Bowl",
      "New Orleans Bowl",
      "TAXACT CAMELLIA BOWL",
      "TransPerfect San Juan Bowl",
      "San Diego County Credit Union Poinsettia Bowl",
    ]) {
      expect(bowlOf(note, "2026-12-31T19:00Z")).toBeUndefined();
      if (/bowl/i.test(note)) expect(bowlName(note)).toBe(note);
    }
  });

  it("names a bowl as it was that season", () => {
    expect(bowlName("LAS VEGAS BOWL PRESENTED BY GEICO")).toBe("LAS VEGAS BOWL");
    expect(bowlName("PlayStation Fiesta Bowl - CFP Semifinal")).toBe("PlayStation Fiesta Bowl");
  });

  it("leaves other games alone", () => {
    for (const note of [
      undefined,
      "Chick-fil-A Kickoff Game",
      "FCS Championship - First Round",
      "FCS Championship",
    ])
      expect([bowlOf(note), bowlName(note)]).toEqual([undefined, undefined]);
  });
});

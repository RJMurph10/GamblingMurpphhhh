import { existsSync } from "node:fs";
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

  it("has every Fiesta Bowl sponsor's own logo since 2013", () => {
    const file = (note: string) => bowlOf(note)?.logo.match(/fiesta[\w-]*/)?.[0];
    expect(file("TOSTITOS FIESTA BOWL")).toBe("fiesta-tostitos");
    expect(file("Vizio Fiesta Bowl")).toBe("fiesta-vizio");
    expect(file("BattleFrog Fiesta Bowl")).toBe("fiesta-battlefrog");
    expect(file("PlayStation Fiesta Bowl - CFP Semifinal")).toBe("fiesta-playstation");
    expect(file("CFP Semifinal at the Vrbo Fiesta Bowl")).toBe("fiesta");
    for (const s of ["tostitos", "vizio", "battlefrog", "playstation"])
      expect(existsSync(`public/logos/bowls/fiesta-${s}.png`)).toBe(true);
  });

  it("keeps a sponsor's logo off the seasons it didn't have the bowl", () => {
    for (const note of [
      "AT&T COTTON BOWL",
      "Chick-fil-A BOWL",
      "Kinder's Texas Bowl",
      "TAXACT CAMELLIA BOWL",
      "TransPerfect San Juan Bowl",
      "San Diego County Credit Union Poinsettia Bowl",
      "Las Vegas Bowl",
      "TAXSLAYER BOWL",
      "TAXSLAYER.com GATOR BOWL",
    ]) {
      expect(bowlOf(note)).toBeUndefined();
      expect(bowlName(note)).toBe(note);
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
      "College Football Playoff National Championship Presented by AT&T",
      "College Football Playoff First Round Presented by Allstate",
    ])
      expect([bowlOf(note), bowlName(note)]).toEqual([undefined, undefined]);
  });
});

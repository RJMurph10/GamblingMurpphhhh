import { describe, expect, it } from "vitest";
import { pastCfbConference } from "@/data/cfb/past-seasons";
import { conferenceLogoId } from "@/components/shared/ConferenceMark";
import { pastHoopsConference } from "@/lib/shared/past-hoops-conference";

const football = (season: number, id: string) => pastCfbConference(season, `cfb-${id}`)?.name;

describe("conferences in past seasons", () => {
  it("shows the one a football school was in then", () => {
    expect([football(2023, "2483"), football(2024, "2483")]).toEqual(["Pac-12", undefined]); // Oregon
    expect([football(2023, "201"), football(2024, "201")]).toEqual(["Big 12", undefined]); // Oklahoma
    expect([football(2022, "2116"), football(2023, "2116")]).toEqual(["American", undefined]); // UCF
    expect([football(2013, "120"), football(2014, "120")]).toEqual(["ACC", undefined]); // Maryland
    expect([football(2020, "87"), football(2021, "87")]).toEqual(["ACC", undefined]); // Notre Dame
    expect(football(2022, "252")).toBe(""); // BYU, independent
    expect(football(2020, "333")).toBeUndefined(); // Alabama never moved
  });

  it("has a logo for each FBS conference it names", () => {
    for (const name of ["ACC", "Big 12", "Pac-12", "American", "Conference USA", "Mountain West"])
      expect(conferenceLogoId(name)).toBeDefined();
  });

  it("reads a basketball school's from that season's games", () => {
    const game = (home: string, hc: string, away: string, ac: string) => ({
      home: { team: { id: home, confId: hc } },
      away: { team: { id: away, confId: ac } },
    });
    expect(pastHoopsConference([game("2483", "21", "9", "8")], "2483")).toBe("Pac-12");
    expect(pastHoopsConference([game("9", "8", "2483", "21")], "2483")).toBe("Pac-12");
    expect(pastHoopsConference([], "2483")).toBe("");
  });
});

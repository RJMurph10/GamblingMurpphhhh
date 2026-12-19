import { describe, expect, it } from "vitest";
import { conferenceTourney } from "@/lib/shared/conference-tourney";

describe("conference tournament games", () => {
  it("reads the conference and the round from ESPN's note", () => {
    expect(conferenceTourney("Phillips 66 Big 12 Tournament - Quarterfinal")).toEqual({
      conference: "Big 12",
      championship: false,
    });
    expect(conferenceTourney("SEC Tournament - Final")).toEqual({
      conference: "SEC",
      championship: true,
    });
    expect(conferenceTourney("T. Rowe Price ACC Tournament - Semifinal")?.conference).toBe("ACC");
    expect(conferenceTourney("Atlantic 10 Championship - Final")).toEqual({
      conference: "Atlantic 10",
      championship: true,
    });
    expect(conferenceTourney("America East Playoffs - Final")?.conference).toBe("America East");
    expect(conferenceTourney("American Conference Championship - 2nd Round")?.conference).toBe(
      "American",
    );
    expect(conferenceTourney("MAC Championship - Final")?.conference).toBe("MAC");
    expect(conferenceTourney("Barbasol Horizon League Championship - Play-In")?.conference).toBe(
      "Horizon League",
    );
  });
  it("leaves out exempt events and the NCAA tournament", () => {
    expect(conferenceTourney("Baha Mar Championship - Championship")).toBeUndefined();
    expect(
      conferenceTourney("NCAA Men's Basketball Championship - East Region - 1st Round"),
    ).toBeUndefined();
    expect(conferenceTourney("ACC/SEC Men's Challenge")).toBeUndefined();
    expect(conferenceTourney("Big 5 Classic - Championship")).toBeUndefined();
    expect(conferenceTourney(undefined)).toBeUndefined();
  });
});

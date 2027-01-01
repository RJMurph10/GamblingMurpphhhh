import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bowlOf } from "@/lib/cfb/bowls";

describe("bowl logos", () => {
  it.each([
    [
      "College Football Playoff Quarterfinal at the Rose Bowl Game Pres. by Prudential",
      "Rose Bowl",
    ],
    ["CFP Semifinal at the Chick-fil-A Peach Bowl", "Peach Bowl"],
    ["Chick-fil-A BOWL", "Peach Bowl"],
    ["Goodyear Cotton Bowl Classic - CFP Semifinal", "Cotton Bowl"],
    ["ALLSTATE SUGAR BOWL", "Sugar Bowl"],
    ["BattleFrog Fiesta Bowl", "Fiesta Bowl"],
    ["DISCOVER ORANGE BOWL", "Orange Bowl"],
  ])("%s", (note, name) => {
    const bowl = bowlOf(note);
    expect(bowl?.name).toBe(name);
    expect(existsSync(`public${bowl?.logo}`)).toBe(true);
  });
  it("leaves other games alone", () => {
    for (const note of [
      undefined,
      "Chick-fil-A Kickoff Game",
      "Cheez-It Citrus Bowl",
      "College Football Playoff National Championship Presented by AT&T",
      "College Football Playoff First Round Presented by Allstate",
    ])
      expect(bowlOf(note)).toBeUndefined();
  });
});

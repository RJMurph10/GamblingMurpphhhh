import { describe, expect, it } from "vitest";
import { collegeSchool } from "@/data/shared/teams";

describe("college school names", () => {
  it("shows the school, never the mascot", () => {
    expect(collegeSchool({ city: "Iowa", name: "Hawkeyes" })).toBe("Iowa");
    expect(collegeSchool({ city: "Tennessee", name: "Volunteers" })).toBe("Tennessee");
    expect(collegeSchool({ city: "Iowa State Cyclones", name: "Cyclones" })).toBe("Iowa State");
    expect(collegeSchool({ city: "", name: "Notre Dame" })).toBe("Notre Dame");
  });
});

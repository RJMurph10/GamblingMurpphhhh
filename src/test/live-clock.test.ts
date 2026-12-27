import { describe, expect, it } from "vitest";
import { shortClock } from "@/lib/shared/live-clock";

describe("the live clock on the basketball dashboards", () => {
  it("puts the period first and shortens it", () => {
    expect(shortClock("10:32 - 3rd Quarter")).toBe("3rd 10:32");
    expect(shortClock("7:05 - 1st Half")).toBe("1H 7:05");
    expect(shortClock("44.1 - 4th Quarter")).toBe("4th 44.1");
    expect(shortClock("2:10 - OT")).toBe("OT 2:10");
  });
  it("leaves breaks readable", () => {
    expect(shortClock("Halftime")).toBe("Halftime");
    expect(shortClock("End of 3rd Quarter")).toBe("End 3rd");
    expect(shortClock("End of 1st")).toBe("End 1st");
    expect(shortClock("LIVE · Q3 10:32")).toBe("Q3 10:32");
  });
});

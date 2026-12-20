import { describe, expect, it } from "vitest";
import { pllWeatherLine } from "@/lib/pll/weather";

describe("PLL weather line", () => {
  it("reads a saved row", () => {
    expect(pllWeatherLine([84, 0, 9, 17, 0])).toBe("84° · Clear · wind 9 mph, gusts 17");
    expect(pllWeatherLine([71, 0.05, 6, 6, 61])).toBe("71° · Rain · wind 6 mph · 0.05 in");
    expect(pllWeatherLine([null, null, null, null, null, 1])).toBe("Indoors");
    expect(pllWeatherLine(undefined)).toBeUndefined();
  });
});

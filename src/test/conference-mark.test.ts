import { describe, expect, it } from "vitest";
import { conferenceLogoId, isIndependent } from "@/components/shared/ConferenceMark";

describe("conference marks", () => {
  it("finds the Mountain West by ESPN's short forms", () => {
    expect(conferenceLogoId("MW")).toBe("17");
    expect(conferenceLogoId("MWC")).toBe("17");
    expect(conferenceLogoId("Mountain West")).toBe("17");
    expect(conferenceLogoId("MAC")).toBe("15");
  });
  it("treats independents as no conference", () => {
    for (const c of ["IND", "FBS Independents", "DI Independent", "Independent", ""])
      expect(isIndependent(c)).toBe(true);
    expect(isIndependent("Big Ten")).toBe(false);
  });
});

describe("lacrosse and basketball conferences", () => {
  it("finds FCS football ids and our own copies, and keeps America East apart from the American", () => {
    expect(conferenceLogoId("Ivy League")).toBe("ivy");
    expect(conferenceLogoId("Patriot")).toBe("patriot");
    expect(conferenceLogoId("CAA")).toBe("48");
    expect(conferenceLogoId("NEC")).toBe("25");
    expect(conferenceLogoId("America East")).toBe("america-east");
    expect(conferenceLogoId("American")).toBe("151");
    expect(conferenceLogoId("ASUN")).toBe("asun");
    expect(conferenceLogoId("Big East")).toBe("big-east");
  });
});

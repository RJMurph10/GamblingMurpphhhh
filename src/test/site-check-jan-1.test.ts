import { describe, expect, it } from "vitest";
import { parseConferences } from "@/lib/cfb/cfb";
import { modelBoxes, type LinePick } from "@/lib/shared/model-tabs";
import { timeTbd } from "@/data/shared/games";

const entry = (id: string) => ({ team: { id, location: `School ${id}`, abbreviation: id } });

describe("site check, January 1, 2027", () => {
  it("finds a conference's teams inside its divisions (the Sun Belt)", () => {
    const list = parseConferences({
      children: [
        { id: "8", name: "SEC", standings: { entries: [entry("61")] } },
        {
          id: "37",
          name: "Sun Belt",
          children: [
            { standings: { entries: [entry("256")] } },
            { standings: { entries: [entry("309")] } },
          ],
        },
      ],
    });
    expect(list.map((c) => c.teams.map((t) => t.id))).toEqual([["61"], ["256", "309"]]);
    expect(list[1].teams[0].conferenceId).toBe("37");
  });

  it("doesn't call it a loss when no line has moved", () => {
    const p = { market: "total", stars: 1, result: "win", units: 0.9, clv: 0 } as LinePick;
    const box = modelBoxes([p]).find((b) => /moved our way/i.test(b.label))!;
    expect(box).toMatchObject({ value: "—", tone: "mute" });
  });

  it("knows a game whose kickoff isn't set", () => {
    expect(timeTbd({ status: "scheduled", clock: "1/10 - TBD" })).toBe(true);
    expect(timeTbd({ status: "scheduled", clock: "Sun, January 3rd at 1:00 PM EST" })).toBe(false);
  });
});

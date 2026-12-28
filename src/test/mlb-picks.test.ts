import { describe, expect, it } from "vitest";
import { savedFrom } from "../../scripts/picks/mlb-picks";
// @ts-expect-error plain JS module shared with the nightly jobs
import { grade } from "../../scripts/picks/grade-picks.mjs";
import type { MlbTotalStar } from "@/lib/mlb/mlb-model";

const team = (abbr: string) => ({
  id: abbr,
  abbr,
  name: abbr,
  nickname: abbr,
  color: "",
  logo: "",
});
const star = {
  game: {
    id: "401800",
    date: "2027-04-10T23:05:00Z",
    status: "scheduled",
    away: { team: team("NYY"), score: null },
    home: { team: team("CHC"), score: null },
  },
  open: 8.5,
  now: 8,
  model: 7.31,
  pUnder: 0.612,
  why: ["44°F", "wind 14 mph in"],
} as unknown as MlbTotalStar;

describe("MLB ★ unders logged at the opener", () => {
  it("saves the opening total, model runs, edge over 50% and the weather reasons", () => {
    const p = savedFrom(star, "2027-04-09T22:00:00Z");
    expect(p).toMatchObject({
      id: "401800-total",
      game: "NYY @ CHC",
      pick: "Under 8",
      line: 8,
      open: 8.5,
      latest: 8,
      edge: 0.112,
      note: "44°F · wind 14 mph in",
      best: false,
      tag: "under",
    });
  });

  it("grades at the logged total, with the close as closing-line value", () => {
    const p = { ...savedFrom(star, "x"), close: 7.5 };
    expect(grade(p, [3, 4])).toEqual({ result: "win", clv: 0.5 });
    expect(grade(p, [6, 4])).toEqual({ result: "loss", clv: 0.5 });
  });
});

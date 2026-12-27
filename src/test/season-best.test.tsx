import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BestBetsCard, BestBetsNote } from "@/components/shared/BestBetsCard";
import { MatchupText, PickText } from "@/components/shared/TeamText";
import { mergePropPicks, type PropPick } from "@/lib/shared/prop-picks";
import { addPropPoints, seasonBest } from "@/lib/shared/season-best";
import { splitMatchup, splitPick } from "@/lib/shared/team-logos";

const pick = (o: Partial<PropPick>) =>
  ({
    key: "k",
    when: "2026-12-06T18:00Z",
    game: "JAX @ CHI",
    player: "Jakobi Meyers",
    team: "JAX",
    market: "Rec yds",
    side: "under",
    line: 55.5,
    price: -110,
    stars: 2,
    result: "loss",
    units: -1,
    ...o,
  }) as PropPick;
const lines = { wins: 41, losses: 35, pushes: 0, units: 2.27 };

describe("two rules on the same prop", () => {
  const rain = pick({ note: "rain 3.8 mm", rule: "nfl-weather-wr" });
  const out = pick({ note: "Parker Washington out", rule: "nfl-next-man", stars: 0, price: -112 });
  it("show as one bet with both reasons", () => {
    const [one, ...rest] = mergePropPicks([out, rain]);
    expect(rest).toEqual([]);
    expect(one).toMatchObject({ stars: 2, note: "rain 3.8 mm · Parker Washington out" });
  });
  it("count once in the season record", () => {
    expect(seasonBest(lines, [rain, { ...rain, rule: "x" }, out]).props).toMatchObject({
      w: 0,
      l: 1,
    });
  });
});

describe("a season's ★ best bets", () => {
  const win = (d: string, o: Partial<PropPick> = {}) =>
    pick({ when: `${d}T18:00Z`, player: d, result: "win", units: 1, ...o });
  const props = [
    win("2026-10-01", { backtest: true }),
    win("2026-12-20"),
    win("2026-12-21", { stars: 0 }),
    win("2026-12-22", { result: null }),
  ];
  it("adds graded ★ props, filled-in ones included, and leaves tracked ones out", () => {
    const b = seasonBest(lines, props, { lines, at: new Date("2026-12-15T00:00Z") });
    expect(b.all).toMatchObject({ w: 43, l: 35 });
    expect(b.all.u).toBeCloseTo(4.27);
    expect(b.filled).toMatchObject({ w: 1, l: 0 });
    expect(b.weekAgo).toMatchObject({ w: 42 });
    render(
      <>
        <BestBetsCard best={b} every={6.59} />
        <BestBetsNote best={b} />
      </>,
    );
    expect(screen.getByText("+4.27u")).toBeTruthy();
    expect(screen.getByText(/43-35 · ROI \+5\.5% · every game \+6\.59u/)).toBeTruthy();
    expect(screen.getByText(/1 of the props filled in .*backtest/)).toBeTruthy();
  });
  it("draws the props on the day they finished", () => {
    const at = (d: string) => Date.parse(`${d}T23:00Z`);
    const pts = addPropPoints(
      [
        [at("2026-10-05"), 5],
        [at("2026-12-26"), 2],
      ],
      props,
    );
    expect(pts.map((p) => p[1])).toEqual([1, 6, 7, 4]);
  });
});

describe("teams as logos", () => {
  it("finds the team in a pick, and none in a total", () => {
    expect(splitPick("LAC +7.5")).toEqual(["LAC", "+7.5"]);
    expect(splitPick("TA&M -3")).toEqual(["TA&M", "-3"]);
    expect(splitPick("Over 41.5")).toBeNull();
    expect(splitMatchup("KC @ LAC")).toEqual(["KC", "@", "LAC"]);
  });
  it("draws them, with the abbreviation only as the picture's name", () => {
    const { container } = render(
      <>
        <PickText league="nfl" text="LAC +7.5" />
        <MatchupText league="nba" text="MIN @ GS" />
      </>,
    );
    expect(screen.getAllByRole("img").map((i) => i.getAttribute("alt"))).toEqual([
      "LAC",
      "MIN",
      "GS",
    ]);
    expect(container.textContent).toBe("+7.5@");
  });
});

import { describe, expect, it } from "vitest";
import type { ModelPropPick } from "@/lib/shared/model-props";
import { modelPropPicks } from "@/lib/shared/prop-picks";
import { rankBets, topFromProps } from "@/lib/shared/top-bets";

const p = (player: string, chance: number, date: string, over: object = {}) =>
  ({
    id: player,
    date,
    game: `A${player[0]} @ B${player[0]}`,
    player,
    team: `A${player[0]}`,
    market: "Rebounds",
    side: "under",
    line: 6.5,
    price: -120,
    proj: 5.4,
    chance,
    edge: 0.02,
    stars: 1,
    worst: -130,
    at: date,
    ...over,
  }) as unknown as ModelPropPick;
const order = (list: ModelPropPick[], league: "nba" | "nhl" = "nba") =>
  rankBets(topFromProps(league, modelPropPicks(list, league))).map((b) => b.player);

describe("NBA model picks with the same rule and stars", () => {
  it("go by the player's own chance, not by who starts first", () => {
    const early = p("Early Low", 0.56, "2027-01-05T00:00Z");
    const late = p("Late High", 0.65, "2027-01-05T03:00Z");
    expect(order([early, late])).toEqual(["Late High", "Early Low"]);
    expect(
      order([early, p("Block High", 0.66, "2027-01-05T03:00Z", { market: "Blocks" })]),
    ).toEqual(["Block High", "Early Low"]);
  });
  it("still rank below more stars, and past days keep their order", () => {
    const [sure, weak] = topFromProps(
      "nba",
      modelPropPicks(
        [p("Sure", 0.7, "2027-01-05T00:00Z"), p("Weak", 0.55, "2027-01-05T03:00Z")],
        "nba",
      ),
    );
    expect(rankBets([sure, { ...weak, stars: 3 }])[0].player).toBe("Weak");
    expect(
      order([p("Early", 0.56, "2026-12-29T00:00Z"), p("Late", 0.65, "2026-12-29T03:00Z")]),
    ).toEqual(["Early", "Late"]);
  });
});

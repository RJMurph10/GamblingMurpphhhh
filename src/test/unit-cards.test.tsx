import { describe, expect, it } from "vitest";
import { addTallies, propRuleCard, tallyOf, unitCardText } from "@/components/shared/UnitCards";
import type { PropPick } from "@/lib/shared/prop-picks";

const pick = (player: string, o: Partial<PropPick> = {}) =>
  ({
    key: player,
    when: "2026-12-20T18:00Z",
    game: "NJD @ PHI",
    player,
    team: "NJD",
    market: "Blocked shots",
    side: "under",
    line: 1.5,
    price: 100,
    stars: 2,
    rule: "nhl-blocks",
    result: "win",
    units: 1,
    backtest: true,
    ...o,
  }) as PropPick;

describe("unit cards", () => {
  it("keeps a rule's backtest and its posted picks as separate numbers", () => {
    const posted = pick("C", { backtest: false, result: "loss", units: -1 });
    const c = propRuleCard("Blocked shots unders", "nhl-blocks", [
      pick("A"),
      pick("B"),
      posted,
      pick("D", { rule: "nhl-shots" }),
    ]);
    const t = unitCardText(c);
    expect(t.label).toMatch(/^★+ Blocked shots unders · backtest$/);
    expect(t).toMatchObject({ value: "+2.00u", tone: "win" });
    expect(t.note).toBe("2-0 · 100.0% · ROI +100.0% · posted 0-1 −1.00u");
    // next season has no backtest: the posted picks take over
    expect(unitCardText({ ...c, backtest: undefined })).toMatchObject({
      value: "−1.00u",
      tone: "loss",
    });
  });
  it("marks a rule without a star as tracked, and shows losses as losses", () => {
    expect(unitCardText({ name: "Shots", stars: 0 })).toMatchObject({
      label: "Shots · tracked",
      value: "—",
    });
    const all = [
      { wins: 1292, losses: 1028, pushes: 0, units: -48.4 },
      { wins: 1369, losses: 944, pushes: 0, units: -62.08 },
      { wins: 1138, losses: 1079, pushes: 103, units: -50.87 },
    ]
      .map(tallyOf)
      .reduce(addTallies);
    expect(unitCardText({ name: "Every game · not bets", posted: all })).toMatchObject({
      label: "Every game · not bets",
      value: "−161.35u",
      tone: "loss",
    });
  });
});

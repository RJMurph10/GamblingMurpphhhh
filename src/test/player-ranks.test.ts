import { describe, expect, it } from "vitest";
import { rankRows, statNumber, type RankFile } from "@/lib/shared/player-ranks";

const file: RankFile = {
  league: "nfl",
  season: "2026",
  label: "2026",
  updated: "",
  positions: [
    ["QB", "Quarterbacks"],
    ["WR", "Receivers"],
  ],
  cols: { QB: ["YDS", "TD"], WR: ["REC", "YDS"] },
  note: "",
  teams: { SF: "San Francisco 49ers", SEA: "Seattle Seahawks" },
  players: [
    ["1", "Ja'Marr One", "SEA", "WR", 96, 16, ["109", "1734"]],
    ["2", "Brock Two", "SF", "QB", 92, 16, ["3682", "32"]],
    ["3", "Sam Three", "SEA", "QB", 80, 15, ["3900", "20"]],
    ["4", "Bench Four", "SF", "QB", null, 2, ["40", "—"]],
  ],
};

describe("player ranks", () => {
  it("ranks everyone on All and starts over within a position", () => {
    expect(rankRows(file, "ALL").map((p) => p.rank)).toEqual([1, 2, 3, 0]);
    expect(rankRows(file, "QB").map((p) => [p.name, p.rank])).toEqual([
      ["Brock Two", 1],
      ["Sam Three", 2],
      ["Bench Four", 0],
    ]);
  });
  it("searches names without punctuation and full team names, keeping each place", () => {
    expect(rankRows(file, "ALL", "jamarr").map((p) => p.id)).toEqual(["1"]);
    expect(rankRows(file, "ALL", "seahawks").map((p) => [p.id, p.rank])).toEqual([
      ["1", 1],
      ["3", 3],
    ]);
  });
  it("sorts by a stat but keeps the grade's place", () => {
    expect(rankRows(file, "QB", "", 0).map((p) => p.rank)).toEqual([2, 1, 0]);
    expect(rankRows(file, "QB", "", 1).map((p) => p.id)).toEqual(["2", "3", "4"]);
  });
  it("puts the lowest ERA first and players without one last", () => {
    const era = { ...file, cols: { ...file.cols, QB: ["ERA", "TD"] } };
    expect(rankRows(era, "QB", "", 0).map((p) => p.id)).toEqual(["4", "2", "3"]);
  });
  it("reads numbers out of stat text", () => {
    expect(statNumber("25-26")).toBe(25);
    expect(statNumber("+12.5 pts")).toBe(12.5);
    expect(statNumber(".429")).toBe(0.429);
    expect(statNumber("—")).toBe(-Infinity);
  });
});

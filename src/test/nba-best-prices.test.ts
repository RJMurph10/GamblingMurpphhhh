import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { bestPricesOf, espnName } from "../../scripts/props/nba-edges.mjs";
// @ts-expect-error plain ESM script without types
import { loadPrices } from "../../scripts/line-history/odds-api-prices.mjs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const side = (stat: string, sideID: string, books: Record<string, [number, number]>) => ({
  playerID: "P1",
  statID: stat,
  periodID: "game",
  betTypeID: "ou",
  sideID,
  byBookmaker: Object.fromEntries(
    Object.entries(books).map(([b, [line, odds]]) => [b, { overUnder: String(line), odds: String(odds) }]),
  ),
});
const event = {
  teams: { home: { teamID: "H", names: { long: "Los Angeles Clippers" } }, away: { teamID: "A" } },
  players: { P1: { name: "Kawhi Leonard", teamID: "H" } },
  odds: {
    a: side("points", "over", { draftkings: [25.5, -115], fanduel: [25.5, -105], betmgm: [26.5, 110], pinnacle: [25.5, 120] }),
    b: side("points", "under", { draftkings: [25.5, -105], fanduel: [25.5, -120], hardrockbet: [25.5, 100] }),
  },
};

describe("NBA best prices", () => {
  it("takes the best price per side and line across the big books only", () => {
    const rows = bestPricesOf(event);
    expect(rows).toContainEqual(["Kawhi Leonard", "Points", 25.5, -105, "FanDuel", 100, "Hard Rock"]);
    expect(rows).toContainEqual(["Kawhi Leonard", "Points", 26.5, 110, "BetMGM", null, null]);
    expect(espnName("Los Angeles Clippers")).toBe("LA Clippers");
  });
  it("is read by the props board's price loader", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bp-"));
    const commence = "2026-12-15T03:00:00Z";
    writeFileSync(
      join(dir, "sgo-2026-12-14T23.json"),
      JSON.stringify([{ home: "LA Clippers", away: "x", commence, bp: bestPricesOf(event) }]),
    );
    const price = await loadPrices(dir);
    expect(price.best("LA Clippers", commence, "Kawhi Leonard", "Points", 25.5)).toEqual([-105, "FanDuel", 100, "Hard Rock"]);
  });
});

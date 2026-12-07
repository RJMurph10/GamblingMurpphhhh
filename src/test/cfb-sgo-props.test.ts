import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module without types
import { loadPrices } from "../../scripts/line-history/odds-api-prices.mjs";

/** A SportsGameOdds college pull: school names without mascots, the neutral-site game listed flipped. */
const pull = [
  {
    home: "Navy",
    away: "Army",
    commence: "2026-12-12T20:00:00Z",
    at: "2026-12-06T15:41:00Z",
    props: [["Cale Hellums", "Pass yds", 150.5, -110, -110]],
    others: [
      ["Cale Hellums", "Rush yds", 60.5, -115, -105, "FD"],
      ["Blake Horvath", "Rush yds", 80.5, -110, -110, "FD"],
    ],
    sides: { "Cale Hellums": "away", "Blake Horvath": "home" },
  },
  {
    home: "Texas",
    away: "Oklahoma",
    commence: "2026-12-12T17:00:00Z",
    props: [["Arch Manning", "Pass yds", 240.5, -110, -110]],
  },
];

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "cfb-sgo-"));
  mkdirSync(join(dir, "pull"));
  writeFileSync(join(dir, "pull", "2026-12-06T15-sgo.json"), JSON.stringify(pull));
  return dir;
}

describe("college football props from SportsGameOdds", () => {
  it("matches ESPN's school + mascot names, either way round, and not a different school", async () => {
    const price = await loadPrices(join(setup(), "pull"), { allPulled: true });
    expect(price.link("Army Black Knights", "Navy Midshipmen", "2026-12-12T20:00Z")).toBe(
      "flipped",
    );
    expect(
      price.main("Army Black Knights", "2026-12-12T20:00Z", "Cale Hellums", "Pass yds"),
    ).toEqual([150.5, -110, -110]);
    // "Texas" must not stand in for Texas Tech
    expect(
      price.link("Texas Tech Red Raiders", "Oklahoma Sooners", "2026-12-12T17:00Z"),
    ).toBeNull();
    expect(price.link("Texas Longhorns", "Oklahoma Sooners", "2026-12-12T17:00Z")).toBe("home");
  });

  it("builds the whole board from the pull, with each player's team", () => {
    const dir = setup();
    const season = join(dir, "data", "cfb", "2026");
    mkdirSync(season, { recursive: true });
    const date = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16) + "Z";
    const rec = {
      id: "401862844",
      league: "cfb",
      date,
      name: "NAVY VS ARMY",
      away: { abbr: "NAVY", name: "Navy Midshipmen" },
      home: { abbr: "ARMY", name: "Army Black Knights" },
      state: "pre",
      props: [],
    };
    writeFileSync(join(season, `${date.slice(0, 10)}-navy-army.json`), JSON.stringify(rec));
    const moved = pull.map((g, i) => (i === 0 ? { ...g, commence: date } : g));
    writeFileSync(join(dir, "pull", "2026-12-06T15-sgo.json"), JSON.stringify(moved));
    execFileSync("node", [
      "scripts/line-history/build-upcoming.mjs",
      "--league",
      "cfb",
      "--data",
      join(dir, "data"),
      "--out",
      join(dir, "out"),
      "--prices",
      join(dir, "pull"),
    ]);
    const [board] = JSON.parse(readFileSync(join(dir, "out", "cfb", "upcoming.json"), "utf8"));
    expect(board.id).toBe("401862844");
    const rows = Object.fromEntries(
      board.props.map((r: unknown[]) => [`${r[0]}|${r[2]}`, r.slice(1, 6)]),
    );
    // the pull says Hellums is the away side, but it has the game flipped: he's Army's (ESPN's home)
    expect(rows["Cale Hellums|Pass yds"]).toEqual(["ARMY", "Pass yds", 150.5, -110, -110]);
    expect(rows["Blake Horvath|Rush yds"]).toEqual(["NAVY", "Rush yds", 80.5, -110, -110]);
    expect(board.bk["Blake Horvath|Rush yds"]).toBe("FD");
  });
});

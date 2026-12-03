import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module without types
import { BOOKS, pricesOf } from "../../scripts/line-history/odds-api-nfl.mjs";
// @ts-expect-error plain JS module without types
import { loadPrices } from "../../scripts/line-history/odds-api-prices.mjs";
import { bestOffers, fullGameRows, type FullBookLine } from "@/lib/nfl/more-markets";

/** One Odds API bookmaker with player-prop outcomes: [market, player, Over|Under, point, price]. */
const book = (key: string, rows: [string, string, string, number, number][]) => ({
  key,
  markets: [...new Set(rows.map((r) => r[0]))].map((m) => ({
    key: m,
    outcomes: rows
      .filter((r) => r[0] === m)
      .map(([, description, name, point, price]) => ({ description, name, point, price })),
  })),
});

const body = {
  bookmakers: [
    book("draftkings", [
      ["player_pass_yds", "Joe Burrow", "Over", 249.5, -110],
      ["player_pass_yds", "Joe Burrow", "Under", 249.5, -110],
    ]),
    book("hardrockbet", [
      ["player_pass_yds", "Joe Burrow", "Over", 249.5, -105],
      ["player_pass_yds", "Joe Burrow", "Under", 249.5, -118],
      // DraftKings has no Chase receptions line: another book's goes in "others"
      ["player_receptions", "Ja'Marr Chase", "Over", 6.5, -120],
      ["player_receptions", "Ja'Marr Chase", "Under", 6.5, -102],
    ]),
    book("fanduel", [
      ["player_pass_yds", "Joe Burrow", "Over", 250.5, -100],
      ["player_pass_yds", "Joe Burrow", "Under", 250.5, -120],
    ]),
    // not one of the big books: ignored
    book("bovada", [
      ["player_pass_yds", "Joe Burrow", "Over", 249.5, 120],
      ["player_pass_yds", "Joe Burrow", "Under", 249.5, 120],
    ]),
  ],
};

describe("NFL prop prices from every big book (The Odds API)", () => {
  it("asks for the big books on the free plan, one bookmaker group (no extra credits)", () => {
    expect(Object.keys(BOOKS)).toEqual([
      "draftkings",
      "fanduel",
      "betmgm",
      "espnbet",
      "hardrockbet",
    ]);
    expect(Object.keys(BOOKS).length).toBeLessThanOrEqual(10);
  });

  it("keeps DraftKings' lines and adds the best price per side at each line, with its book", () => {
    const { props, bp, others } = pricesOf(body);
    expect(props).toEqual([["Joe Burrow", "Pass yds", 249.5, -110, -110]]);
    expect(bp).toContainEqual([
      "Joe Burrow",
      "Pass yds",
      249.5,
      -105,
      "Hard Rock",
      -110,
      "DraftKings",
    ]);
    // a different line is its own row (never compared across lines)
    expect(bp).toContainEqual(["Joe Burrow", "Pass yds", 250.5, -100, "FanDuel", -120, "FanDuel"]);
    expect(bp.some((r: unknown[]) => r.includes(120))).toBe(false);
    expect(others).toEqual([["Ja'Marr Chase", "Receptions", 6.5, -120, -102, "HR"]]);
  });

  it("the props board's price lookup finds the best price and book", async () => {
    const dir = mkdtempSync(join(tmpdir(), "oa-"));
    const { props, bp, others } = pricesOf(body);
    const game = {
      home: "Cincinnati Bengals",
      away: "Baltimore Ravens",
      commence: "2026-12-06T18:00:00Z",
    };
    writeFileSync(
      join(dir, "2026-12-05T23.json"),
      JSON.stringify([{ ...game, props, bp, others }]),
    );
    const price = await loadPrices(dir);
    expect(price(game.home, game.commence, "Joe Burrow", "Pass yds", 249.5)).toEqual([-110, -110]);
    expect(price.best(game.home, game.commence, "Joe Burrow", "Pass yds", 249.5)).toEqual([
      -105,
      "Hard Rock",
      -110,
      "DraftKings",
    ]);
    expect(price.other(game.home, game.commence, "Ja'Marr Chase", "Receptions", 6.5)).toEqual([
      -120,
      -102,
      "HR",
    ]);
  });
});

describe("NFL game lines from every big book (Markets → All lines)", () => {
  const books: FullBookLine[] = [
    { key: "draftkings", spread: [-3.5, -110, -110], total: [44.5, -110, -110], ml: [-180, 150] },
    { key: "hardrockbet", spread: [-3.5, -105, -115], total: [44.5, -112, -108], ml: [-175, 152] },
    { key: "espnbet", spread: [-3.5, -112, -108], total: [45, -110, -110], ml: [-185, 155] },
  ];

  it("shows the best price at the main line, with the book that has it", () => {
    const rows = fullGameRows(books);
    const sp = rows.find((r) => r[1] === "sp")!;
    const [away, home] = bestOffers(sp);
    expect(home).toEqual({ book: "Hard Rock", line: -3.5, price: -105 });
    expect(away).toEqual({ book: "theScore Bet", line: 3.5, price: -108 });
    const tot = rows.find((r) => r[1] === "ou" && r[2] === "all")!;
    // 45 is off the main line (44.5): left out
    const [over, under] = bestOffers(tot);
    expect(over).toEqual({ book: "DraftKings", line: 44.5, price: -110 });
    expect(under).toEqual({ book: "Hard Rock", line: 44.5, price: -108 });
  });

  it("saves a full-game-only pull per game, keeping halves and quarters an earlier pull saved", () => {
    const dir = mkdtempSync(join(tmpdir(), "mk-"));
    mkdirSync(join(dir, "games"));
    const commence = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const game = { home: "Cincinnati Bengals", away: "Baltimore Ravens", commence };
    const snap = join(dir, "snap.json");
    writeFileSync(
      snap,
      JSON.stringify({ at: "2026-12-05T23:41:00Z", games: [{ id: "x", ...game, books }] }),
    );
    const run = () =>
      execFileSync("node", [
        join(process.cwd(), "scripts/line-history/save-market-games.mjs"),
        dir,
        "-",
        snap,
      ]);
    run();
    const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
    expect(index).toHaveLength(1);
    const path = join(dir, "games", index[0].f);
    const first = JSON.parse(readFileSync(path, "utf8"));
    expect(first.books).toEqual(books);
    expect(first.full).toEqual([-3.5, 44.5]);
    expect(first.open.books).toEqual(books);
    // an earlier SportsGameOdds pull's halves / quarters stay
    const mk = [["1h", "sp", "", "points", { draftkings: [-1.5, -110, -110] }]];
    writeFileSync(path, JSON.stringify({ ...first, mk, open: { ...first.open, mk } }));
    run();
    const again = JSON.parse(readFileSync(path, "utf8"));
    expect(again.mk).toEqual(mk);
    expect(again.open.mk).toEqual(mk);
  });
});

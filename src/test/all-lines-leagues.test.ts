import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findLineRow, flipGame } from "@/lib/shared/all-lines";
import { bestOffers, fullGameRows, type FullBookLine, type LineGame } from "@/lib/nfl/more-markets";

const books: FullBookLine[] = [
  { key: "draftkings", spread: [-5.5, -110, -110], total: [219.5, -110, -110], ml: [-200, 168] },
  { key: "fanduel", spread: [-5.5, -106, -114], total: [219.5, -105, -115], ml: [-195, 172] },
  { key: "consensus", spread: [-5.5, -110, -110], total: [219.5, -110, -110], ml: [-200, 170] },
  { key: "pointsbet", spread: null, total: null, ml: null },
];

describe("All lines for every league: finding a game's save", () => {
  const index = [
    {
      f: "2026-11-20-charlotte-hornets-at-atlanta-hawks.json",
      home: "Atlanta Hawks",
      away: "Charlotte Hornets",
      commence: "2026-11-21T00:00:00.000Z",
    },
    {
      f: "2026-11-20-miami-redhawks-at-duke-blue-devils.json",
      home: "Duke Blue Devils",
      away: "Miami (OH) RedHawks",
      commence: "2026-11-21T00:00:00.000Z",
    },
  ];

  it("matches by team names and start time", () => {
    expect(
      findLineRow(index, "Atlanta Hawks", "Charlotte Hornets", "2026-11-21T00:30:00Z"),
    ).toEqual({ row: index[0], flipped: false });
    // more than 6 hours apart: another game
    expect(findLineRow(index, "Atlanta Hawks", "Charlotte Hornets", "2026-11-22T00:00:00Z")).toBe(
      null,
    );
  });

  it("reads ESPN's LA as Los Angeles", () => {
    const la = [{ ...index[0], home: "Los Angeles Clippers", f: "x.json" }];
    expect(findLineRow(la, "LA Clippers", "Charlotte Hornets", "2026-11-21T00:00:00Z")?.row.f).toBe(
      "x.json",
    );
  });

  it("finds a game the books list the other way round (neutral site) and flags it", () => {
    expect(
      findLineRow(index, "Charlotte Hornets", "Atlanta Hawks", "2026-11-21T00:00:00Z"),
    ).toEqual({ row: index[0], flipped: true });
  });

  it("doesn't take a school that only shares a word (Miami Hurricanes ≠ Miami RedHawks)", () => {
    expect(findLineRow(index, "Duke Blue Devils", "Miami Hurricanes", "2026-11-21T00:00:00Z")).toBe(
      null,
    );
  });

  it("flips the lines with the teams", () => {
    const g: LineGame = {
      home: "Atlanta Hawks",
      away: "Charlotte Hornets",
      commence: "2026-11-21T00:00:00.000Z",
      at: "",
      full: [-5.5, 219.5],
      books: [books[1]],
      mk: [],
      open: { at: "", books: [books[0]], mk: [] },
    };
    const f = flipGame(g);
    expect([f.home, f.away]).toEqual(["Charlotte Hornets", "Atlanta Hawks"]);
    expect(f.full).toEqual([5.5, 219.5]);
    expect(f.books[0]).toEqual({
      key: "fanduel",
      spread: [5.5, -114, -106],
      total: [219.5, -105, -115],
      ml: [172, -195],
    });
    expect(f.open.books[0].ml).toEqual([168, -200]);
  });
});

describe("All lines for every league: saving games from the pulls", () => {
  const save = (dir: string, snaps: string[]) =>
    execFileSync("node", [
      join(process.cwd(), "scripts/line-history/save-market-games.mjs"),
      dir,
      "-",
      ...snaps,
    ]);
  const game = {
    home: "Atlanta Hawks",
    away: "Charlotte Hornets",
    commence: "2026-11-21T00:00:00.000Z",
  };

  it("replays archived pulls in time order: first = opener, last before tip-off = close, later ones ignored", () => {
    const dir = mkdtempSync(join(tmpdir(), "al-"));
    const snap = (name: string, at: string, b: FullBookLine[]) => {
      const p = join(dir, name);
      writeFileSync(p, JSON.stringify({ at, games: [{ ...game, books: b }] }));
      return p;
    };
    const open = snap("a.json", "2026-11-19T21:00:00Z", [books[0]]);
    const close = snap("b.json", "2026-11-20T22:00:00Z", books);
    // after tip-off: in-game prices, not the close
    const live = snap("c.json", "2026-11-21T01:00:00Z", [
      { key: "draftkings", spread: [-12.5, -110, -110], total: [230.5, -110, -110], ml: null },
    ]);
    // given out of order: sorted by each pull's time
    save(join(dir, "out"), [live, close, open]);
    const index = JSON.parse(readFileSync(join(dir, "out", "index.json"), "utf8"));
    expect(index.map((r: { f: string }) => r.f)).toEqual([
      "2026-11-20-charlotte-hornets-at-atlanta-hawks.json",
    ]);
    const saved = JSON.parse(readFileSync(join(dir, "out", "games", index[0].f), "utf8"));
    // the consensus row and a book with no lines aren't books to shop
    expect(saved.books.map((b: FullBookLine) => b.key)).toEqual(["draftkings", "fanduel"]);
    expect(saved.open.books.map((b: FullBookLine) => b.key)).toEqual(["draftkings"]);
    expect(saved.full).toEqual([-5.5, 219.5]);
    // the board's best prices
    const sp = fullGameRows(saved.books).find((r) => r[1] === "sp")!;
    expect(bestOffers(sp)[1]).toEqual({ book: "FanDuel", line: -5.5, price: -106 });
  });
});

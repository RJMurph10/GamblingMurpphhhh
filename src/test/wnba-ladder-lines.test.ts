import { afterAll, describe, expect, it, vi } from "vitest";

// the script reads --league from the command line when it loads
const argv = process.argv;
process.argv = [...argv, "--league", "wnba"];
afterAll(() => {
  process.argv = argv;
});

const rung = (a: string, t: string, target: number, price: number) => ({
  a,
  t,
  cur: [target, price, null],
});

describe("WNBA games with only milestone bets (June–July 2026)", () => {
  it("turns the rung nearest even money into an over-only line, and leaves normal games alone", async () => {
    vi.resetModules();
    const path = "../../scripts/line-history/build-props-site.mjs"; // plain .mjs script without types
    const { ladderLines, mainLines } = await import(/* @vite-ignore */ path);
    const g = {
      books: {
        "100": {
          rows: [
            rung("1", "Points Milestones", 15, -250),
            rung("1", "Points Milestones", 20, -105),
            rung("1", "Points Milestones", 25, 180),
          ],
        },
      },
    };
    const main = mainLines(g.books);
    expect(main).toEqual([]);
    const lines = ladderLines(g, main);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ a: "1", line: 19.5, o: -105, u: null, ladder: true });
    // a game with regular over/under lines keeps just those
    expect(ladderLines(g, [{ a: "2", t: lines[0].t, line: 9.5, o: -110, u: -110 }])).toEqual([]);
  });
});

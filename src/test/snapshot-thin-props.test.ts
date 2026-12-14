import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { playerLines, updateGame } from "../../scripts/line-history/snapshot.mjs";

const HOUR = 3_600_000;
const start = Date.parse("2026-12-15T00:00:00Z");
const game = { id: "401", league: "nba", date: "2026-12-15T00:00Z", state: "pre", scoreboardOdds: [] };
const player = (a: string, t: string) => ({ a, t, cur: [20.5, -110, -110] });
const special = (a: string) => ({ a, t: "First Basket", cur: [null, 900, null] });

function fetchers(rows: object[]) {
  let calls = 0;
  return {
    calls: () => calls,
    f: {
      gameLines: async () => [],
      props: async () => {
        calls += 1;
        return rows.map((r) => ({ __row: r }));
      },
      names: async () => ({}),
    },
  };
}

describe("playerLines", () => {
  it("counts player over/unders, not yes-only specials", () => {
    expect(playerLines([player("1", "Points"), player("1", "Points"), player("2", "Assists"), special("3")])).toBe(2);
  });
});

describe("NBA props refresh", () => {
  const thinRec = () => ({
    lines: { open: { at: "x" } },
    props: {
      open: { at: "", rows: [special("3")] },
      latest: { at: new Date(start - 10 * HOUR).toISOString(), rows: [special("3"), player("1", "Points")] },
    },
    names: { "1": "A" },
  });
  it("re-checks a thin board after an hour", async () => {
    const rec = thinRec();
    const { f, calls } = fetchers([]);
    await updateGame(game, rec, start - 10 * HOUR + 61 * 60_000, f);
    expect(calls()).toBe(1);
  });
  it("waits the usual 3 hours for a full board", async () => {
    const rec = thinRec();
    rec.props.latest.rows = Array.from({ length: 50 }, (_, i) => player(String(i), "Points"));
    const { f, calls } = fetchers([]);
    await updateGame(game, rec, start - 10 * HOUR + 61 * 60_000, f);
    expect(calls()).toBe(0);
  });
});

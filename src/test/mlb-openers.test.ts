import { describe, expect, it } from "vitest";
import SAVED from "@/data/mlb/openers-2026.json";
import type { MlbGame } from "@/lib/mlb/mlb";
import { storedWeather, withStoredOpeners } from "@/lib/mlb/openers.server";

const [id, row] = Object.entries(SAVED.games)[0] as unknown as [string, [number]];
const game = (over: object) =>
  ({ id, status: "final", odds: { total: 8, mlHome: -120, mlAway: 100 }, ...over }) as MlbGame;

describe("saved MLB openers", () => {
  it("fills the opening total of a finished game", () => {
    expect(withStoredOpeners([game({})])[0].odds?.open?.total).toBe(row[0]);
  });
  it("keeps ESPN's opener, and leaves games without lines or not finished alone", () => {
    const own = game({ odds: { total: 8, open: { total: 9.5 } } });
    expect(withStoredOpeners([own])[0]).toBe(own);
    const off = [game({ odds: undefined }), game({ status: "scheduled" }), game({ id: "0" })];
    expect(withStoredOpeners(off)).toEqual(off);
  });
  it("has first-pitch weather for nearly every game", () => {
    const ids = Object.keys(SAVED.games);
    expect(ids.length).toBeGreaterThan(2400);
    expect(ids.filter((g) => storedWeather(g)).length / ids.length).toBeGreaterThan(0.95);
    expect(storedWeather("0")).toBeUndefined();
  });
});

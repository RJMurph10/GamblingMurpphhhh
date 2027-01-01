import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { CfbBigFavorites } from "@/components/cfb/CfbBigFavorites";
import {
  bigFavoriteBet,
  bigFavoriteBets,
  bigFavoriteTeam,
  bigFavoriteTop,
  favoriteRecord,
  placeFavorites,
  type BigFavoritePick,
  type BigFavoritesFile,
} from "@/lib/cfb/big-favorites";
import type { Game } from "@/data/shared/games";
import { registerTeams, type Team } from "@/data/shared/teams";
import { betStatus, finishBet, partsOf } from "@/lib/shared/bet-status";
import { shopOf } from "@/lib/shared/where-to-bet";
import { starsOf, TIER_RULES } from "@/lib/shared/star-tiers";

const file = JSON.parse(
  readFileSync("scripts/cfb/big-favorites-backtest.json", "utf8"),
) as BigFavoritesFile;
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: file }) }));

describe("college football favorites of 35+", () => {
  it("has stars that match the saved record, one star at most", () => {
    for (const [kind, rule] of [
      ["half", "cfb-big-half"],
      ["team", "cfb-big-team"],
    ] as const) {
      const r = Object.values(file.record[kind]!);
      const t = TIER_RULES[rule];
      expect([t.won, t.lost]).toEqual([
        r.reduce((n, x) => n + x[0], 0),
        r.reduce((n, x) => n + x[1], 0),
      ]);
      expect(Math.abs(r.reduce((n, x) => n + x[3], 0) - t.units)).toBeLessThan(0.2);
      expect(starsOf(rule)).toBe(1);
    }
  });

  it("finds the school and words the bet", () => {
    const teams = [
      { city: "Miami", name: "Hurricanes" },
      { city: "Miami OH", name: "RedHawks" },
      { city: "Penn State", name: "Nittany Lions" },
    ];
    expect(bigFavoriteTeam("Miami (FL) Hurricanes", teams)?.city).toBe("Miami");
    expect(bigFavoriteTeam("Penn State Nittany Lions", teams)?.city).toBe("Penn State");
    expect(bigFavoriteBet({ kind: "half", line: -24.5 })).toBe("−24.5 1st half");
    expect(bigFavoriteBet({ kind: "team", line: 52.5 })).toBe("Over 52.5 points");
  });

  it("shows the record by season", () => {
    render(<CfbBigFavorites />);
    expect(screen.getByText("122-70")).toBeTruthy();
    expect(screen.getByText("101-64")).toBeTruthy();
  });

  it("has the low totals' record right too", () => {
    const low = file.picks.filter((p) => p.kind === "team" && p.line <= 46);
    const t = TIER_RULES["cfb-big-team-low"];
    expect(low.filter((p) => p.result === "win")).toHaveLength(t.won);
    expect(low.filter((p) => p.result === "loss")).toHaveLength(t.lost);
    expect(starsOf("cfb-big-team-low")).toBe(1);
  });

  describe("in the daily best bets", () => {
    const nd = { id: "cfb-87", abbr: "ND", city: "Notre Dame", name: "Fighting Irish" };
    const syr = { id: "cfb-183", abbr: "SYR", city: "Syracuse", name: "Orange" };
    registerTeams([nd, syr] as unknown as Team[]);
    const pick: BigFavoritePick = {
      game: 1,
      season: 2027,
      date: "2027-09-11T19:30:00.000Z",
      kind: "team",
      team: "Notre Dame Fighting Irish",
      opponent: "Syracuse Orange",
      atHome: true,
      spread: -36.5,
      line: 43.5,
      price: -115,
    };
    const half: BigFavoritePick = { ...pick, kind: "half", line: -21.5, price: -110 };
    const game = (status: string, home: number[], away: number[]) =>
      ({
        id: "cfb-401",
        status,
        kickoffIso: "2027-09-11T19:30Z",
        homeTeamId: nd.id,
        awayTeamId: syr.id,
        quarters: { home, away },
      }) as unknown as Game;
    const now = (g: Game, picks = [pick, half]) =>
      placeFavorites({ updated: "", record: {}, picks }, [g]);

    it("lists both, the low total by its own stronger rule, and nothing from the backtest", () => {
      const g = game("scheduled", [], []);
      const top = bigFavoriteTop(now(g));
      expect(top.map((b) => [b.text, b.team, b.stars, b.rule, b.result])).toEqual([
        ["over 43.5", "ND", 1, "cfb-big-team-low", null],
        ["−21.5 1st half", "ND", 1, "cfb-big-half", null],
      ]);
      expect(new Set(top.map((b) => b.same)).size).toBe(2);
      expect(partsOf(top[1]!)).toEqual({ market: "half", side: "home", line: -21.5 });
      expect(bigFavoriteTop(now(g, [{ ...pick, line: 52.5 }]))[0]!.rule).toBe("cfb-big-team");
      expect(now(g, [{ ...pick, backtest: true }])).toEqual([]);
    });

    it("grades the 1st half at halftime and the team total at the end", () => {
      const third = now(game("live", [14, 21, 0], [0, 7, 0]));
      expect(third.map((x) => x.result)).toEqual([null, "win"]);
      expect(now(game("live", [14, 21], [0, 7])).map((x) => x.result)).toEqual([null, null]);
      const done = now(game("final", [14, 7, 7, 14], [0, 7, 0, 0]));
      expect(done.map((x) => x.result)).toEqual(["loss", "loss"]);
      expect(favoriteRecord(done).all).toMatchObject({ w: 0, l: 2, u: -2 });
    });

    it("never offers the full-game spread for a 1st-half bet", () => {
      const [total, first] = bigFavoriteBets(now(game("scheduled", [], [])), "cfb-401");
      expect(total!.text).toBe("ND team total over 43.5 (−115)");
      expect(first!.text).toBe("ND 1st half −21.5 (−110)");
      const home = { abbr: "ND", name: "Notre Dame Fighting Irish" };
      expect(shopOf(first!.text, "ND", home, { abbr: "SYR", name: "Syracuse Orange" })).toBeNull();
      // and the live tracker doesn't grade it on the full score
      const [, bet] = bigFavoriteTop(now(game("live", [], [])));
      const score = { id: "401", league: "cfb", state: "post", detail: "Final", start: bet!.when };
      const over = { ...score, home: { abbr: "ND", score: 40 }, away: { abbr: "SYR", score: 10 } };
      expect(finishBet(bet!, over as never).result).toBeNull();
      expect(betStatus(bet!, over as never)).toBeNull();
    });
  });
});

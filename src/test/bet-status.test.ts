import { describe, expect, it } from "vitest";
import { betStatus, finishBet, gameOf, playedShare } from "@/lib/shared/bet-status";
import type { TodayGame } from "@/lib/shared/live-leagues.server";
import type { TopBet } from "@/lib/shared/top-bets";

const game = (league: string, state: "pre" | "in" | "post", detail: string, a: number, h: number) =>
  ({
    league,
    id: "401",
    start: "2026-12-28T23:00Z",
    state,
    detail,
    away: { id: "1", name: "A", abbr: "AAA", logo: "", score: a },
    home: { id: "2", name: "H", abbr: "HHH", logo: "", score: h },
  }) as TodayGame;
const bet = (league: string, key: string, text: string, more: Partial<TopBet> = {}) =>
  ({
    key: `${league}|${key}`,
    league,
    gameId: "401",
    when: "2026-12-28T23:00Z",
    away: "AAA",
    home: "HHH",
    text,
    price: -110,
    stars: 3,
    result: null,
    units: 0,
    same: "",
    side: "",
    ...more,
  }) as TopBet;
const spread = bet("cbb", "401|spread|away", "+16.5");
const fav = bet("cbb", "401|spread|home", "−7.5");
const under = bet("cbb", "401|total|under", "Under 141.5");
const prop = bet("cfb", "2026-12-28|danmahan|Pass TDs|under", "Under 0.5 passing touchdowns", {
  player: "Dan Mahan",
  price: 152,
});

describe("live status of a top bet", () => {
  it("reads the clock", () => {
    expect(playedShare("cbb", "10:00 - 2nd Half")).toBeCloseTo(0.75);
    expect(playedShare("cbb", "Halftime")).toBe(0.5);
    expect(playedShare("nba", "End of 3rd")).toBe(0.75);
    expect(playedShare("nba", "3:00 - OT")).toBeNull();
    expect(playedShare("mlb", "Top 5th")).toBeNull();
  });
  it("says how a spread, a moneyline and a total stand", () => {
    const g = game("cbb", "in", "10:00 - 2nd Half", 48, 60);
    expect(betStatus(spread, g)).toMatchObject({ text: "Covering by 4.5", tone: "good" });
    expect(betStatus(fav, game("cbb", "in", "Halftime", 30, 33))).toMatchObject({ tone: "bad" });
    expect(betStatus(bet("cbb", "401|moneyline|away", "ML"), g)?.text).toBe("Down by 12");
    expect(betStatus(under, g)).toMatchObject({
      text: "108 so far · on pace for 144",
      tone: "good",
    });
    expect(betStatus(under, game("cbb", "in", "1:00 - 2nd Half", 80, 70))?.tone).toBe("bad");
    expect(betStatus(under, game("cbb", "pre", "7:00 PM", 0, 0))).toBeNull();
  });
  it("keeps an under green until the number is passed, and an over plain until it gets there", () => {
    const over = bet("cbb", "401|total|over", "Over 141.5");
    const g = (a: number, h: number) => game("cbb", "in", "6:06 - 2nd Half", a, h);
    expect(betStatus(under, g(80, 60))?.tone).toBe("good");
    expect(betStatus(under, g(81, 61))?.tone).toBe("bad");
    expect(betStatus(over, g(80, 60))?.tone).toBe("even");
    expect(betStatus(over, g(81, 61))?.tone).toBe("good");
  });
  it("follows a player's number", () => {
    const g = game("cfb", "in", "2:00 - 2nd", 7, 10);
    expect(betStatus(prop, g, [["Dan Mahan", "Pass TDs", 0]])?.text).toBe("0 so far");
    expect(betStatus(prop, g, [["Dan Mahan", "Pass TDs", 1]])).toMatchObject({ tone: "bad" });
    expect(betStatus(prop, g)?.text).toMatch(/Loading/);
  });
  it("finds the game by id, or by its teams when the pick has none", () => {
    const g = game("cbb", "in", "", 1, 2);
    expect(gameOf(spread, [g])).toBe(g);
    expect(gameOf({ ...spread, gameId: "" }, [g])).toBe(g);
    expect(gameOf({ ...spread, league: "nba" }, [g])).toBeUndefined();
  });
});

describe("the result when the game ends", () => {
  it("is set from the final score, at the bet's price", () => {
    const g = game("cbb", "post", "Final", 60, 70);
    expect(finishBet(spread, g)).toMatchObject({ result: "win" });
    expect(finishBet(spread, g).units).toBeCloseTo(100 / 110);
    expect(finishBet(under, g).result).toBe("win");
    expect(finishBet(bet("cbb", "401|spread|home", "−10"), g)).toMatchObject({ result: "push" });
    expect(finishBet(spread, game("cbb", "in", "0:30 - 2nd Half", 60, 70)).result).toBeNull();
    expect(finishBet(spread, game("cbb", "post", "Postponed", 0, 0)).result).toBeNull();
    expect(finishBet({ ...spread, result: "loss", units: -1 }, g).result).toBe("loss");
  });
  it("for a player waits for his box score, and is void when he didn't play", () => {
    const g = game("cfb", "post", "Final/OT", 20, 27);
    expect(finishBet(prop, g).result).toBeNull();
    expect(finishBet(prop, g, [["Dan Mahan", "Pass TDs", 0]])).toMatchObject({
      result: "win",
      units: 1.52,
    });
    expect(finishBet(prop, g, [["Dan Mahan", "Pass TDs", "dnp"]]).result).toBe("void");
    // football leaves some players out of the box score: the grading job settles those
    expect(finishBet(prop, g, [["Someone", "Pass TDs", 2]]).result).toBeNull();
    const nba = bet("nba", "2026-12-28|x|Rebounds|under", "Under 6.5 rebounds", { player: "X Y" });
    const box: [string, string, number][] = [["Someone", "Rebounds", 2]];
    expect(finishBet(nba, { ...g, league: "nba" }, box).result).toBe("void");
  });
});

import { describe, expect, it } from "vitest";
import {
  bestOf,
  betsByDay,
  dayTop,
  rankBets,
  saveTop,
  topDays,
  sureReturn,
  topFromLines,
  topRecord,
  TOP,
  type TopBet,
  quoteMove,
  scorecard,
} from "@/lib/shared/top-bets";

const bet = (key: string, over: Partial<TopBet> = {}): TopBet => ({
  key,
  league: "nba",
  gameId: key,
  when: "2026-12-28T23:00:00Z",
  away: "BOS",
  home: "NY",
  text: "Under 220",
  price: null,
  stars: 1,
  result: null,
  units: 0,
  same: key,
  side: "under",
  ...over,
});
const at = (t: string) => Date.parse(t);

describe("two bets a game below the top three", () => {
  const list = (day: string) => [
    ...["a", "b", "c", "d", "e"].map((k) => bet(k, { stars: 3, when: `${day}T23:00:00Z` })),
    bet("other", { stars: 1, home: "MIA", when: `${day}T23:00:00Z` }),
  ];
  const keys = (l: TopBet[]) => l.map((b) => b.key).join("");
  it("leaves the top three alone and skips a game's later bets", () => {
    expect(keys(dayTop(list("2026-12-29"), undefined, at("2026-12-29T12:00:00Z")))).toBe(
      "abcother",
    );
    expect(keys(dayTop(list("2026-12-28"), undefined, at("2026-12-28T12:00:00Z")))).toBe(
      "abcdeother",
    );
  });
  it("keeps a saved list that has already started", () => {
    const saved = { at: "x", bets: list("2026-12-29").slice(0, 5) };
    const after = dayTop(list("2026-12-29"), saved, at("2026-12-30T12:00:00Z"));
    expect(keys(after)).toBe("abcde");
  });
});

describe("top bets of the day", () => {
  it("ranks stars first, then the rule's return with luck taken off", () => {
    const list = rankBets([
      bet("one", { stars: 1, rule: "mlb-under" }),
      bet("three-low", { stars: 3, rule: "nba-total" }),
      bet("two", { stars: 2, rule: "cfb-travel" }),
      bet("three-high", { stars: 3, rule: "cfb-prop-pass" }),
    ]);
    expect(list.map((b) => b.key)).toEqual(["three-high", "three-low", "two", "one"]);
    // a short record gives up more of its return than a long one
    expect(sureReturn("nfl-bounce")).toBeLessThan(0.02);
    expect(sureReturn("nba-reb-strong")).toBeGreaterThan(0.06);
    expect(sureReturn(undefined)).toBe(0);
  });

  it("puts a rebound under both rules like ahead of the model's others", () => {
    const list = (when: string) =>
      rankBets([
        bet("alone", { stars: 2, rule: "nba-prop", when }),
        bet("shared", { stars: 2, rule: "nba-prop-strong", when }),
        bet("shared", { stars: 1, rule: "nba-reb-strong", when }),
      ]);
    const now = list("2026-12-30T00:00Z");
    expect(now.map((b) => [b.key, b.stars])).toEqual([
      ["shared", 2],
      ["alone", 2],
    ]);
    expect(now[0].note).toBe("Both rebound rules agree");
    // days before the change keep their order
    expect(list("2026-12-28T23:00Z").map((b) => b.key)).toEqual(["alone", "shared"]);
  });
  it("shows one bet per opinion and drops an even clash", () => {
    const a = bet("a", { same: "p", side: "Rebounds|under", stars: 3 });
    const b = bet("b", { same: "p", side: "Reb+Ast|under", stars: 3 });
    expect(rankBets([a, b])).toHaveLength(1);
    const over = bet("c", { same: "p", side: "Rebounds|over", stars: 3 });
    expect(rankBets([a, over])).toHaveLength(0);
    expect(rankBets([a, { ...over, stars: 2 }]).map((x) => x.key)).toEqual(["a"]);
  });

  it("puts late games on their Eastern day", () => {
    const days = betsByDay([bet("late", { when: "2026-12-29T03:30:00Z" })]);
    expect([...days.keys()]).toEqual(["2026-12-28"]);
  });

  it("never lets a started game join or leave a saved day", () => {
    const early = bet("early", { when: "2026-12-28T18:00:00Z", stars: 1 });
    const late = bet("late", { stars: 2 });
    const morning = saveTop(null, [early, late], at("2026-12-28T14:00:00Z"));
    expect(morning.days["2026-12-28"].bets.map((b) => b.key)).toEqual(["late", "early"]);
    // a stronger pick on a started game shows up too late; one still to start gets in
    const missed = bet("missed", { when: "2026-12-28T18:00:00Z", stars: 3 });
    const fresh = bet("fresh", { stars: 3 });
    const won = { ...early, result: "win" as const, units: 0.91 };
    const evening = saveTop(morning, [won, missed, fresh], at("2026-12-28T20:00:00Z"));
    const list = evening.days["2026-12-28"].bets;
    expect(list.map((b) => b.key)).toEqual(["fresh", "early"]);
    expect(list[1]).toMatchObject({ result: "win", units: 0.91 });
  });

  it("keeps the bet of the day first once its game starts", () => {
    const early = bet("early", { when: "2026-12-28T18:00:00Z", stars: 2 });
    const day = "2026-12-28";
    const morning = saveTop(null, [early], at("2026-12-28T14:00:00Z"));
    const better = bet("better", { stars: 3 });
    const now = saveTop(morning, [early, better], at("2026-12-28T17:00:00Z"));
    expect(now.days[day].bets[0].key).toBe("better");
    const late = saveTop(morning, [early, better], at("2026-12-28T20:00:00Z"));
    expect(late.days[day].bets.map((b) => b.key)).toEqual(["early", "better"]);
  });

  it("keeps a league's saved bets when its schedule doesn't load", () => {
    const hockey = bet("puck", { league: "nhl", stars: 2 });
    const morning = saveTop(null, [hockey, bet("hoops")], at("2026-12-28T14:00:00Z"));
    const next = saveTop(morning, [bet("hoops")], at("2026-12-28T16:00:00Z"));
    expect(next.days["2026-12-28"].bets.map((b) => b.key)).toEqual(["puck", "hoops"]);
  });

  it("keeps a finished day's list and order, and fills in late results", () => {
    const list = Array.from({ length: TOP }, (_, i) => bet(`b${i}`, { stars: 1 }));
    const saved = saveTop(null, list, at("2026-12-28T14:00:00Z"));
    const next = list.map((b, i) => ({
      ...b,
      stars: (i % 3 ? 1 : 3) as 1 | 3,
      result: "loss" as const,
      units: -1,
    }));
    const done = saveTop(saved, [...next, bet("new", { stars: 3 })], at("2026-12-29T15:00:00Z"));
    const day = done.days["2026-12-28"];
    expect(day.bets.map((b) => b.key)).toEqual(saved.days["2026-12-28"].bets.map((b) => b.key));
    expect(topRecord(day.bets)).toMatchObject({ won: 0, lost: TOP, units: -TOP });
    expect(day.at).toBe("2026-12-28T14:00:00.000Z");
    expect(dayTop([bet("other")], day, at("2026-12-30T00:00:00Z"))).toHaveLength(TOP);
  });

  it("reads a game pick as text without a team abbreviation", () => {
    const game = {
      id: "1",
      when: "2026-12-28T23:00:00Z",
      away: "BOS",
      home: "NY",
      status: "scheduled" as const,
    };
    const base = { game, price: null, every: false, result: null, units: 0, priced: true };
    const [side, total] = topFromLines("nfl", [
      { ...base, key: "s", market: "spread", side: "home", line: 7.5, stars: 2 },
      { ...base, key: "t", market: "total", side: "under", line: 41, stars: 1 },
      { ...base, key: "n", market: "total", side: "over", line: 41, stars: 0 },
    ]);
    expect(side).toMatchObject({ team: "NY", text: "+7.5", same: "nfl|1|side" });
    expect(total).toMatchObject({ text: "Under 41", team: undefined });
  });
});

describe("the Bet of the day needs two stars", () => {
  const day = "2026-12-28";
  const now = at(`${day}T20:00:00Z`);
  it("names one only when the day's top bet is ★★ or better", () => {
    expect(bestOf([bet("a", { stars: 2 }), bet("b")]).map((b) => b.key)).toEqual(["a"]);
    expect(bestOf([bet("a"), bet("b")])).toEqual([]);
    expect(bestOf([])).toEqual([]);
  });
  it("lets a later ★★ take over from a ★ top pick that has started, but not from a real one", () => {
    const early = (stars: 1 | 2) => bet("early", { stars, when: `${day}T18:00:00Z` });
    const late = bet("late", { stars: 3, home: "MIA", when: `${day}T23:00:00Z` });
    const first = (stars: 1 | 2) =>
      dayTop([late, early(stars)], { at: "", bets: [early(stars)] }, now)[0].key;
    expect(first(1)).toBe("late");
    expect(first(2)).toBe("early");
  });
});

describe("the morning lock", () => {
  const day = "2026-12-30";
  const night = `${day}T23:59:00Z`;
  const b = (k: string, stars: 1 | 2 | 3, when = night) => bet(k, { stars, when, home: k });
  const morning = saveTop(null, [b("a", 2), b("b", 2), b("c", 1)], at(`${day}T13:00:00Z`));
  it("stays open before 11 AM Eastern", () => {
    expect(morning.days[day].locked).toBeUndefined();
    const next = saveTop(morning, [b("a", 2), b("new", 3)], at(`${day}T14:00:00Z`));
    expect(next.days[day].bets[0].key).toBe("new");
  });
  it("then nothing replaces the bet of the day or the top three", () => {
    const locked = saveTop(morning, [b("a", 2), b("b", 2), b("c", 1)], at(`${day}T16:05:00Z`));
    expect(locked.days[day].locked?.keys).toEqual(["a", "b", "c"]);
    // a stronger bet shows up, and the locked one has dropped off its model's list
    const later = saveTop(locked, [b("b", 2), b("c", 1), b("new", 3)], at(`${day}T20:00:00Z`));
    expect(later.days[day].bets.map((x) => x.key)).toEqual(["a", "b", "c", "new"]);
    const page = topDays([b("b", 2), b("new", 3)], later, at(`${day}T21:00:00Z`)).get(day)!;
    expect(page.bets[0].key).toBe("a");
    expect(page.lockedAt).toBe(`${day}T16:05:00.000Z`);
  });
  it("locks early for an early game, and waits for a ★★ bet", () => {
    const noon = [b("early", 2, `${day}T15:00:00Z`)];
    expect(saveTop(null, noon, at(`${day}T13:45:00Z`)).days[day].locked?.keys).toEqual(["early"]);
    expect(saveTop(null, [b("c", 1)], at(`${day}T17:00:00Z`)).days[day].locked).toBeUndefined();
  });
  it("an early game below the top three doesn't hurry the lock", () => {
    const four = [b("a", 3), b("b", 3), b("c", 3), b("early", 2, `${day}T16:30:00Z`)];
    expect(saveTop(null, four, at(`${day}T15:10:00Z`)).days[day].locked).toBeUndefined();
    const third = [b("a", 3), b("b", 3), b("early", 2, `${day}T16:30:00Z`)];
    expect(saveTop(null, third, at(`${day}T15:10:00Z`)).days[day].locked).toBeDefined();
  });
  it("waits for the morning load, but not past noon Eastern or for an early game", () => {
    const list = [b("a", 2)];
    const run = (time: string, loaded: string | null, bets = list) =>
      saveTop(null, bets, at(`${day}T${time}:00Z`), loaded).days[day].locked?.keys;
    expect(run("16:05", "2026-12-29")).toBeUndefined();
    expect(run("16:05", day)).toEqual(["a"]);
    expect(run("17:05", null)).toEqual(["a"]);
    expect(run("13:45", null, [b("early", 2, `${day}T15:00:00Z`)])).toEqual(["early"]);
  });
  it("saves nothing when nothing changed", () => {
    const again = saveTop(morning, [b("a", 2), b("b", 2), b("c", 1)], at(`${day}T13:20:00Z`));
    expect(again.days).toEqual(morning.days);
  });
});

describe("the live top three (from January 2, 2027)", () => {
  const day = "2027-01-02";
  const t = (h: string) => at(`${day}T${h}:00Z`);
  const b = (k: string, stars: 1 | 2 | 3, h = "23:30") =>
    bet(k, { stars, when: `${day}T${h}:00Z`, home: k });
  const keys = (f: ReturnType<typeof saveTop>) => f.days[day].bets.map((x) => x.key);
  const early = b("b", 2, "18:00");
  const locked = saveTop(null, [b("a", 3), early, b("c", 2), b("d", 1, "18:00")], t("16:05"));

  it("locks only the bet of the day; a stronger bet takes an open place", () => {
    expect(locked.days[day].locked?.keys).toEqual(["a"]);
    const next = saveTop(locked, [b("a", 3), early, b("c", 2), b("new", 3)], t("17:00"));
    expect(keys(next).slice(0, 3)).toEqual(["a", "new", "b"]);
  });

  it("a bet whose game has started keeps its place, and a started bet can't move up", () => {
    const list = [b("a", 3), early, b("x", 3), b("y", 3), b("d", 1, "18:00")];
    const next = saveTop(locked, list, t("19:00"));
    expect(keys(next).slice(0, 3).sort()).toEqual(["a", "b", "x"]);
    // c and everything still open is gone from its model: c keeps the place instead of d, which has started
    const bare = saveTop(locked, [b("a", 3), early, b("d", 1, "18:00")], t("19:00"));
    expect(keys(bare)).toEqual(["a", "b", "c", "d"]);
  });

  it("never counts more than three a day, whatever comes later", () => {
    let f = locked;
    for (const [h, k] of [
      ["18:30", "n1"],
      ["20:00", "n2"],
      ["21:30", "n3"],
    ])
      f = saveTop(f, [b("a", 3), early, b("c", 2, "19:00"), b(k, 3)], t(h));
    expect(scorecard([f], at("2027-01-03T12:00:00Z"))?.bets).toHaveLength(3);
  });

  it("keeps the old lock on days before", () => {
    const old = (k: string) => bet(k, { stars: 2, when: "2027-01-01T23:30:00Z", home: k });
    const f = saveTop(null, [old("a"), old("b"), old("c")], at("2027-01-01T16:05:00Z"));
    expect(f.days["2027-01-01"].locked?.keys).toHaveLength(3);
  });

  it("says whether the number moved our way", () => {
    const q = (line: number | null, price: number) => ({ at: "", line, price, books: [] });
    const m = (text: string, a: ReturnType<typeof q>, z: ReturnType<typeof q>) =>
      quoteMove(bet("m", { text, seen: a, close: z }));
    expect(m("Under 44.5", q(44.5, -110), q(43.5, -110))).toBe("better");
    expect(m("Over 144.5", q(144.5, -110), q(143, -110))).toBe("worse");
    expect(m("+7", q(7, -110), q(6.5, -110))).toBe("better");
    expect(m("-3", q(-3, -110), q(-4, -110))).toBe("better");
    expect(m("Under 2.5 rebounds", q(2.5, -120), q(2.5, -150))).toBe("better");
    expect(m("ML", q(null, 120), q(null, 120))).toBe("same");
    expect(quoteMove(bet("none"))).toBeNull();
  });
});

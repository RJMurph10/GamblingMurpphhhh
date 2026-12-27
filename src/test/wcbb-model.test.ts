import { describe, expect, it } from "vitest";
import { BEST_TOTAL_EDGE, blendWithMarket, buildMarketRatings, buildRatings, gradeWcbbSeason, HOME_COURT_EFF, predictGame, rowFor, runWcbbModel, SHORT_ML_FROM, shortMlText, shortText } from "@/lib/wcbb/wcbb-model";
import { MISSING_D1, parseEvent, parseOdds } from "@/lib/wcbb/wcbb.server";
import { withOut, type WcbbOutFile } from "@/lib/wcbb/wcbb-out";
import { atsResult, buildWcbbStandings, ouResult, periodLabel, type WcbbGame } from "@/lib/wcbb/wcbb";

const team = (id: string) => ({ id, abbr: id, name: id, short: id, nickname: "", color: "#000000", logo: "", confId: "1" });
const game = (id: string, away: string, home: string, as: number | null, hs: number | null, date: string, extra: Partial<WcbbGame> = {}): WcbbGame => ({
  id,
  date,
  status: as === null ? "scheduled" : "final",
  statusDetail: "",
  period: 2,
  clock: "",
  part: "reg",
  neutral: false,
  conference: false,
  away: { team: team(away), score: as, periods: [] },
  home: { team: team(home), score: hs, periods: [] },
  ...extra,
});

describe("wcbb model", () => {
  it("gives home court only away from neutral sites", () => {
    const r = buildRatings([]);
    const home = predictGame(r, "x1", "x2", false);
    const neutral = predictGame(r, "x1", "x2", true);
    expect(home.margin - neutral.margin).toBeCloseTo((HOME_COURT_EFF * home.possessions) / 100, 5);
    expect(neutral.margin).toBeCloseTo(0, 5);
  });

  it("predicts a finished game only from earlier days", () => {
    const games = [
      game("1", "a", "b", 50, 90, "2026-11-04T00:00Z"),
      game("2", "a", "b", 50, 90, "2026-11-04T01:00Z"),
      game("3", "a", "b", null, null, "2026-11-08T00:00Z"),
    ];
    const rows = runWcbbModel(games);
    const first = rows.find((r) => r.game.id === "1")!;
    const second = rows.find((r) => r.game.id === "2")!;
    // same day: neither sees the other's blowout
    expect(first.pred.margin).toBeCloseTo(second.pred.margin, 5);
    const later = rows.find((r) => r.game.id === "3")!;
    expect(later.pred.margin).toBeGreaterThan(first.pred.margin + 5);
  });

  it("grades spread and total picks against the line", () => {
    const g = game("1", "a", "b", 60, 80, "2026-11-04T00:00Z", { odds: { spread: -5, total: 150, mlHome: -200, mlAway: 170 } });
    expect(atsResult(g)).toBe("home");
    expect(ouResult(g)).toBe("under");
    const grade = gradeWcbbSeason(runWcbbModel([g]));
    expect(grade.games).toBe(1);
    expect(grade.moneyline.wins + grade.moneyline.losses).toBe(1);
  });

  it("builds records and ATS from finished games", () => {
    const g = game("1", "a", "b", 60, 80, "2026-11-04T00:00Z", { conference: true, odds: { spread: -5, total: 150, mlHome: null, mlAway: null } });
    const s = buildWcbbStandings([g], [team("a"), team("b")]);
    expect(s.get("b")?.overall).toEqual({ wins: 1, losses: 0 });
    expect(s.get("b")?.conf).toEqual({ wins: 1, losses: 0 });
    expect(s.get("b")?.ats.wins).toBe(1);
    expect(s.get("a")?.streak).toBe("L1");
  });
});

describe("wcbb ESPN parsing", () => {
  it("reads DraftKings scoreboard odds with the home spread sign", () => {
    const o = parseOdds({
      provider: { name: "DraftKings" },
      details: "NIU -5.5",
      overUnder: 147.5,
      spread: -5.5,
      homeTeamOdds: { favorite: true },
      awayTeamOdds: { favorite: false },
      moneyline: { home: { close: { odds: "-238" } }, away: { close: { odds: "+195" } } },
    });
    expect(o).toMatchObject({ spread: -5.5, total: 147.5, mlHome: -238, mlAway: 195, provider: "DraftKings" });
  });

  it("parses a scheduled neutral-site event", () => {
    const g = parseEvent({
      id: "401",
      date: "2026-11-02T23:00Z",
      season: { type: 2 },
      competitions: [
        {
          neutralSite: true,
          conferenceCompetition: false,
          status: { type: { state: "pre" } },
          competitors: [
            { homeAway: "home", team: { id: "57", abbreviation: "FLA", displayName: "Florida Gators", shortDisplayName: "Florida" }, curatedRank: { current: 3 } },
            { homeAway: "away", team: { id: "2390", abbreviation: "MIA", displayName: "Miami Hurricanes" }, curatedRank: { current: 99 } },
          ],
        },
      ],
    });
    expect(g?.neutral).toBe(true);
    expect(g?.home.rank).toBe(3);
    expect(g?.away.rank).toBeUndefined();
    expect(g?.home.score).toBeNull();
  });
});

describe("wcbb odds listed from the other side", () => {
  // ESPN listed Florida State (the game's away team) as "home" in its odds for FSU @ Florida A&M
  const fsuAtFamu = {
    details: "FSU -28.5",
    overUnder: 158.5,
    spread: -28.5,
    homeTeamOdds: { favorite: true, moneyLine: -20000, team: { id: "52" } },
    awayTeamOdds: { favorite: false, moneyLine: 3500, team: { id: "50" } },
  };
  it("turns the line around to the game's home team", () => {
    expect(parseOdds(fsuAtFamu, { id: "50", abbr: "FAMU" })).toMatchObject({ spread: 28.5, mlHome: 3500, mlAway: -20000, total: 158.5 });
  });
  it("leaves a normally listed line alone", () => {
    expect(parseOdds(fsuAtFamu, { id: "52", abbr: "FSU" })).toMatchObject({ spread: -28.5, mlHome: -20000 });
  });
  it("uses the favorite in the details when there are no team ids", () => {
    const pick = { details: "GONZ -5.5", spread: 5.5, homeTeamOdds: { favorite: false }, awayTeamOdds: { favorite: true } };
    expect(parseOdds(pick, { id: "", abbr: "GONZ" })?.spread).toBe(-5.5);
  });
});

describe("games against non-Division I schools", () => {
  it("count a quarter as much in the ratings and stay out of the record", () => {
    const blowout = game("1", "d3", "a", 40, 100, "2026-11-04T00:00Z", { nonDivisionI: true, odds: { spread: -30, total: 140, mlHome: -5000, mlAway: 2000 } });
    const real = game("2", "d3", "a", 40, 100, "2026-11-04T00:00Z", { odds: { spread: -30, total: 140, mlHome: -5000, mlAway: 2000 } });
    const light = buildRatings([blowout]);
    const full = buildRatings([real]);
    expect((light.off.get("a") as number) < (full.off.get("a") as number)).toBe(true);
    expect(gradeWcbbSeason(runWcbbModel([blowout])).games).toBe(0);
    expect(gradeWcbbSeason(runWcbbModel([real])).games).toBe(1);
  });
});

describe("best bets: totals far from the opener", () => {
  it("are picked against the opening total and graded there", () => {
    const g = game("1", "x1", "x2", 80, 81, "2026-11-04T00:00Z", {
      open: { spread: -2, total: 140 },
      odds: { spread: -2, total: 150, mlHome: -130, mlAway: 110 },
    });
    const pred = { home: 81, away: 79, margin: 2, total: 140 + BEST_TOTAL_EDGE + 1, possessions: 70, homeWinProb: 0.55 };
    const row = rowFor(g, pred);
    expect(row.best).toMatchObject({ pick: "over", line: 140, result: "win" });
    expect(rowFor(g, { ...pred, total: 143 }).best).toBeNull();
    expect(rowFor({ ...g, open: undefined }, pred).best).toBeNull();
  });
});

describe("market blend", () => {
  it("leans toward the closing lines once both teams have games, and no ★ before then", () => {
    // y1 keeps closing as a big favorite with high totals (the market fit needs 50+ lined games)
    const others = ["y2", "y3", "y4", "y5", "y6"];
    const finals = Array.from({ length: 60 }, (_, k) => {
      const opp = others[k % 5];
      const opp2 = others[(k + 1) % 5];
      const date = new Date(Date.parse("2026-10-01T00:00Z") + k * 8 * 3_600_000).toISOString();
      return k % 2
        ? game(`g${k}`, opp, "y1", 60, 80, date, { odds: { spread: -12, total: 160, mlHome: -900, mlAway: 600 } })
        : game(`g${k}`, opp, opp2, 70, 70, date, { odds: { spread: 0, total: 140, mlHome: -110, mlAway: -110 } });
    });
    const mk = buildMarketRatings(finals, Date.parse("2026-10-25T00:00Z"));
    const pred = { home: 70, away: 70, margin: 0, total: 140, possessions: 68, homeWinProb: 0.5 };
    const blended = blendWithMarket(pred, mk, "y1", "y2", true);
    expect(blended.market).toBe(true);
    expect(blended.margin).toBeGreaterThan(0);
    expect(blended.total).toBeGreaterThan(140);
    const none = blendWithMarket(pred, mk, "y1", "z9", true);
    expect(none.market).toBe(false);
    expect(none.total).toBe(140);
    const g = game("9", "z9", "y1", 80, 81, "2026-11-07T00:00Z", { open: { spread: -2, total: 120 } });
    expect(rowFor(g, none).best).toBeNull();
  });
});

describe("women's games", () => {
  it("label quarters and overtimes", () => {
    expect(periodLabel(0)).toBe("1st");
    expect(periodLabel(3)).toBe("4th");
    expect(periodLabel(4)).toBe("OT");
  });
  it("grade total picks at the opening total", () => {
    const g = game("1", "x1", "x2", 70, 71, "2026-12-04T00:00Z", {
      open: { spread: -2, total: 138 },
      odds: { spread: -2, total: 144, mlHome: -130, mlAway: 110 },
    });
    const pred = { home: 71, away: 70, margin: 1, total: 141, possessions: 70, homeWinProb: 0.53 };
    expect(rowFor(g, pred).total).toMatchObject({ pick: "over", line: 138, result: "win" });
    expect(rowFor({ ...g, open: undefined }, pred).total).toMatchObject({ pick: "under", line: 144, result: "win" });
  });
});

describe("short-handed ★ and tournament unders", () => {
  const odds = { spread: -4.5, total: 130, mlHome: null, mlAway: null };
  const file = (min: number): WcbbOutFile => ({
    season: "2026-27",
    updated: "",
    games: { "1": { a: 0, b: 10 } },
    teams: { a: { last: "1", min: 0, players: [] }, b: { last: "1", min, players: [["B One", 30]] } },
  });
  const final = game("1", "a", "b", 60, 70, "2026-12-20T00:00Z", { odds });
  const next = game("2", "a", "b", null, null, "2026-12-28T00:00Z", { odds });
  const pick = (g: WcbbGame) => rowFor(g, predictGame(buildRatings([]), "a", "b", g.neutral));

  it("bets against the team missing 35+ more minutes, only from its newest game", () => {
    const [, g] = withOut([final, next], file(50));
    expect(g.out).toEqual({ away: 0, home: 50 });
    const r = pick(g);
    expect(r.short).toMatchObject({ pick: "away", minutes: 50, result: null, stars: 3 });
    // no pick on a spread over 14, or when the ratings are 4+ points the other way
    const big = { ...g, odds: { ...odds, spread: -14.5 } };
    expect(pick(big).short).toBeNull();
    const pred = predictGame(buildRatings([]), "a", "b", false);
    expect(rowFor(g, { ...pred, ratings: 7 }).short?.stars).toBe(1);
    expect(rowFor(g, { ...pred, ratings: 9 }).short).toBeNull();
    expect(shortText(r)).toBe("a +4.5");
    expect(pick(withOut([final, next], file(30))[1]).short).toBeNull();
    // b has played since the file was made: no pick on old news
    const newer = game("3", "c", "b", 50, 60, "2026-12-26T00:00Z");
    expect(withOut([final, newer, next], file(50))[2].out).toBeUndefined();
  });

  it("takes the moneyline too at -250 to +150, when the ratings agree", () => {
    const priced = (g: WcbbGame, away = 145) => ({ ...g, odds: { ...odds, mlHome: -165, mlAway: away } }) as WcbbGame;
    const [, g] = withOut([final, next], file(50));
    const r = pick(priced(g));
    expect(r.shortMl).toMatchObject({ pick: "away", price: 145, result: null, stars: 2, backtest: false });
    expect(shortMlText(r)).toBe("a ML (+145)");
    expect(shortMlText(pick(priced(g, -140)))).toBe("a ML (−140)");
    expect(pick(priced(g, 155)).shortMl).toBeNull(); // longer underdogs lose more than they win
    expect(pick(priced(g, -260)).shortMl).toBeNull();
    expect(pick(g).shortMl).toBeNull(); // no price
    const pred = predictGame(buildRatings([]), "a", "b", false);
    expect(rowFor(priced(g), { ...pred, ratings: 7 }).shortMl).toBeNull(); // the ratings lean the other way
    // graded at its price from the day it was added; earlier games are backtests and stay out of the record
    const done = (date: string) => pick(priced({ ...g, date, status: "final", home: { ...g.home, score: 60 }, away: { ...g.away, score: 70 } } as WcbbGame));
    const now = done(`${SHORT_ML_FROM}T23:00Z`);
    expect(now.shortMl).toMatchObject({ result: "win", units: 1.45, backtest: false });
    const old = done("2026-12-21T00:00Z");
    expect(old.shortMl?.backtest).toBe(true);
    expect(gradeWcbbSeason([now]).best.units - gradeWcbbSeason([old]).best.units).toBeCloseTo(1.45);
  });

  it("grades a finished game on what was missing before it", () => {
    const [g] = withOut([final], { ...file(0), games: { "1": { a: 0, b: 60 } } });
    expect(pick(g).short?.result).toBe("loss"); // b won by 10, laying 4.5
    expect(gradeWcbbSeason([pick(g)]).best.losses).toBeGreaterThan(0);
  });

  it("takes the under in March conference tournament games at neutral sites", () => {
    const g = { ...next, date: "2027-03-08T18:00Z", neutral: true, conference: true };
    expect(pick(g).best).toMatchObject({ pick: "under", line: 130, rule: "tourney" });
    const p = predictGame(buildRatings([]), "a", "b", true);
    expect(rowFor(g, { ...p, total: 125 }).best?.stars).toBe(3);
    expect(rowFor(g, { ...p, total: 132 }).best?.stars).toBe(1);
    expect(pick({ ...g, conference: false }).best).toBeNull();
    expect(pick({ ...g, date: "2027-02-08T18:00Z" }).best).toBeNull();
  });

  it("counts the conferences ESPN's list leaves out as Division I", () => {
    expect(MISSING_D1.map((c) => c.short)).toEqual(expect.arrayContaining(["SWAC", "WCC", "Sun Belt", "SoCon"]));
  });
});

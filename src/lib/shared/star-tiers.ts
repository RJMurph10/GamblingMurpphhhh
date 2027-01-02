/**
 * How many stars every rule gets, worked out from its record. Stars show strength only: every bet is 1 unit.
 *
 *   Every star needs a winning record as well as a profit (owner, December 26, 2026).
 *   ★    up in all but one of the last five seasons (at least three)
 *   ★★   up in every one of them
 *   ★★★  ★★, plus 100+ bets on record, a 10%+ return, a range of results (95%) that stays above break-even, and a
 *        profit on 50+ bets the rule had never seen when it was chosen
 *
 * A tracked rule becomes a ★ when it has the seasons and a profit on 50+ bets it hadn't seen (LIVE_BETS).
 * Records: December 26, 2026, one unit a bet, saved prices for props and -110 for most spreads and totals.
 * Research: research/roi/star_tiers.md. Regrade there, then change the numbers here; nothing else sets a tier.
 */
export type StarCount = 0 | 1 | 2 | 3;

export interface TierRule {
  league: string;
  name: string;
  /** Over the last five seasons (or since the lines or the rule began). */
  won: number;
  lost: number;
  units: number;
  /** Winning seasons, of the seasons counted. */
  up: number;
  of: number;
  /** Bets the rule hadn't seen when it was chosen, and the profit on them (the whole rule's, for a slice of one). */
  unseen?: [bets: number, units: number];
  /** The whole record, for a rule graded further back than five seasons: what ★★★ judges volume and luck on. */
  full?: { won: number; lost: number; units: number; since: number };
  /** Being tracked: no stars until it passes on unseen bets. */
  tracked?: true;
  /** Never above this, and why. */
  cap?: [stars: 1 | 2, why: string];
  /** A ★ even though the seasons above fall short, and why. */
  keep?: string;
  /** Shown under the rule on the stars page. */
  note?: string;
  /** What else a tracked rule needs besides more bets. It can't become a ★ by itself while this is set. */
  needs?: string;
}

export const LIVE_BETS = 50;
export const TOP_BETS = 100;
export const TOP_RETURN = 0.1;

export const TIER_RULES = {
  // NFL
  "nfl-wind-strong": {
    league: "NFL",
    name: "Under in 15+ mph wind, week 9 on",
    // playoffs included (23-9 since 1999, 4-1 since 2022)
    won: 38,
    lost: 18,
    units: 16.5,
    up: 5,
    of: 5,
    unseen: [289, 35.5],
    full: { won: 276, lost: 176, units: 74.5, since: 1999 },
  },
  "nfl-wind": {
    league: "NFL",
    name: "Other unders in 10+ mph wind",
    won: 136,
    lost: 108,
    units: 15.6,
    up: 3,
    of: 5,
    keep: "Part of the 10+ mph rule, which is up in 4 of 5 seasons",
  },
  "nfl-underdog": {
    league: "NFL",
    name: "Home underdog getting 7+",
    won: 58,
    lost: 35,
    units: 17.8,
    up: 5,
    of: 5,
  },
  "nfl-bounce": {
    league: "NFL",
    name: "Road team off a 29+ point loss",
    // 28+ until January 1, 2027 (19-14, up in 2 of 5): losses of exactly 28 went 26-31 since 1999
    won: 15,
    lost: 9,
    units: 4.6,
    up: 4,
    of: 5,
    full: { won: 94, lost: 64, units: 21.5, since: 1999 },
    note: "The 29 was picked after seeing every season",
  },
  "nfl-linc": {
    league: "NFL",
    name: "Calm night at the Linc, over",
    won: 5,
    lost: 4,
    units: 0.5,
    up: 2,
    of: 4,
    keep: "31-13 since 2003 at the closing total, up in 14 seasons and down in 5; only about two games a season",
  },
  "nfl-rest": {
    league: "NFL",
    name: "Week 18 resting quarterback, over",
    won: 1,
    lost: 1,
    units: -0.1,
    up: 1,
    of: 2,
    keep: "31-11 since 1999, 69%+ in every era; only about two games a season",
  },
  "nfl-qb-over": {
    league: "NFL",
    name: "QB passing yards over, projected 12%+ above the line",
    // at the last line before kickoff (December 28, 2026); 81-34, +28.1u at the opener
    won: 77,
    lost: 39,
    units: 20.5,
    up: 3,
    of: 3,
    unseen: [78, 0.4],
    cap: [2, "The season it wasn't built on only broke even at the last line before kickoff"],
  },
  "nfl-weather-wr": {
    league: "NFL",
    name: "Big-play receiver under in bad weather",
    // corrected December 28, 2026: 2025 had been graded on the wrong lines (27-8; really 16-14)
    won: 71,
    lost: 39,
    units: 24.8,
    up: 2,
    of: 3,
    unseen: [22, 0.6],
  },
  "nfl-weather-qb": {
    league: "NFL",
    name: "Quarterback under in 15+ mph wind",
    won: 59,
    lost: 33,
    units: 18.6,
    up: 3,
    of: 3,
    unseen: [21, 3.4],
    tracked: true,
  },
  "nfl-rush": {
    league: "NFL",
    name: "Rushing under, 35.5 to 49.5 line",
    won: 116,
    lost: 87,
    units: 31.9,
    up: 3,
    of: 3,
    unseen: [38, 5.8],
    tracked: true,
  },
  "nfl-next-man": {
    league: "NFL",
    name: "Next man up receiving under",
    won: 49,
    lost: 30,
    units: 12.6,
    up: 3,
    of: 3,
    unseen: [14, 4.9],
    tracked: true,
    needs: "a full regrade: the 2012 to 2023 seasons disagree",
  },
  "lead-qb-carries": {
    league: "NFL",
    name: "Road QB carries under, line no higher than his average",
    won: 85,
    lost: 33,
    units: 43.4,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-qb-carries-other": {
    league: "NFL",
    name: "Other road QB carries unders",
    won: 52,
    lost: 35,
    units: 4.8,
    up: 2,
    of: 3,
    tracked: true,
  },
  "lead-playoff-qb-carries": {
    league: "NFL",
    name: "Playoffs: running QB carries over",
    won: 8,
    lost: 6,
    units: 1.7,
    up: 1,
    of: 2,
    tracked: true,
  },
  "lead-playoff-top-wr": {
    league: "NFL",
    name: "Playoffs: top receiver on a 6+ underdog, receiving yards over",
    // real lines: the 2024 playoffs only (42-14 since 1999 against lines we estimated)
    won: 4,
    lost: 0,
    units: 3.2,
    up: 1,
    of: 1,
    tracked: true,
  },
  "lead-first-back": {
    league: "NFL",
    name: "First game back, receptions under, -130 or better",
    won: 57,
    lost: 29,
    units: 32.8,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-big-back": {
    league: "NFL",
    name: "Big back vs a light front, rushing under",
    won: 53,
    lost: 30,
    units: 15.9,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-west-early": {
    league: "NFL",
    name: "West team, early road game, rushing under",
    won: 74,
    lost: 49,
    units: 17.3,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-after-100": {
    league: "NFL",
    name: "100+ yards last game, receptions under",
    won: 147,
    lost: 91,
    units: 31.8,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-running-qb": {
    league: "NFL",
    name: "Road running QB, rushing under",
    won: 53,
    lost: 25,
    units: 18.2,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-running-qb-other": {
    league: "NFL",
    name: "Home running QB, rushing under",
    won: 44,
    lost: 34,
    units: 1.2,
    up: 2,
    of: 3,
    tracked: true,
  },
  "lead-tackles": {
    league: "NFL",
    name: "Tackles + assists under",
    won: 122,
    lost: 76,
    units: 23.6,
    up: 2,
    of: 3,
    tracked: true,
  },
  "lead-solo-tackles": {
    league: "NFL",
    name: "Solo tackles under, line above his usual line",
    // at one book's own prices: 2025 124-56, +43.6u; DraftKings since Nov 15, 2026 69-53, -2.2u. September to
    // mid-November 2026 is left out: those lines are averaged across books
    won: 193,
    lost: 109,
    units: 41.4,
    up: 1,
    of: 2,
    tracked: true,
  },
  "lead-line-out": {
    league: "NFL",
    name: "O-line starter out, running back under",
    won: 164,
    lost: 107,
    units: 34.1,
    up: 3,
    of: 3,
    tracked: true,
  },
  "lead-dog-kicker": {
    league: "NFL",
    name: "3+ underdog's kicker, field goals over, -130 or better",
    won: 179,
    lost: 138,
    units: 43.8,
    up: 3,
    of: 3,
    tracked: true,
  },
  // College football
  "cfb-early": {
    league: "College football",
    name: "Early-season unders",
    won: 263,
    lost: 204,
    units: 35.1,
    up: 4,
    of: 5,
    unseen: [84, -1.9],
  },
  "cfb-rivalry": {
    league: "College football",
    name: "Road team in a rivalry game",
    won: 135,
    lost: 104,
    units: 18.8,
    up: 5,
    of: 5,
    unseen: [45, 0.8],
  },
  "cfb-bounce": {
    league: "College football",
    name: "Road bounce-back",
    won: 169,
    lost: 121,
    units: 32.6,
    up: 4,
    of: 5,
    unseen: [290, 32.6],
  },
  "cfb-open-total": {
    league: "College football",
    name: "Total 4+ off the opener",
    won: 410,
    lost: 302,
    units: 70.7,
    up: 5,
    of: 5,
    unseen: [126, 7.6],
  },
  "cfb-academy": {
    league: "College football",
    name: "Service academy unders",
    won: 10,
    lost: 5,
    units: 4,
    up: 4,
    of: 5,
  },
  "cfb-travel": {
    league: "College football",
    name: "Cross-country trips",
    won: 35,
    lost: 14,
    units: 17.9,
    up: 5,
    of: 5,
    unseen: [11, 0.5],
  },
  "cfb-heisman": {
    league: "College football",
    name: "Heisman contender's last game",
    won: 31,
    lost: 3,
    units: 25.2,
    up: 3,
    of: 3,
    unseen: [10, 9.1],
  },
  "cfb-big-half": {
    league: "College football",
    name: "Favorite of 35+, 1st-half spread",
    won: 122,
    lost: 70,
    units: 38.8,
    up: 3,
    of: 3,
    cap: [1, "2022 and 2023 have no saved lines, and 2023 lost a little with estimated ones"],
  },
  "cfb-big-team": {
    league: "College football",
    name: "Favorite of 35+, team total over",
    won: 101,
    lost: 64,
    units: 23.2,
    up: 3,
    of: 3,
    cap: [1, "2022 and 2023 have no saved lines, and 2023 lost a little with estimated ones"],
  },
  // part of the rule above, so its bets are in both records
  "cfb-big-team-low": {
    league: "College football",
    name: "Favorite of 35+, team total over 46 or lower",
    won: 28,
    lost: 11,
    units: 13.1,
    up: 3,
    of: 3,
    cap: [1, "39 bets, and with estimated lines it lost in 2022"],
  },
  "cfb-snow-wind": {
    league: "College football",
    name: "Snow + wind unders",
    won: 8,
    lost: 4,
    units: 3.3,
    up: 0,
    of: 0,
    cap: [1, "1 or 2 games a season"],
    keep: "Too few games to judge by season",
  },
  "cfb-bowl-cold": {
    league: "College football",
    name: "Bowl: warm team at a cold site",
    won: 22,
    lost: 3,
    units: 17,
    up: 0,
    of: 0,
    unseen: [3, 0.8],
    cap: [1, "About 3 games a season"],
    keep: "Too few games to judge by season",
  },
  "cfb-bowl-title-loser": {
    league: "College football",
    name: "Bowl: fade a title-game loser",
    won: 12,
    lost: 3,
    units: 7.9,
    up: 0,
    of: 0,
    unseen: [2, -0.1],
    cap: [1, "About 2 games a season"],
    keep: "Too few games to judge by season",
  },
  "cfb-prop-pass": {
    league: "College football",
    name: "Quarterback props under, average 20%+ below the line",
    won: 212,
    lost: 95,
    units: 71.3,
    up: 3,
    of: 3,
    unseen: [162, 47.9],
    tracked: true,
    note: "2024 and 2025 had no prices, so they count at a harsh −150",
  },
  "cfb-prop-sure": {
    league: "College football",
    name: "Quarterback unders the rule likes and the projection model gives a 70%+ chance",
    won: 48,
    lost: 9,
    units: 32.6,
    up: 3,
    of: 3,
    note: "Regular season backtest, 2024 and 2025 at an assumed −114. Part of the quarterback rule. These picks show the rule's stars and rank first",
  },
  "cfb-prop-rec": {
    league: "College football",
    name: "Receiver props under, average 20%+ below the line",
    won: 345,
    lost: 246,
    units: 50.3,
    up: 3,
    of: 3,
    unseen: [340, 19.7],
    tracked: true,
    cap: [2, "2024 and 2025 were graded at an assumed price"],
  },
  // NBA
  "nba-total": {
    league: "NBA",
    name: "Total 8+ off the opener",
    won: 298,
    lost: 256,
    units: 14.9,
    up: 3,
    of: 4,
    note: "At a number 3 points worse than the opener, about what we got. At the opener itself: 330-224, +76.0u. From 2027-28 it sits out each season's first ten days",
  },
  "nba-prop-strong": {
    league: "NBA",
    name: "Rebound and block unders, edge 3+",
    won: 829,
    lost: 605,
    units: 112,
    up: 4,
    of: 4,
    unseen: [198, 19.2],
    note: "At the last line before the game. Skips players whose last three games ran 4+ minutes under their usual (from December 29, 2026)",
  },
  "nba-prop": {
    league: "NBA",
    name: "Rebound and block unders, edge 1 to 3",
    won: 2048,
    lost: 1521,
    units: 256,
    up: 4,
    of: 4,
    unseen: [169, 6.6],
    note: "At the last line before the game. Skips players whose last three games ran 4+ minutes under their usual (from December 29, 2026)",
  },
  "nba-prop-ast": {
    league: "NBA",
    name: "Assist unders, edge 3+",
    won: 575,
    lost: 433,
    units: 62.4,
    up: 3,
    of: 4,
    tracked: true,
    note: "At the last line before the game. Most of the profit is 2023-24 and this season is about even, so it has to win on new picks first",
  },
  "nba-prop-ra": {
    league: "NBA",
    name: "Rebounds + assists unders, edge 1+",
    // openers of 2024-25 and 2026-27, minutes-down players left out
    won: 997,
    lost: 746,
    units: 124.1,
    up: 2,
    of: 2,
    tracked: true,
    needs: "a third season and a profit at the last line",
    note: "Only early: +7.1% at the opener, +1.1% at the last line before the game",
  },
  "nba-reb-strong": {
    league: "NBA",
    name: "Rebound unders, line 4.5 or 5.5, or projected 30%+ below it",
    won: 1482,
    lost: 1021,
    units: 215.2,
    up: 4,
    of: 5,
    note: "At the last line before the game. Skips players whose last three games ran 4+ minutes under their usual (from December 29, 2026)",
  },
  // the same bets as the model's and the strong rule's, counted where the two meet: it only ranks picks
  "nba-reb-both": {
    league: "NBA",
    name: "Rebound unders the model and the strong rule both like",
    won: 1124,
    lost: 762,
    units: 180.3,
    up: 4,
    of: 5,
    note: "At the last line before the game. These picks show the model's stars and rank ahead of its others",
  },
  "nba-reb": {
    league: "NBA",
    name: "Other rebound unders",
    won: 1139,
    lost: 1033,
    units: -43.4,
    up: 2,
    of: 5,
    tracked: true,
    needs: "a profit at lines that could be bet",
    note: "Lost its star on December 28, 2026: it loses at the last line before the game. Its picks up to that day keep theirs",
  },
  "lead-b2b-blocks": {
    league: "NBA",
    name: "Blocks under on a back-to-back, line 1.5+ or plus money",
    won: 460,
    lost: 417,
    units: 71.5,
    up: 5,
    of: 5,
    unseen: [51, 14.3],
    tracked: true,
    note: "At the last line before the game, from books whose saved lines check out (December 28, 2026)",
  },
  "lead-long-absence": {
    league: "NBA",
    name: "First game back after missing 6+, rebounds under, road",
    won: 72,
    lost: 38,
    units: 28.2,
    up: 4,
    of: 5,
    tracked: true,
  },
  "lead-long-absence-other": {
    league: "NBA",
    name: "First game back after missing 6+, rebounds under, home",
    won: 85,
    lost: 74,
    units: 1.9,
    up: 3,
    of: 5,
    tracked: true,
  },
  "lead-line-jump": {
    league: "NBA",
    name: "Rebounds + assists under after a line jump",
    won: 1168,
    lost: 837,
    units: 135.7,
    up: 2,
    of: 2,
    tracked: true,
    needs: "a third season of lines",
  },
  // NHL
  "nhl-blocks": {
    league: "NHL",
    name: "Blocked shots unders",
    won: 841,
    lost: 589,
    units: 59.1,
    up: 3,
    of: 3,
    unseen: [277, 7],
    tracked: true,
    note: "At the last line before the game",
  },
  // both from the shot-quality model (research/nhl/shot_quality), at the opening number, teams 10+ games in
  "nhl-both": {
    league: "NHL",
    name: "Moneyline both models like by 5+ points",
    won: 408,
    lost: 273,
    units: 110.5,
    up: 5,
    of: 5,
    full: { won: 878, lost: 699, units: 224.7, since: 2014 },
    unseen: [28, -2.2],
    tracked: true,
    note: "Backtest at the opener: seasons with saved opening lines. About +9% at the close. The 5 points were picked after seeing these seasons; 15-13, -2.2u on six weeks of new games",
  },
  "nhl-total": {
    league: "NHL",
    name: "Total worth 5%+ to the shot model",
    won: 362,
    lost: 215,
    units: 107.2,
    up: 4,
    of: 4,
    unseen: [71, 22.3],
    tracked: true,
    cap: [1, "no live picks yet: the record is a replay at saved opening lines"],
    note: "Backtest at the opener, 2023-24 on, including 49-22 on six weeks of games it had never seen: that earned the star. Bet it early",
  },
  "nhl-saves": {
    league: "NHL",
    name: "Goalie saves unders",
    won: 488,
    lost: 352,
    units: 79.7,
    up: 4,
    of: 4,
    unseen: [0, 0],
    tracked: true,
    note: "Backtest at the saved line. Bet it early: the few with a last line lost there",
  },
  "nhl-rest": {
    league: "NHL",
    name: "Rested home team vs a team on a back-to-back, moneyline",
    won: 523,
    lost: 338,
    units: 29.8,
    up: 4,
    of: 5,
    tracked: true,
    cap: [1, "+3.1% at the opener since 2011-12, and only +1.2% at the close"],
    note: "Opening prices, except 2022-23 (closing). Bet it early",
  },
  "nhl-shots": {
    league: "NHL",
    name: "Shots on goal unders",
    won: 290,
    lost: 222,
    units: 58.4,
    up: 2,
    of: 2,
    unseen: [211, 31],
    tracked: true,
    needs: "a third season of lines",
  },
  // Men's college basketball
  "cbb-total-strong": {
    league: "Men's college",
    name: "Total 6+ off in a conference game, 10+ off, or a 10.5 to 20 spread",
    // at a number half a point worse than the opener, as picks went out; 410-237, +135.8u at the opener
    won: 385,
    lost: 238,
    units: 112,
    up: 4,
    of: 4,
    unseen: [357, 84],
    cap: [
      2,
      "All of its profit is in getting the number early: 404-382, −1.9% at the last line before the game",
    ],
    note: "Pass once the line is 2+ points past our number: from there it lost in all three past seasons",
  },
  "cbb-spread-strong": {
    league: "Men's college",
    name: "Spread 6+ off, line 20 or less",
    won: 90,
    lost: 37,
    units: 44.8,
    up: 4,
    of: 4,
    unseen: [286, 30.9],
  },
  "cbb-spread": {
    league: "Men's college",
    name: "Other spreads",
    won: 447,
    lost: 337,
    units: 69.4,
    up: 4,
    of: 4,
    unseen: [286, 30.9],
  },
  // Women's college basketball
  "wcbb-total": {
    league: "Women's college",
    name: "Total 4+ off the opener",
    won: 578,
    lost: 403,
    units: 122.5,
    up: 4,
    of: 4,
    unseen: [94, 9.1],
  },
  "wcbb-short-strong": {
    league: "Women's college",
    name: "Short-handed opponent, ratings agree",
    won: 180,
    lost: 84,
    units: 70,
    up: 5,
    of: 5,
    unseen: [265, 49],
  },
  "wcbb-short": {
    league: "Women's college",
    name: "Other short-handed opponents",
    won: 136,
    lost: 102,
    units: 14.7,
    up: 4,
    of: 5,
    unseen: [265, 49],
  },
  "wcbb-short-ml": {
    league: "Women's college",
    name: "Short-handed opponent, ratings agree, moneyline -250 to +150",
    won: 86,
    lost: 36,
    units: 39.8,
    up: 5,
    of: 5,
    note: "2021-22 to 2025-26. No bets yet this season",
  },
  "wcbb-tourney-strong": {
    league: "Women's college",
    name: "Conference tournament under, model agrees",
    won: 245,
    lost: 150,
    units: 66.6,
    up: 5,
    of: 5,
    unseen: [459, 49.6],
  },
  "wcbb-tourney": {
    league: "Women's college",
    name: "Other conference tournament unders",
    won: 277,
    lost: 215,
    units: 31.5,
    up: 4,
    of: 5,
    unseen: [459, 49.6],
  },
  // Lacrosse
  "clax-home-dog": {
    league: "College lacrosse",
    name: "Home underdog against the spread",
    won: 544,
    lost: 346,
    units: 116.6,
    up: 4,
    of: 4,
    unseen: [453, 57.3],
  },
  "clax-stack": {
    league: "College lacrosse",
    name: "Under when two signals agree",
    won: 168,
    lost: 82,
    units: 63.6,
    up: 4,
    of: 4,
  },
  "clax-altitude": {
    league: "College lacrosse",
    name: "Over at altitude",
    won: 43,
    lost: 15,
    units: 22.4,
    up: 4,
    of: 4,
  },
  "clax-model": {
    league: "College lacrosse",
    name: "Total 1.5+ goals off the line",
    won: 35,
    lost: 19,
    units: 11.3,
    up: 2,
    of: 3,
    note: "Graded with earlier seasons only since December 31, 2026, so it starts in 2024",
  },
  "pll-home-dog": {
    league: "PLL",
    name: "Home underdog moneyline",
    won: 23,
    lost: 9,
    units: 19.4,
    up: 4,
    of: 4,
  },
  "pll-faceoff": {
    league: "PLL",
    name: "Faceoff edge",
    won: 20,
    lost: 5,
    units: 13.3,
    up: 3,
    of: 3,
  },
  "pll-hot": {
    league: "PLL",
    name: "Over in 85°F+ heat",
    won: 19,
    lost: 11,
    units: 5.8,
    up: 4,
    of: 4,
  },
  "pll-faceoff-under": {
    league: "PLL",
    name: "Under with a big faceoff gap",
    won: 18,
    lost: 6,
    units: 9.8,
    up: 3,
    of: 3,
    cap: [1, "24 bets, and it was moved ahead of the model after seeing these seasons"],
  },
  "pll-altitude": {
    league: "PLL",
    name: "Under in Denver or Salt Lake City",
    won: 13,
    lost: 4,
    units: 7.4,
    up: 4,
    of: 4,
    cap: [1, "17 bets, and it was moved ahead of the model after seeing these seasons"],
  },
  "pll-model": {
    league: "PLL",
    name: "Total 1+ goal off the line",
    won: 9,
    lost: 12,
    units: -4.1,
    up: 0,
    of: 3,
    tracked: true,
    note: "Graded with earlier seasons only since December 31, 2026. It was 36-21 when it learned from later seasons too",
  },
  "pll-playoff": {
    league: "PLL",
    name: "Playoff favorite",
    won: 10,
    lost: 5,
    units: 1.9,
    up: 3,
    of: 4,
  },
  // Out of season
  "wnba-total": {
    league: "WNBA",
    name: "Total 1.5+ off the opener",
    won: 295,
    lost: 202,
    units: 66.2,
    up: 3,
    of: 3,
    note: "Off season. New totals model from December 28, 2026, graded at the opener: bet it early. At the last line it was about +4%. The 1.5 points were picked after seeing these seasons",
  },
  "mlb-under": {
    league: "MLB",
    name: "Totals model under worth 2%+, by day or when both models agree",
    // new rule December 28, 2026 (research/mlb/both_models); the run projection alone was 984-874, +8.3u
    won: 733,
    lost: 524,
    units: 141.6,
    up: 5,
    of: 5,
    full: { won: 878, lost: 597, units: 200.1, since: 2021 },
    cap: [
      1,
      "The backtest used recorded weather, not forecasts, and the night split was picked afterwards",
    ],
    note: "Off season. Picks start ten days into the season, at the opener. If the total has already dropped half a run, pass",
  },
  "wnba-reb": {
    league: "WNBA",
    name: "Rebound and rebounds + assists unders",
    won: 332,
    lost: 247,
    units: 35.4,
    up: 2,
    of: 3,
    unseen: [579, 35.4],
    note: "Off season. Picks start in May. At the last line before the game; 2025 broke even",
  },
  "wnba-streak": {
    league: "WNBA",
    name: "Team on a 6+ game losing streak, against the spread",
    won: 66,
    lost: 43,
    units: 17,
    up: 5,
    of: 5,
    unseen: [118, 12.8],
    full: { won: 104, lost: 68, units: 26.5, since: 2018 },
    note: "Off season. Picks start in May. Graded at the closing spread: +6.9% at the opener",
  },
  "nll-road-dog": {
    league: "NLL",
    name: "Road underdog, against the spread",
    // 2022-23 to January 1, 2027, at the saved price or -125 (the average of the real ones)
    won: 126,
    lost: 83,
    units: 18,
    up: 5,
    of: 5,
    unseen: [94, 5],
    tracked: true,
    needs: "more games: 21 past ones added January 1 went 9-12",
  },
  "lead-good-pen": {
    league: "MLB",
    name: "Day game with a good bullpen behind him: starter's earned runs under",
    // graded on complete box scores with the live job's own bullpen grade (research/mlb/pitching)
    won: 397,
    lost: 264,
    units: 99.4,
    up: 3,
    of: 3,
    cap: [1, "Found in a scan of thousands of rules: more waits for 50 new bets in profit"],
    note: "Off season. Picks start on Opening Day. -150 or better, and not a new starter. +14.7% at the last line too; the pattern goes back to 2011, the prop lines only to 2024",
  },
  "mlb-new-starter": {
    league: "MLB",
    name: "New home starter, day game after a night game, total 8.5+: under",
    won: 157,
    lost: 104,
    units: 37.1,
    up: 4,
    of: 5,
    full: { won: 442, lost: 310, units: 90, since: 2011 },
    cap: [1, "Found in a scan of thousands of rules: more waits for 50 new bets in profit"],
    note: "Off season. Picks start on Opening Day, at the opener. 10 or fewer career starts; seasons before 2021 are at the closing total",
  },
  "mlb-wrigley": {
    league: "MLB",
    name: "Wind blowing in 5+ mph at Wrigley, June on: under",
    won: 53,
    lost: 30,
    units: 17.7,
    up: 5,
    of: 5,
    full: { won: 154, lost: 103, units: 36.2, since: 2011 },
    cap: [
      1,
      "The backtest used the recorded wind, not a forecast, and it's about 17 bets a season",
    ],
    note: "Off season. Picks start in June",
  },
  // Exhibition games (research/preseason): backtests at closing lines, no live picks yet
  "nfl-preseason-dog": {
    league: "NFL",
    name: "Preseason underdog of +3 or less, before the final preseason game",
    won: 54,
    lost: 21,
    units: 28.5,
    up: 5,
    of: 5,
    unseen: [77, 14.5],
    full: { won: 102, lost: 50, units: 43, since: 2018 },
    note: "Off season. Backtest only so far",
  },
  "mlb-spring-under": {
    league: "MLB",
    name: "Spring training under in Arizona, March on",
    // spring 2026 at real lines and prices from December 29, 2026 (it was an assumed -110)
    won: 306,
    lost: 227,
    units: 53.7,
    up: 5,
    of: 5,
    unseen: [338, 33.3],
    full: { won: 383, lost: 275, units: 76.7, since: 2020 },
    note: "Off season. Backtest only so far. Just over the 10% ★★★ needs, and 2026 was its thinnest spring: 63-52, +4%",
  },
  "nhl-preseason-under": {
    league: "NHL",
    name: "Preseason under 6.5",
    won: 83,
    lost: 49,
    units: 21,
    up: 4,
    of: 5,
    unseen: [14, -1.4],
    note: "Off season. Backtest only so far. 2026, its only new season, went 7-7",
  },
  "nba-summer-dog": {
    league: "NBA",
    name: "Summer League underdog, +3 to +6.5",
    won: 138,
    lost: 99,
    units: 24.4,
    up: 4,
    of: 5,
    unseen: [38, 0.2],
    note: "Off season. Backtest only so far. The spread range was picked after seeing the results, and 38 games added later went 20-18",
  },
} satisfies Record<string, TierRule>;

export type TierRuleId = keyof typeof TIER_RULES;

export interface TierRecord {
  won: number;
  lost: number;
  units: number;
  up: number;
  of: number;
}

export const returnOf = (r: Pick<TierRecord, "won" | "lost" | "units">) =>
  r.won + r.lost ? r.units / (r.won + r.lost) : 0;

/** True when the 95% range of the return stays above break-even. */
export function clearOfLuck(r: Pick<TierRecord, "won" | "lost" | "units">): boolean {
  const n = r.won + r.lost;
  if (!r.won || !r.lost) return n >= TOP_BETS && r.units > 0;
  const win = (r.units + r.lost) / r.won;
  const mean = r.units / n;
  const variance = (r.won * win * win + r.lost) / n - mean * mean;
  return mean - 1.96 * Math.sqrt(variance / n) > 0;
}

/** Stars from the seasons alone: 0 (falls short), 1 (all but one up) or 2 (every one up). */
export function seasonStars(r: TierRecord): 0 | 1 | 2 {
  if (r.of < 3 || r.units <= 0 || r.won <= r.lost || r.up < r.of - 1) return 0;
  return r.up === r.of ? 2 : 1;
}

/** The extra star on top of ★★: the return has to be there in the last five seasons and in the whole record. */
export function isTop(r: TierRecord & Pick<TierRule, "full">): boolean {
  const all = r.full ?? r;
  return (
    seasonStars(r) === 2 &&
    all.won + all.lost >= TOP_BETS &&
    returnOf(r) >= TOP_RETURN &&
    returnOf(all) >= TOP_RETURN &&
    clearOfLuck(all)
  );
}

const passedUnseen = (u: TierRule["unseen"]) => !!u && u[0] >= LIVE_BETS && u[1] > 0;

/** A rule's stars from its record. 0 = still tracked. */
export function starsFrom(r: TierRule): StarCount {
  if (r.tracked && (r.needs || !passedUnseen(r.unseen))) return 0;
  const base = seasonStars(r);
  if (!base) return r.keep ? 1 : 0;
  const stars: StarCount = isTop(r) && passedUnseen(r.unseen) ? 3 : base;
  return r.cap && stars > r.cap[0] ? r.cap[0] : stars;
}

const STARS = Object.fromEntries(
  Object.entries(TIER_RULES).map(([id, r]) => [id, starsFrom(r)]),
) as Record<TierRuleId, StarCount>;

/* ---------- Stars lost on live results (scripts/review/review.mjs keeps the records) ---------- */

/** [wins, losses, units] on picks made live, by rule. */
export type LiveRecords = Partial<Record<string, [won: number, lost: number, units: number]>>;
let LIVE: LiveRecords = {};
/** Set once by the root component, before any page draws its stars. */
export function setLiveRecords(records: LiveRecords | null | undefined) {
  LIVE = records ?? {};
}

/**
 * Stars a rule has lost: one when it's behind after LIVE_BETS live bets by more than bad luck explains (95%, one
 * side, against its own backtest), another once that's still true after twice as many. They come back when the
 * record does.
 */
export function liveDrop(id: string, live: LiveRecords[string] = LIVE[id]): 0 | 1 | 2 {
  const rule = (TIER_RULES as Record<string, TierRule>)[id];
  if (!rule || !live) return 0;
  const [won, lost, units] = live;
  const n = won + lost;
  if (n < LIVE_BETS || units >= 0) return 0;
  const win = won ? (units + lost) / won : 0;
  const mean = units / n;
  const variance = (won * win * win + lost) / n - mean * mean;
  if ((mean - returnOf(rule)) / Math.sqrt(variance / n) > -1.645) return 0;
  return n >= 2 * LIVE_BETS ? 2 : 1;
}

/** Stars for a rule that's already a best bet. It keeps one until the owner takes the rule off. */
export const starsOf = (id: TierRuleId): 1 | 2 | 3 =>
  Math.max(1, (STARS[id] || 1) - liveDrop(id)) as 1 | 2 | 3;

/** Rebound unders outside the strong ones stopped being ★ bets here; the ones already posted keep theirs. */
export const REB_OTHER_STAR_BEFORE = "2026-12-29T10:00Z";
/** A rebound under's stars, by the day its game is played. */
export const reboundStars = (strong: boolean, when: string): StarCount =>
  strong ? starsOf("nba-reb-strong") : when < REB_OTHER_STAR_BEFORE ? starsOf("nba-reb") : 0;

/**
 * Tracked rule: its unseen bets so far. The prop leads file starts on December 26, 2026, so its picks add to the
 * table's; the other files count every live pick, so theirs replace the table's.
 */
export function trackedProgress(id: TierRuleId, live?: [bets: number, units: number]) {
  const r: TierRule = TIER_RULES[id];
  const base = r.unseen ?? [0, 0];
  const [bets, units] = !live
    ? base
    : id.startsWith("lead-")
      ? [base[0] + live[0], base[1] + live[1]]
      : live[0] >= base[0]
        ? live
        : base;
  return { bets, units, ready: !r.needs && seasonStars(r) > 0 && bets >= LIVE_BETS && units > 0 };
}

/**
 * A tracked rule's stars now. It turns into a ★ by itself once it passes on live picks; more than one waits for
 * a full regrade.
 */
export function trackedStars(id: TierRuleId, live?: [bets: number, units: number]): StarCount {
  const stars = STARS[id] || (trackedProgress(id, live).ready ? 1 : 0);
  return Math.max(0, stars - liveDrop(id)) as StarCount;
}

/** A best bet's stars with its live picks counted: the last thing some rules need for ★★★ is more new bets. */
export function starsLive(id: TierRuleId, live?: [bets: number, units: number]): 1 | 2 | 3 {
  const r: TierRule = TIER_RULES[id];
  if (!live || live[0] <= (r.unseen?.[0] ?? 0)) return starsOf(id);
  return Math.max(1, (starsFrom({ ...r, unseen: live }) || 1) - liveDrop(id)) as 1 | 2 | 3;
}

/** Record by season ([won, lost, pushed, units]) of a rule graded in a data file (PLL, college lacrosse). */
export function recordOf(by: Record<string, [number, number, number, number]>): TierRecord {
  const seasons = Object.keys(by)
    .sort()
    .slice(-5)
    .map((s) => by[s]);
  const sum = (i: 0 | 1 | 3) => seasons.reduce((t, x) => t + x[i], 0);
  return {
    won: sum(0),
    lost: sum(1),
    units: sum(3),
    up: seasons.filter((x) => x[3] > 0).length,
    of: seasons.length,
  };
}

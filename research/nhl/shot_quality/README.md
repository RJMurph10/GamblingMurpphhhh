# NHL shot-quality model, and WNBA totals (December 28, 2026)

Backtests, 1 unit a bet, real prices. Ratings, projections and price weights use earlier seasons and games only, except where noted.

**Data:** every shot since 2009-10 with location, expected goals, players on the ice and goalie: `nhl_pbp_full` files from sportsdataverse (fastRhockey, CC BY 4.0, credit required; updated daily). Opening and closing moneylines 2011-12 to 2021-22 and 2023-24 on. Totals with both prices from 2023-24 only (older ones have one side's price and grade impossibly well, so they are left out).

**Model:** ratings nudged after each game for even-strength expected goals (score-adjusted), shot attempts, goals, power play, penalties, high-danger shots; goalie goals saved above expected; players' own shot creation; rest.

## Moneyline at the opener

| Bets                                                                 | Record          | Units                    | Since 2021-22                                   |
| -------------------------------------------------------------------- | --------------- | ------------------------ | ----------------------------------------------- |
| Goals-and-shots model (like the live rule) 6+ points over the opener | 1,326-1,320     | +153.6 (+5.8%)           | 603-537, +76.9                                  |
| Shot-quality model 6+                                                | 1,624-1,336     | +226.2 (+7.6%)           | 783-576, +95.2                                  |
| **Both 5+, same side**                                               | **1,164-1,012** | **+208.6 (+9.6%)**       | **550-407, +114.1 (+11.9%), 5 of 5 seasons up** |
| Only one of them likes it                                            |                 | about even since 2021-22 |                                                 |

- By season, both 5+: 2021-22 +52, 2023-24 +2, 2024-25 +13, 2025-26 +44, 2026-27 +3. At the closing price since 2021-22: +60.8u, +6.4%, 3 of 5.
- The 5+ cutoff was chosen after seeing results: 4+ is +7.0% and 6+ is +11.9% since 2021-22.
- Prediction (log loss), 2023-24 on: shot quality with opener-time information 0.6651, opener 0.6662, close 0.6631.

## Opening totals

Poisson total from the shot ratings, 80% model and 20% price, 6%+ value: **334-240, +61.0u, +10.6%** (range +2.9% to +18.2%), up 4 of 4 (+14, +18, +26, +3). Line moved our way 32%, against 1%. Same bets at the close +6.5%. Overs 40-12, unders 294-228. First 20 games of a season: even (105-95). Cutoffs of 2% to 10% all made money. The 80% weight was set after seeing these seasons.

## Goalie saves unders

Opponent shot ratings added to the saves projection: miss 6.70 to 6.56. 1+ point edge: **562-398, +104.4u, +10.9%** (range +4.9% to +16.8%), up 4 of 4; it was +6.3%. Price weights come from the other seasons. At the last line, on the 155 bets with one: -3.5% against +4.5% at the saved line. Bet early.

## Little or nothing

- Puck line: +7.6% at 3%+ value (428 bets, 4 of 4) at the opener, nothing at the close. Track.
- Shots on goal unders 3+: +8.3% (was +10.7%); blocked shots +6.1%, unchanged. Points unders +7.0% on 377, goals unders +7.2% on 473: small.
- Overs, assists, playoffs, the closing total: nothing.

## WNBA (`research/wnba/open_model`)

- **Opening totals**, new model 1.5+ off: 319-220, +70.0u, +13.0%, up 3 of 3 (+22, +22, +26). Live rule: 3+ off, 164-105, +44.1u. Overs 2.5+ 128-77 (+19.2%), unders 90-72 (+6.1%). Nothing at the close.
- Spreads: no edge with what's known at the opener. With that night's lineup, 2.5+ off the opener 178-131 (+10.0%), but the number is usually gone by the time lineups are known.
- Props: see `claude/wnba-summer-props-dec-28.md`.

## Live version (December 28, 2026)

`scripts/model-props/nhl_shots.py` is the engine; `nhl_games.py` runs it hourly (`nhl/shot-model.json` and saves picks); `scripts/picks/nhl-picks.ts`
turns it into tracked picks as lines open. `engine_backtest.py`, `engine_saves.py` and `fit.py` rerun everything below on that same code.

- **Added after testing:** finishing talent (goals over expected), each rink's scoring habits, last lineup's shot creation. Together with a cleaner
  engine the win model's log loss is 0.6661 on 2014-15 to 2026-27, the same as the closing line (opener 0.6687).
- **Tested, no help:** travel distance, time zones, altitude, road trips and home stands, last meeting, form against shots. Referees help totals a
  little, but their names aren't out when lines open. Confirmed goalies and lineups help; past openers can't be graded with them.
- **Rules, both teams 10+ games in, regular season only live:**

| Rule                             | Record  | Units           | By season (2021-22, 2023-24, 24-25, 25-26, 26-27) | At the close              |
| -------------------------------- | ------- | --------------- | ------------------------------------------------- | ------------------------- |
| Moneyline, both models 5+ points | 422-287 | +111.9 (+15.8%) | +54, +11, +10, +32, +5                            | +9.2%, 5 of 5             |
| Since 2014-15                    | 919-739 | +227.1 (+13.7%) | up 12 of 12                                       |                           |
| Total worth 5%+                  | 343-222 | +84.2 (+14.8%)  | +18, +28, +34, +4 (from 2023-24)                  | about +7%                 |
| Saves unders, 2+ points          | 488-352 | +79.7 (+9.5%)   | +24, +31, +3, +22 (from 2023-24)                  | loses on the few with one |

The backtest includes playoff games (even), the 10-game and 5% cutoffs were picked after seeing results, and live picks also need the
opening number to still be there. No stars until 50 live bets are in profit.

**Update, same day.** Regular season only and with openers through December 27: moneylines 408-273 (+16.2%, up 12 of 12 since 2014-15 at
878-699, +224.7u), totals 362-215 (+18.6%), saves 488-352 (+9.5%). On 282 games no test had used (from November 14, 2026): totals 49-22, +22.3u;
moneylines 15-13, -2.2u; log loss 0.6673 against 0.6701 for the opener. Totals got their ★ from that.

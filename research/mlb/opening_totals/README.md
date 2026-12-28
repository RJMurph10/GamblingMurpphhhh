# MLB opening totals: a new model (December 2026)

Tracked on the site from the 2027 season (no star, no units counted). All results are backtests at 1 unit a bet.

## Did summer lose?

Site ★ unders in 2026 by month: Apr -3.7u, May +5.0u, **June -11.3u**, July +5.6u, Aug +14.9u, **Sept -8.0u**.
June and September were the bad months. June to August together was about +9u.
The whole season was 181-162-20, +2.5u.

## The new model

Picks overs and unders at the **opening** total from three things:

1. Team ratings learned from past closing totals (what the market ended up thinking of each club).
2. Weather at first pitch: temperature, wind out/in/across, extra weight at Wrigley.
3. A runs model: starters, bullpens, offenses, park.

A bet is an opening price where the model's chance beats the price by the stated edge.

## Results with a realistic (day-ahead) forecast

Recorded weather flatters a backtest, so random forecast error was added: about 4F, 4.5 mph and 45 degrees of
wind direction, averaged over **60 draws**. DraftKings opening prices, 2%+ edge, betting weights fitted only on
earlier seasons.

| Season | Full model | Units | Simple (on the site) | Units |
|---|---|---|---|---|
| 2022 | 562-484 | +29.1 | 562-484 | +30.6 |
| 2023 | 490-419 | +28.7 | 502-431 | +27.9 |
| 2024 | 300-235 | +39.8 | 299-233 | +40.9 |
| 2025 (to Aug) | 244-200 | +22.9 | 241-197 | +22.0 |
| 2026 | 285-243 | +17.3 | 289-254 | +10.2 |
| All | | +137.8, +3.8% | | +131.7, +3.6% |

**Correction:** the first version of this table used only 4 draws and showed 2026 at +29.1u and all five seasons
at +152.6u. That was a lucky set of draws. The numbers above replace it.

The simple version uses market ratings and weather, without the runs model. It does about as well and needs only
data the site already gets, so that is the one being tracked.

## Cautions

- **The cutoff was not settled in advance.** 4% looked better on 2021-25, then made only +2.8u (+0.9%) in 2026.
  Choosing 2% uses knowledge of 2026, so 2027 is the real test.
- 2026 with recorded weather, run once at 4%: 317-252, +37.0u, +6.2%.
- The forecast error is simulated. One season's result moves by about 13u just from the random draw.
- The combined weather effect (`b` in dev3.py) was measured on 2019-25 together, not walked forward.
- Many versions were tried, so expect less than the table.
- It needs the opening price. At the close, 2%+ edges made +3.4% in 2021-25 and lost slightly in two of five seasons.
- 2026 openers come from ESPN's DraftKings feed; 2021-25 from a six-book archive. September 2025 has no openers.

## Live version

`src/lib/mlb/open-totals.ts` (model), `scripts/picks/mlb-totals.ts` (job, 4 times a day in `mlb-picks.yml`),
`src/components/mlb/TrackedTotalsPanel.tsx` (MLB Model page). Matches the research ratings at 0.99 correlation on
July 15 to September 2026. Differences: it prices a game the first time the total, prices, both starters and a
forecast are all posted, which can be later than the true opener; roofs count as closed; parks go by home team.
The job has not run on a live game yet.

## Props with the new model (Dec 27)

217,000 graded prop lines, 11 markets, 2025-26. For each market: bets with the day's weather, the model's lean,
and the total's move, 154 rules in all. **None had a convincing edge.** Best were earned runs allowed unders when the
model leans under (366-290, +2.9%, z 0.8) and RBI unders in cool or wind-in weather (161-97, +5.4%, z 1.1). Home runs
had no two-sided prices to test. Team totals are saved without the team's name, so they can't be graded.

The one MLB prop lead still standing is the wasteful starter's hits allowed under (6+ pitches an out over his last
five starts): 386-261, +65.7u, +10.2% in 2025-26 here. When the new model also leans under: 92-52, +26.6u, +18.5%,
up both seasons, but only 144 bets and found by looking, so it is a note and not a rule.

## Also tried

| Idea | Result |
|---|---|
| Moneyline at the open, market ratings | -0.8% to +0.2%, nothing |
| Moneyline plus bullpen use and rest | +64.5u at 2%, but +5.9u at 4%: unsteady |
| Follow a total's move at the close | overs -6.2%, unders -1.1% |
| Follow a moneyline's move | -5.5% |
| Machine learning (60 inputs) | alone +7.0% at 2%; adds nothing on top of the model |
| Umpire | helps a little at the open, hurts at the close; known only on game day |
| First five innings totals, 2025 | overs -7.2%, unders -2.9% |
| Best price of six books, same picks | +7.2% becomes +8.6% (recorded weather) |

Run line at the open and team totals were not bet-tested.

## Files

`parse.py` and `feats.py` build the data, `dev1.py` the runs model, `dev2.py` to `dev12.py` the tests,
`final26.py` the 2026 run. Paths point at a local work folder; the data is not in the repo.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties
may contact Retrosheet at "www.retrosheet.org".

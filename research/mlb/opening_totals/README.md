# MLB opening totals: a new model (December 2026)

Research only. Nothing on the site uses this yet. All results are backtests at 1 unit a bet.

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
wind direction, averaged over several draws. DraftKings opening prices. Each season uses betting weights fitted
only on earlier seasons:

| Season | 2%+ edge | Units | Return | 4%+ edge | Units | Return |
|---|---|---|---|---|---|---|
| 2022 | 501-428 | +29.5 | +3.0% | 354-308 | +15.7 | +2.2% |
| 2023 | 450-384 | +28.4 | +3.2% | 294-240 | +29.6 | +5.3% |
| 2024 | 282-215 | +42.3 | +8.2% | 168-117 | +37.1 | +12.4% |
| 2025 (to Aug) | 248-203 | +23.3 | +5.0% | 151-120 | +17.5 | +6.2% |
| 2026 | 293-239 | +29.1 | +5.2% | 158-145 | +0.4 | +0.1% |

## Cautions

- **The cutoff matters and was not settled in advance.** 4% looked like the better cut on 2021-25 and then only
  broke even in 2026 with a realistic forecast. 2% held. Choosing 2% uses knowledge of 2026, so next season is the real test.
- 2026 with recorded weather, run once at 4%: 317-252, +37.0u, +6.2%.
- The forecast error is simulated. No archive of real past forecasts was used.
- The combined weather effect (`b` in dev3.py) was measured on 2019-25 together, not walked forward.
- Many versions were tried, so expect less than the table.
- It needs the opening price. At the close, 2%+ edges made +3.4% in 2021-25 and lost slightly in two of five seasons.
- 2026 openers come from ESPN's DraftKings feed; 2021-25 from a six-book archive. September 2025 has no openers.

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

`parse.py` and `feats.py` build the data, `dev1.py` the runs model, `dev2.py` to `dev7.py` the tests,
`final26.py` the 2026 run. Paths point at a local work folder; the data is not in the repo.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties
may contact Retrosheet at "www.retrosheet.org".

# WNBA opening totals, and what more data adds (December 28, 2026)

Backtest at openers, 2024 to 2026, priced at -110. `model.py` is the model, `rob.py` the sturdiness check.

**Rule:** 1.5+ points off the opening total, both teams 3+ games in: **319-220, +70.0u, +13.0%** (+22, +22, +26). Live rule today: 3+ off,
164-105, +44.1u. Average miss 17.34 against 17.62 for the opener and 17.13 for the close. No edge at the close.

**Sturdy to** the penalty (3 to 300: +11.7% to +13.8%) and to dropping any one input (+8.7% to +13.5%).
**Not sturdy to too little history:** trained since 2018 +13.0%, 2019 +10.1%, 2020 +3.4%, 2021 +1.9%. Always train on every season back to 2018.

**More data, tested on 2023 to 2026 (shots exist from 2021):**

| Added                                   | Totals           | Spreads                            |
| --------------------------------------- | ---------------- | ---------------------------------- |
| Shot quality from every shot's location | worse or even    | even                               |
| Shooting luck                           | worse            | even                               |
| Referees                                | worse, then even |                                    |
| Travel                                  | even             | even                               |
| That night's lineup                     | a little better  | better, but known after the opener |

So the WNBA keeps efficiency, pace, market memory, missing regulars and rest.

## On the site (December 28, 2026)

`src/lib/wnba/wnba-totals.ts` uses only what the site loads for every game: score, possessions, closing total, dates. Missing players and
shooting detail added nothing worth a separate job. On the site's code and files, 1.5+ off the opener: **295-202, +66.2u, +13.3%** (88-64, 108-70,
99-68). On the research copy of the same games, 296-201: 2+ off +12.0%, 3+ off +12.6%, overs 153-101, unders 143-100, line toward the
pick 58% and away 14%, 271-226 (about +4%) at the closing number. The 1.5 points were picked after seeing these seasons.

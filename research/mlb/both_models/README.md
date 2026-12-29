# MLB unders: two totals models together (December 29, 2026)

`replay.ts` runs the site's run projection on every game at DraftKings' openers; `both.py` lines it up with the newer totals model
(`open-totals.ts`, weights learned on the other seasons). 13,303 games, 2021-26, saved prices, recorded weather.

| Unders | Record | Units |
|---|---|---|
| Run projection alone, 8%+ (the old rule) | 1,199-1,040 | +36.3 (+1.5%) |
| ... when the newer model disagrees | 598-597 | -61.3 |
| Newer model, 2%+ value | 1,455-1,132 | +193.7 (+7.1%) |
| **By day, or at night with the projection at 56%+** | **980-687** | **+202.8 (+11.6%)** |
| Dropped: other night unders | 475-445 | -9.1 |

- By season: +56, +8, +49, +17, +45, +28. 95% range +7.3% to +16.0%. At the close +5.1%.
- `stress.py`, `day_night.py`: with typical day-ahead forecast error about +8.5%; the newer model alone is +5% to +6% at five other books; with
  no weather at all there is no edge; half a run worse and it loses.
- The night split was chosen after looking. `rule.py` grades the rule and saves its bets.

The information used here was obtained free of charge from and is copyrighted by Retrosheet. Interested parties
may contact Retrosheet at "www.retrosheet.org".

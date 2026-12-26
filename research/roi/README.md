# ROI tuning, every sport, blind (Dec 26, 2026)

Question: can cutting each rule down to its best slice raise ROI? Backtests at a flat 1 unit, saved prices for props, -110 for spreads and totals.

**Method (`tune.py`).** For each season, a script sees only earlier seasons. It (a) drops slices that lost and (b) picks the best one- or two-condition slice, after shrinking small samples. The next season is then graded once. Slices: edge, price, line, minutes, spread, total, side, rest, missing players, home or away, conference, games played.

| Rule | As is | Script's drops | Script's best slice | Verdict |
|---|---|---|---|---|
| NBA rebound + block unders | 1849-1438, +5.6% | same (nothing to drop) | 73-65, **-1.4%** | leave |
| NBA older ★ rebound unders | 1409-1093, +2.0%, +51u | **790-599, +5.1%, +71u** | 96-85, +6.7% | **drop what the newer model is against** |
| NBA totals 5+ off the opener, 2016-2021 | 1011-828, +4.9% | 671-566, +3.5% | 41-34, +4.4% | leave |
| NHL shots unders 3+ (one blind season) | 133-78, +14.7% | 69-51, +4.8% | 11-9 | leave, still tracking |
| NHL blocked shots unders 1+ | 308-191, +6.6% | 105-62, +7.6%, fewer units | 53-40, +2.5% | leave |
| WNBA rebound unders (one blind season) | 125-79, +14.8% | same | 15-19, -9.5% | leave |
| WNBA rebounds + assists unders with rebounds (one blind season) | 185-108, +17.6% | 127-79, +15.2% | reb+ast, line 9.5+: **26-7, +44%** | lead for May |
| College football totals 4+ off the opener | 337-248, +9.9%, +58u | 125-80, +16.3%, +34u | 44-33, +9.0% | leave: the dropped bets won too |
| NFL wind unders | 403-296, +10.0% | 115-92, +6.0% | 7-11 | leave |
| NFL home underdogs 7+ | 138-114, +4.5% | 46-40, +2.1% | 15-14 | leave |
| NFL road bounce-back | 53-41, +7.6% | 37-35, -1.9% | 16-14 | leave |
| Women's college short-handed | 226-158, +10.8%, +42u | **167-98, +18.6%, +49u** | 32-19, +17.4% | tightened (already done) |
| Women's college tournament unders | 270-189, +10.8% | same | 32-22, +11.4% | leave |
| Men's college totals 6+ | 326-224, +13.2%, +72u | **318-209, +15.2%, +80u** | **37-17, +30.8%** | **changed, below** |
| Women's college totals 4+ | 393-273, +12.7% | 377-263, +12.5% | unders 88-46, +25.4% | leave, watch unders |
| Men's college spreads 5+ | 502-389, +7.6% | 203-137, +14.0% | 28-19, +13.7% | ★★ tier (already done) |

**Takeaway:** in 11 of 16 the rule as it stands was the best version. Slices that look like 65-70% on past seasons usually fall back to the rule's own rate or worse.

## Changed
- **NBA ★ rebound unders:** no ★ when the newer minutes-based model gives the under less than its price needs. By season those went -14u, -21u, -4u, +5u (2,212 bets, -1.6%). The rest of the ★ picks it could rate made +8.5%. The script chose this cut every season. The job writes the skip list to `nba/model-props.json` (`against`).
- **Men's college totals:** ★★ when the opening spread is 10.5 to 20 as well as at 10+ off: 184-92 (66.7%), +27.3% at the opener; 42-27, 46-21, 62-33, 34-11. No ★ over a 20-point spread: 42-48, -10u. New ★ record 544-361 (60.1%), +134u, was 586-409, +124u. At the closing total the ★★ picks are 153-122 (+6.2%), so bet early.
- This season on the site's code: men's ★ 251-195 (+33.2u) → 243-179 (+41.9u). This season was in view when the cuts were made, so treat it as a fit, not proof.

## Watch
- **NBA rebound unders on lines of 9.5+** looked like the best NBA slice (109-74 in 2024-25) but are 26-29 this season.
- **WNBA rebounds + assists unders, line 9.5+:** 108-55 (66.3%), +25.4%: 68-42 in 2025, 40-13 in 2026. Two seasons only.
- **Women's college total unders** when the ratings and the market view agree: 190-104 (64.6%), +23.4%, but 15-17 this season.
- MLB has too few graded seasons of prop prices to do this before April. NFL prop leads were tuned on all their seasons already, so there is nothing blind left to test them on; they need live results.

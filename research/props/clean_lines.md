# Player props at lines that could be bet (December 28, 2026)

Question: is the prop edge real, or does it vanish at the last line before the game like NBA totals did?

## Bad lines in the past data
ESPN's saved lines have problems at some books. The signs: a "closing" line much nearer the final stat than any real one, and every
under winning 11%+ blind.

| Season | Book | What's wrong |
|---|---|---|
| 2022-23 | 40, 45, 52, 57, 1005 | rebound lines captured in-game (Draymond Green 14.5 at one, 6.5 everywhere else) |
| 2022-23, Oct to Nov | 45, 52 | another stat filed under Blocks (1.5 where the rest have 0.5) |
| 2023-24 | 40 | part of the closing rebounds are in-game |
| 2024-25 | 59 | rebound closers in-game, Blocks is another stat |
| 2024-25 | 58, 59 | NHL blocked shots wrong all season (still left out) |

Clean, in the order used: 2022-23 47, 41 (48 was dropped later the same day: 109 bets, +2.6u overall); 2023-24 58, 47, 45, 41, 48; 2024-25 58; 2025-26 58, 59; 2026-27 DraftKings.

## NBA rules, picked again and graded at the clean last line
| Rule | Record | Units | Return | Seasons up | Stars |
|---|---|---|---|---|---|
| Model, edge 3+ | 932-710 | +97.3 | +5.9% | 4 of 4 | ★★★ to ★★ |
| Model, edge 1 to 3 | 2,186-1,668 | +226.0 | +5.9% | 4 of 4 | ★★ |
| Rebound unders, strong | 1,561-1,086 | +218.1 | +8.2% | 4 of 5 | ★★★ to ★ |
| Rebound unders, the rest | 1,139-1,033 | -43.4 | -2.0% | 2 of 5 | ★ to tracked |
| Blocks on a back-to-back | 460-417 | +71.5 | +8.2% | 5 of 5 | ★★★ to ★★ |

Rules overlap, so these don't add up. Picks made at the opener and held to the last line: +5.1% (edge 3+), +2.8% (1 to 3). Earlier is
still better. This season's strong rebound unders: +13.7u at the opener, +1.7u for the same 125 at the last line.

Model picks by season at the clean last line (edge 1+): 2023-24 +7.4%, 2024-25 +4.5%, 2025-26 +1.7%, 2026-27 +6.1%.

## Other leagues, same bets at the last line
- NHL blocked shots 680-473 +52.0u (was +55.7u). WNBA 332-247 +35.4u (was +81.0u): 2025 broke even, so ★★★ to ★.
- NFL weather receivers and college football props have no usable last line for those seasons; unchanged.

## Live, props logged with a time before the game, one per player and market
119 (Dec 23 to 27): 80-39 +28.2u; same bets at the last board 79-40 +26.9u. ★ only 48-16 +25.0u to 47-17 +23.8u. Four days: far
too few to say more than "lines weren't the reason they won".

## Best price (NBA, 2023-24, 3+ clean books, 1,849 picks at the last line)
One book +8.1%, best line then price +9.5%. Another book beat it 39% of the time: a better price on the same line 33%, a higher
line 5%. The four-book morning pull (SportsGameOdds) ran out of its monthly events on December 18; it starts again January 1.

## Calendar
`research/calendar/clean_props.py`: 2018 to 2026 went from +2,327.7u on 28,632 bets to +1,756.6u on 21,691, without preseason. With
preseason: 13,055-9,560, +1,922.1u, +8.5%, up in all nine years. Rules were chosen on many of these seasons.
Scripts: `clean_lines_rerun.py`, `clean_lines_this_season.py`, `best_prop_price.py` (workspace data).

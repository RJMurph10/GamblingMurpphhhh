# Fine-tuning NBA rebound unders (December 28, 2026)

All at clean lines (clean_lines.md): the last line before the game, checked again at the opener. Cuts were looked for on 2022-23 and
2023-24, then checked on 2024-25, 2025-26 and this season. About 80 slices were tried, so one or two good-looking ones are expected by luck.

## Built
**1. Skip players whose minutes are down.** Average of his last three games 4+ minutes under his expected minutes.

| | Last line | Opener |
|---|---|---|
| Our picks on them, 2022-24 | -8.8% (397) | -5.5% (441) |
| Our picks on them, 2024-27 | -10.7% (234) | -8.7% (182) |
| Every rebound under on them | -6.0% (3,814), down in all five seasons | -6.3% (3,386) |

Why: the line has already dropped with the minutes, and the minutes tend to come back. The model's block unders on them went 35-46
(-14.7u), so they're skipped too. The back-to-back blocks rule is left alone.

**2. Rank the overlap first.** Rebound unders that the model (1+ edge) and the strong rule (line 4.5 or 5.5, or projection 30%+ under)
both like, after the cut: 1,124-762, +180.3u, **+9.6%** at the last line (95% range +5% to +14%), +11.8% at the opener. By season at the
last line: +7, +12, +10, +11, -6% (this season 41 bets). The opener is up all five. They keep the model's stars.

## After the cut, last line
| | Record | Units | Return | Before |
|---|---|---|---|---|
| Model, edge 3+ (rebounds and blocks) | 829-605 | +112.0 | +7.8% | +5.9% |
| Model, edge 1 to 3 | 2,048-1,521 | +256.0 | +7.2% | +5.9% |
| Strong rebound rule | 1,482-1,021 | +215.2 | +8.6% | +8.2% |

## Tried and left out (didn't repeat on unseen seasons)
Spread size, home or road, rest, position, starter, teammates out, game total, price, how steady his rebounds are, games played, share of
offensive rebounds. Lines of 2.5 or lower are close to even (-8u on 644), watched but not cut: they made money in the seasons used to look.
The strong rule with the model barely agreeing (0 to 1) is +7.0% overall but down the last three seasons at the last line: watch it.
Scripts: `rebound_tuning.py`, `rebound_slices.py`, `rebound_cut_check.py` (workspace data).

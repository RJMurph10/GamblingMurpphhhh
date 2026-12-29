# Clean-line follow-ups (December 28, 2026)

## 1. The live NBA prop model's settings: tested, unchanged
Its projections never used prop lines; only the blend of sportsbook and model did. Refit on clean openers the rebound blend is almost the
same (0.76 / 0.33 against the live 0.79 / 0.33). Refits on clean closers pick fewer bets with a higher return, but the bets they drop
made money (+3.8% at the opener, +1.8% at the last line, seasons not used in the fit), so by our rule they stay.

## 2. Bad lines elsewhere
- **NBA props:** openers are fine apart from 2022-23 Blocks at books 45 and 52. Closers are in-game at books 40, 45, 48, 52 and 57 in 2022-23 and
  book 59 in 2024-25, for every stat.
- **Game lines:** NBA (12 books) and men's college closers are clean, 1 to 4% nearer the result than openers. Women's college this
  season is based on 341 games and moved more than usual (11% by 6+ points); watch it.
- **Other NBA props, picked again on clean lines, 1+ edge at the last line:** points unders -2.1%, threes unders +0.8%, turnovers -0.7%, steals
  unders +4.0% (617, too few), assist overs about 0. Nothing to add.
- **Assist unders, 3+ edge:** 575-433, +62.4u, +6.2% at the last line; +51, +7, +6, then -1.5u this season. Edge 1 to 3 loses. Now tracked on its own.

## 3. Playing time down, other sports: no
- WNBA star rebound unders with minutes down 4+: 44 bets, about even. Too few; look again after the 2027 season starts.
- Hockey, ice time down 2+: 46 model picks, +11.6%, the wrong way round.
- NFL, last game's snaps 15+ points down: every prop and side loses about what they all do. (A first try showed +20 to +60%; that column
  held the snaps from the game being bet on.)

## 4. When to pass (NBA rebound unders we'd pick at the opener, 7,643 with both lines)
| By the last line | Bets | Return from there |
|---|---|---|
| Same line, price still inside our limit | 5,005 | **+5.8%** |
| Same line, price past the limit | 1,588 | +0.3% |
| Line dropped 1+ | 701 | **-0.4%** (the model still liking it didn't help: +0.5%) |
| Line rose 1+ | 349 | +7.3% |

So a pick is good at its line or higher, down to its worst price. Site: "6.5 or higher, to -130", and "pass" in red once it's gone.
Scripts: `prop_blend_refit.py`, `prop_line_scan.py`, `prop_markets_clean.py`, `playing_time_down.py`, `when_to_pass.py` (workspace data).

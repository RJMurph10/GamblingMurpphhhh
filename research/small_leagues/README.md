# Golf, NASCAR, EuroLeague, KBO, NPB, KBL, CFL, UFL (December 27, 2026)

Owner: "Let's test all these." Backtests, 1 unit flat, one angle at a time. Nothing added to the site; UFC stays the only new sport with a real lead (`claude/soccer-tennis-ufc-research.md`). Scripts: branch `soccer-tennis-ufc-research`, `research/small_leagues`.

Method: team ratings from scores and from earlier games' lines (the college basketball method), against the saved line. About 15 angles a league. Spreads and totals are priced at the no-vig price plus a normal US cut unless noted.

| League | Prices used | Best result | Verdict |
|---|---|---|---|
| EuroLeague | 1,285 games, 2013-14 to 2017-18, closing lines | Spreads 3.5+ off our number 137-113, +4.6% (95% range -7% to 16%) | Best of the group, but old and unproven |
| UFL | 108 games, 2024-26 | Underdogs on the spread 61-47, +8.4u, +7.8% (range -10% to 25%); 2024 lost | Too few games |
| KBO | 1,426 games, 2023-24 | Totals 1.2+ runs off 112-90, +7.9%; gone at 1.0 and 1.4 | Luck |
| NPB | 1,706 games, 2023-24 | Nothing | No |
| Korean basketball (KBL) | 501 games, 2023-24 | Our spreads and totals lost; favorites +2.1% | No |
| CFL, golf, NASCAR | No free past prices found | Not tested | Need paid data |

- **EuroLeague:** the lines rating adds something even at the close (t 2.3), the same sign that led to our college basketball totals edge at the opener. By cutoff: 2+ off +1.2%, 2.8+ +2.4%, 3.5+ +4.6%, 4+ +6.4%, 4.6+ +7.7%. Totals nothing. No opening lines and nothing since 2018, so it can't earn a star.
- **Data:** EuroLeague from TK-Problem/Interesting_Sport_Stats (collected from OddsPortal). KBO, NPB, KBL from choigod1023/proto-odds-research: prices from Korea's official betting game, which keeps about 13%, not a US book. That author also found no edge. UFL from our `lines-history` branch.
- **Paid options (nothing bought):** The Odds API history covers EuroLeague from September 2020, CFL from July 2022, KBO and NPB from March 2024, UFL from 2023; golf is tournament winners only; no NASCAR or KBL. Data Golf sells golf matchup prices back to 2019 (Scratch PLUS annual plan; price not checked).

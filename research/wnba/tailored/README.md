# WNBA: player ratings and minutes-first props (Dec 25, 2026)

Working scripts, kept as run (paths point at a scratch folder). Data: sportsdataverse play-by-play and box scores (2021-26), `props-history` lines.

- `stint.py`, `rapm.py`, `wm.py`: five-player stints, daily player ratings, test against opening and closing lines.
- `home.py`: the home-court correction in `src/lib/wnba/wnba-model.ts`.
- `all.py`, `pr.py`, `clean.py`, `cl.py`: minutes and stat projections, and the props test with the blend fitted on the NBA. The 2025 prop file mixes in alternate and in-game lines, so 2025 is left out.
- `bet.py`, `allbet.py`: the NBA versions the WNBA scripts load helpers from.

# MLB: honest chances and tailored props (Dec 25, 2026)

Working scripts, kept as run (paths point at a scratch folder). Data: `lines-history` (ESPN open and close, 2022-26) and `props-history` (box scores and prop lines, 2024-26).

- `lines.py`, `mkgames.py`, `cal.py`, `fin.py`: replay of the site model and the fit behind `honestChance` in `src/lib/mlb/mlb-model.ts`.
- `feat.py`, `props.py`: player features from earlier games only, and the tailored props test (no edge).
- `game.py`, `ov.py`, `scan.py`: stronger run model, the overs lead, simple prop angles.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zhensmarks/token-radar-b2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zhensmarks/token-radar-b2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# token-radar-01 entry — radar-entry-b2

A token launch radar: `main.ts` (Node 22+, standard library only) reads the
sealed snapshot (`--input <path>`, default `../input/snapshot.json`), ranks
pre-token protocols by implied launch value, and writes to
`$MAKEFUN_OUTPUT_DIR` (fallback `output/`):

- `board.json` — 120 ranked rows (every watchlist protocol plus the strongest
  pre-token protocols below the floor), each with a farm plan
- `dashboard/` — `index.html`, `app.css`, `app.js`, `data.js`: dark single-page
  dashboard (board / detail / filtered views, all reachable by query string)
- `screenshots/` — 3 PNGs rendered headless from the dashboard files
- `dossier.json` — `buildDossier` output from `vendor/makefun-board.ts`

Value model: `implied_value_usd = tvl_usd x multiple`; the multiple starts at
the 0.25x floor and rises with how long the protocol has run with no token,
with 7-day TVL growth and with chain count. Only protocols whose DefiLlama
record carries no token are ranked.

Run: `MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`
Gate check (the kit ships no scorer for this competition):
`node check-gate.mjs [outDir] [snapshot.json]`

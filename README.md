# نقلة — Naqla Chess Academy

Static, offline-first opening and trap trainer in Syrian Arabic. No build step, no server code, no accounts:
`index.html` + ES modules + JSON data. Works on GitHub Pages as is (`.nojekyll` is required because several modules
start with `_`).

## Run it locally

```
node tools/serve.mjs 8080        # then open http://localhost:8080
```

Any static server works. Opening `index.html` from the file system does not (ES modules and `fetch` need http).

## What is deployed and what is not

| Deployed (referenced by the page) | Repository only |
|---|---|
| `index.html`, `css/`, `js/`, `data/`, `vendor/` (chess.js, Stockfish 18 WASM), `*.woff2` | `tools/` (pipeline + tests), `data-src/` (inputs, research, curated texts, legacy snapshot), the `*.md` reports |

`node_modules/` (chess.js and playwright-core, used by the tools and tests only) is not deployed.

## Tests

```
npm install                      # chess.js + playwright-core (uses the installed Chrome, downloads no browser)
npm test                         # every suite; add  -- --only unit|data|ui   or   -- --report  (rewrites TEST_REPORT.md)
```

## Rebuilding the data

The published `data/` folder is generated. Nothing in it is edited by hand.

```
node tools/build-traps.mjs && node tools/build-courses.mjs && node tools/build-ends.mjs --threats --depth 16 \
  && node tools/build-games.mjs && node tools/build-reports.mjs
```

These steps read the engine cache and the game statistics from `../build-claude/` (about 300 MB, not part of the
repository). Without that folder the builders cannot run; the scripts that create it are `tools/sample-lichess.mjs`,
`tools/lichess-stats.mjs`, `tools/analyze-*.mjs` (Stockfish 18 binary required). See `ARCHITECTURE.md` §2.

## Where to read more

| File | What it answers |
|---|---|
| `AUDIT_REPORT.md` | What the old site contained and what was wrong with it |
| `ARCHITECTURE.md`, `DATA_SCHEMA.md` | How the app and the data are organised |
| `ENGINE_ANALYSIS_REPORT.md` | Engine version, depths, thresholds, what is and is not verified |
| `TRAP_CATALOG.md` | Every trap with its verdict, tier, measured frequency and source |
| `OPENING_COVERAGE_REPORT.md` | Per course: lines, status, how long real opponents stay in the book |
| `FRIED_LIVER_CORRECTIONS.md` | The 46 Fried Liver paths before and after, and the Polerio/Bd7 study |
| `CHESS_RESEARCH_SOURCES.md` | Sources and licences |
| `TEST_REPORT.md` | Test results and known limits |
| `IMPLEMENTATION_PLAN.md`, `CHANGELOG.md` | What was planned and what changed |

# Independent data QA (tools/tests)

These tests try to prove `data/` wrong without importing any pipeline code (only chess.js, Node and `js/core/ids.js`, which is itself tested).

- `data-chess.mjs` - replays every line/position/trap with chess.js: SAN legality and canonical form, ids, FEN/en-passant, `m`/`t`/`u`/`r`/`n`/`x` links, `over` flags, `b`/pv legality, loss/tag/perspective consistency (White-relative), line status rules, manifest counts, cross-course id collisions, stats sums, trap structure/thresholds/score/tier, and an exhaustive forced-mate prover (<=3 moves).
- `data-engine.mjs` - engine metadata, depth >= 18 on mandatory lines, analysed student moves, losses (>100 fails), unstable-flag listing, and a seeded Stockfish 18 re-analysis of a stratified sample (mandatory / trap / off-book) compared with the stored White-relative scores.
- Run: `node tools/tests/data-chess.mjs` (~40 s) and `node tools/tests/data-engine.mjs [--sample 40] [--seed 1] [--no-sf]` (~1 min, 2 single-thread engines). `NAQLA_DATA=<dir>` points both at a copy of `data/`.
- Output: console table + `tools/tests/out/data-chess.json`, `data-engine.json`. Exit code 1 on any FAIL.
- FAIL = a contract or chess violation (wrong move, id, sign, threshold). Fix the data/pipeline.
- WARN = suspicious or informational (mandatory move losing 50-100 cp, trap positions not stored in a course, mate lines only legal-checked, schema variants). Review, no action needed to pass.
- "Not analysed yet" (status `unverified`, null `e`/`l`) is only counted in the summary; it is never a failure.
- Counts are never hard-coded, so the tests stay valid while datasets are regenerated.

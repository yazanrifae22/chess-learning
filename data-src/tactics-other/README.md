# tactics-other

- `forks.json` (252 royal knight forks) and `mates.json` (111 mate-in-one cards) are the arrays `forks` / `traps` from the parallel build's `data/forks.js` / `data/traps.js`, stripped of the `const x =` wrapper.
- They were produced there by its `tools/forks.cjs` (commit f89b98a) and are copied here as plain JSON data: raw, unverified input.
- Nothing in these files is trusted: `tools/build-tactics.mjs` re-checks every card with chess.js and Stockfish 18 and ignores their `proof`, `minGain`, texts and labels.
- Only the fields `id, c, side, setup, mistake, answer, answers` are read. Do not edit these files by hand.
- Output: `data/tactics.json` (published cards) and `data-src/tactics-report.json` (what was dropped and why).

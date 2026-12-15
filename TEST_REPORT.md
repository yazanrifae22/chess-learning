# Test report

## How the build is tested

| Layer | What it proves | How |
|---|---|---|
| **Unit** (`tools/tests/unit-*.mjs`) | Scheduler, mastery ladder, stable ids, legacy migration; opponent sampling and coverage maths; the Arabic coach's move descriptions and tactical geometry (including the regression for the false "diagonal reopens after 5.exd5" claim) | Node, no browser |
| **Data QA** (`tools/tests/data-*.mjs`) | Every line, position, trap and statistic is replayed with chess.js by code that does **not** import the pipeline; engine metadata and thresholds; a seeded sample of positions is re-analysed with Stockfish 18 and compared with the stored scores; every curated Arabic text is checked against the record it describes | Node + local Stockfish |
| **Browser** (`tools/tests/ui-*.mjs`) | Each screen in real Chrome at 320×568, 390×844 and 1440×900: real taps and drags on the board, navigation, persistence after reload, no console errors, no horizontal overflow, 44 px touch targets, nothing hidden under the tab bar | Playwright driving the installed Chrome |
| **Orchestrator review** | Screenshots of every screen at phone and desktop width were opened and read by the orchestrator, not only by the agent that built the screen | `../build-claude/shots-*` |

Run everything with `npm test`; `npm test -- --report` rewrites the table below.

<!-- RESULTS:START -->
Run: 2026-12-15 13:27 UTC · Node v24.13.1 · 14/14 suites passed

| Suite | Covers | Result | Time | Last summary line |
|---|---|---|---:|---|
| `unit-coach.mjs` | Arabic move descriptions, tactical geometry, the 5.exd5 diagonal regression | **PASS** | 12s | 84 passed, 0 failed |
| `unit-learning.mjs` | scheduler (FSRS-5), mastery ladder, stable ids, legacy migration | **PASS** | 0s | 40/40 passed |
| `unit-opponent.mjs` | adaptive opponent sampling, rating bands, coverage | **PASS** | 14s | all opponent checks passed |
| `data-chess.mjs` | independent replay of every line, position, trap and statistic with chess.js | **PASS** | 34s | RESULT: PASS |
| `data-engine.mjs` | engine metadata, depth, thresholds, perspective, Stockfish spot re-analysis | **PASS** | 40s | RESULT: PASS |
| `data-tactics.mjs` | independent re-check of data/tactics.json: replay, mate/fork proof per answer, engine fields | **PASS** | 8s | 9053/9053 checks passed |
| `data-text.mjs` | curated Arabic texts cross-checked against the data they describe | **PASS** | 1s | data-text: 168 traps (168 with curated text), 68 curated course texts — 0 fail, 3 warn |
| `ui-analysis.mjs` | analysis board, play modes, endings, PGN import | **PASS** | 43s | ALL CHECKS PASSED (engine checks may be SKIPPED, see above) |
| `ui-core.mjs` | shell, library, lesson (learn / guided / exam), board input, layout at 3 viewports | **PASS** | 67s | ALL CHECKS PASSED |
| `ui-engine.mjs` | Stockfish WASM worker in real Chrome | **PASS** | 5s | all engine checks passed |
| `ui-home.mjs` | dashboard, review queue, mixed exam, progress, migration | **PASS** | 109s | ALL CHECKS PASSED |
| `ui-play.mjs` |  | **PASS** | 116s | ALL CHECKS PASSED |
| `ui-train.mjs` | training hub, trap modes (hunter, punish, escape, setup, radar) and one-move tactics | **PASS** | 118s | ALL CHECKS PASSED |
| `ui-traps.mjs` | trap encyclopedia, trap lesson, course trap sections | **PASS** | 110s | ALL CHECKS PASSED |
<!-- RESULTS:END -->

**Skipped checks (2, each at the three viewports).** They test states the final data no longer contains, so there was nothing
to exercise: the «غير موثّق بعد» banner (no line is unverified any more) and the post-opening block without engine data (every
end position has an evaluation). The in-browser engine checks ran; none was skipped.

## What was found and fixed by testing and review

- The first data build labelled almost every documented trap "refuted" because the bar was a full piece; thresholds and the
  re-anchoring rule were rewritten and documented (`DATA_SCHEMA.md` §4).
- Trap verdicts and course move tags disagreed for the same move (two different ways of measuring a loss). Both now use the
  evaluation of the position reached.
- Mined trap ids depended on build order, so a deeper engine pass silently attached written explanations to different
  traps. Ids are now derived from the position, and the builder refuses any text that mentions a move outside its record.
- The dashboard downloaded five course files (1.7 MB) on a first visit to learn one move. It now reads the manifest.
- 29 of the 46 legacy Fried Liver stories contained a wrong or unconditional claim and were rewritten after replaying each line.
- The coach repeated one generic sentence on every move of a line; a writer agent's brief claimed 11.Nd3 "closes the e-file"
  (it does not — the writer refused and wrote what the board shows).
- "Continue against the engine" could lose the verdict of a game: the browser engine runs one search at a time, and a late
  hint or live-evaluation request cancelled the final evaluation. The summary now asks again. The same investigation showed
  that the test itself was order-dependent (another mode can practise the same end position first); it now checks the logged
  event of that game.
- Layout: mistake ribbon covering the back rank, radar answers below the fold on phones, pinned board on very short phones,
  duplicated move names in plan cards, mixed numeral systems, English build diagnostics inside Arabic screens.

## Known limits — read before publishing

**Scope and delivery**
- Deployed to GitHub Pages on 2026-12-15 at the owner's request. The tests above ran against the local copy of exactly the
  files in that commit; the live URL was smoke-checked after publishing (see CHANGELOG.md → Hand-over).
- Verified in headless desktop Chrome only. Not yet run on a physical iPhone/Android device or in Safari/Firefox.

**Chess data**
- Standard engine depth is 18 (every position and stored move); depth 22 for the Fried Liver course, all trap positions and
  the flagged positions of the main curriculum; depth 26 for the Polerio/Bd7 study. The brief asked for 20–22 as the general
  standard — by that scale the remaining positions are still at "preliminary" depth. Raising all of them to 22 is about four more hours
  of local analysis (`analyze-deep.mjs`, measured rate ≈ 2 s per position) and can change a few borderline verdicts.
- Lines that are not `verified` are shown with a banner and are not part of the mandatory plan. They teach a move the engine
  rates more than a pawn worse than its best move, or end clearly worse for the student — they need a chess decision
  (replace the move or drop the line), not more computing.
- **The Fried Liver itself**: at depth 22 the engine rates 5…Nxd5 as a 0.9-pawn error (White about +1.2 afterwards). That is
  just under this project's 1.0-pawn bar for "verified mistake", so the namesake entry is published as a *practical trap*
  with that explanation and is not in the "punish" drill pool. The follow-up mistakes after 6.Nxf7 are verified and drilled.
- Frequencies come from one month of rated Lichess games (5.85 million games, November 2026, CC0). Rare positions and the
  highest rating bands have small samples; anything under 30 games is displayed as unknown, never estimated.
- Eight documented traps cite a source page that could not be opened during research (`sourceChecked: false`). The lines
  themselves are engine-checked; the trap screen says so.
- Model games exist for the courses that had PGN Mentor material; the others show an empty state.
- Trap coverage is uneven because nothing was invented to fill gaps: the Slav, Anti-London and Nimzo-Indian courses have no
  verified trap entry, and several courses have fewer than five. The numbers per course are in `OPENING_COVERAGE_REPORT.md`.
- 21 of 627 lines are held back as «قيد المراجعة» (listed with the move and the engine's alternative in
  `ENGINE_ANALYSIS_REPORT.md`).

**Application**
- The in-browser engine is the single-threaded lite build of Stockfish 18 (7 MB, loaded only on request). Strength labels in
  "continue against the engine" and the opponent profiles are approximate training settings, not ratings.
- Trap Hunter/Radar "look-alike" positions exist only where the data has one; sessions mix them in when available.
- Post-opening questions in the mixed exam are rare because few end positions have a clearly worse distractor.
- The analysis board has no variations (playing a different move truncates the line; the screen says so).
- PGN import guesses your colour from the username; with no match it assumes White and marks the game so you can flip it.

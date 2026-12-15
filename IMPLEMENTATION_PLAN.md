# Implementation plan

The upgrade was carried out in controlled phases. Each phase has an owner (a specialised agent), an output that can be checked
mechanically, and a review by the orchestrator against the real artefact (data file, screenshot, running page) — never against the
agent's own report. Phases 0–18 are complete in this build and it is deployed (last section). See TEST_REPORT.md for
evidence and limits and CHANGELOG.md for what changed.

## Ground rules (applied in every phase)

1. chess.js decides legality; Stockfish decides evaluation; the Lichess sample decides frequency. Text never overrides them.
2. Every stored fact carries its source and its limits (engine depth, sample size). Unknown stays unknown.
3. Content that is not verified is labelled and kept out of the mandatory curriculum and out of spaced repetition.
4. The site stays static (GitHub Pages), loads one course at a time, and runs the engine in the browser only on request.
5. Existing learner progress is migrated, never deleted.
6. The published repository is not touched until the owner decides: work happens in a separate folder, no commits, no pushes
   (the owner asked for merge and deployment on 2026-12-15).

## Phases

| # | Phase | Owner | Output | Check |
|---|---|---|---|---|
| 0 | Baseline snapshot and isolation | Orchestrator | `site-claude/` from commit `05301ef`; `build-claude/` for heavy local files | diff against the published commit |
| 1 | Audit | Orchestrator + UI audit agent | `AUDIT_REPORT.md`, `data-src/audit-legacy.json`, `data-src/ui-audit-baseline.md` | recomputed numbers equal the earlier audit; screenshots at 6 viewports |
| 2 | Architecture and contracts | Orchestrator | `ARCHITECTURE.md`, `DATA_SCHEMA.md`, `js/core/ids.js` | every later agent codes against these two documents |
| 3 | Position graph | Data engineering | `tools/build-graph.mjs` → `data-src/graph.json` | 627 paths replay; 5,553 positions; stable ids |
| 4 | Practical statistics | Data engineering | `tools/sample-lichess.mjs`, `tools/lichess-stats.mjs` | sample metadata stored; per-band counts sum correctly |
| 5 | Engine verification | Stockfish analysis | `tools/lib/engine.mjs`, `analyze-graph`, `analyze-extra`, `analyze-deep`, `analyze-polerio` → cache | binary hash; White-relative sign test; spot re-analysis by QA |
| 6 | Trap research | Chess research (2 agents) | `data-src/traps-research/*.json` with sources | every sequence replays; names only where a source uses them |
| 7 | Dataset build | Data engineering | `build-courses`, `build-traps`, `build-ends`, `build-games` → `data/` | independent QA suite (`tools/tests/data-*.mjs`) |
| 8 | Learning model | Learning/memory | `js/core/store.js`, `srs.js`, `mastery.js` | unit tests: scheduling, ladder, migration |
| 9 | Opponent and browser engine | Frontend | `js/core/opponent.js`, `engine.js` | unit tests + real-Chrome WASM test |
| 10 | Coach and overlays | Syrian Arabic coach | `js/core/coach.js`, `overlays.js` | geometry unit tests (incl. the 5.exd5 diagonal), sample review by the orchestrator |
| 11 | App shell, board, lesson | Frontend (core) | `index.html`, `css/app.css`, `js/core/{board,game,data,ui}.js`, `js/views/{openings,lesson}.js` | Playwright at 320/390/1440, keyboard move entry, illegal-move handling |
| 12 | Trap encyclopedia and trap training | Frontend | `js/views/traps.js` (list + trap lesson), `train.js` + `modes/` | Playwright flows per mode |
| 13 | Dashboard, review, exam, progress | Frontend | `js/views/home.js`, `review.js`, `exam.js`, `progress.js` | Playwright flows; migration from a seeded `naqla.v1` |
| 14 | Analysis board, continue-the-game, PGN import | Frontend | `js/views/analysis.js`, `games.js`, play modes | Playwright with the WASM engine |
| 15 | Arabic content pass | Syrian Arabic coach | `data-src/traps-text/*.json`, `data-src/curated/*.json` | facts cross-checked against `traps.json` by script |
| 16 | Fried Liver re-audit | Stockfish analysis + orchestrator | `FRIED_LIVER_CORRECTIONS.md` | all 46 paths listed before/after; Polerio/Bd7 study at depth 26 |
| 17 | Full test run and visual review | Independent QA + orchestrator | `TEST_REPORT.md`, screenshots | full suite once; orchestrator inspects screenshots |
| 18 | Reports and hand-over | Orchestrator | all `*.md` deliverables, `CHANGELOG.md` | generated reports rebuilt from final data |

## Order of risk

The plan front-loads what could invalidate everything else: legality (phase 1), engine sign/perspective (5), statistics provenance
(4). UI work starts only after the data contracts are frozen (2), so views never invent fields.

## Deployment (done 2026-12-15, on the owner's request)

1. The working folder was reviewed locally (`node tools/serve.mjs 4800` → http://localhost:4800) and the full suite run on it.
2. Its content replaced the repository tree on top of the parallel build's commit `f89b98a`, which stays in the history; the
   one-move tactics of that build were re-verified and merged in (CHANGELOG.md → "Merged from the parallel build").
3. Committed and pushed to `main`; GitHub Pages serves the static files as-is. No build step runs on the server.

The heavy inputs (`build-claude/`: engine binary, Lichess sample, engine cache) stay local; they are reproducible from the scripts
and are not needed to serve the site.

## Deferred / honest gaps

See the "Known limits" section of TEST_REPORT.md and CHANGELOG.md — anything not finished or not verified in this build is listed
there by name rather than hidden.

# Naqla Chess Academy — Architecture

Static site (GitHub Pages compatible). No server, no build step, no bundler: native ES modules, one vendored
rules library, one vendored WASM engine. Everything expensive (research, Stockfish, statistics) happens
**offline** in `tools/` and is shipped as versioned JSON.

```
offline (Node 24)                                   browser
┌──────────────────────────────┐                    ┌─────────────────────────────────────┐
│ data-src/legacy/lessons.js   │                    │ index.html  css/*.css               │
│ data-src/traps-research/*.json│  tools/*.mjs      │ js/main.js  (router, shell)         │
│ Lichess dump sample (CC0)    │ ───────────────►   │ js/core/*   (rules, board, data,    │
│ PGN Mentor games             │  data/*.json       │              store, srs, engine…)   │
│ Stockfish 18 (native, pinned)│  (versioned)       │ js/views/*  (one module per screen) │
└──────────────────────────────┘                    │ vendor/chess.js  vendor/stockfish/* │
                                                    └─────────────────────────────────────┘
```

## 1. Rules of the house

1. **chess.js is the only source of chess truth** (offline and in the browser, same version 1.4.0). Stored board
   snapshots are gone; every position is reconstructed from moves/FEN and validated.
2. **Stable IDs, never array indexes.** `js/core/ids.js` is shared by pipeline and browser:
   `posId(fen)` = `p` + base36(cyrb53(first four FEN fields)), `lineId(sans)`, trap ids are kebab-case slugs.
3. **All engine numbers are White-relative in data** (`cpW`, `mateW`). The UI converts to the student's point of
   view through one helper (`evalFor(color, e)`) and always labels whose advantage it is.
4. **Nothing invented.** A value that was not measured is `null`/absent and rendered as "غير معروف"; unverified
   content carries `status: "unverified"` and never enters mandatory training or the due queue.
5. **Lazy data.** First load = shell + manifest (< 150 KB). Course, trap and stats files load on demand and are
   cached by the browser; the 7 MB WASM engine loads only when a screen needs live analysis.
6. **Progress is local** (IndexedDB, localStorage fallback) and migrated, not replaced: legacy keys
   `naqla.v1` and `fried46-v1` are read, copied to `naqla.legacy-backup`, and left untouched.

## 2. Offline pipeline (`tools/`)

| Step | Script | Output |
|---|---|---|
| Legacy audit | `audit-legacy.mjs` | `data-src/audit-legacy.json` |
| Position graph | `build-graph.mjs` | `data-src/graph.json` |
| Game sample | `sample-lichess.mjs` | `../build-claude/lichess-YYYY-MM.txt.gz` (local only) |
| Move statistics + mistake mining | `lichess-stats.mjs` | `../build-claude/stats-raw.json`, `data-src/stats-meta.json` |
| Engine analysis (depth 18, every position and stored move) | `analyze-graph.mjs`, `analyze-extra.mjs` | `../build-claude/engine-cache.jsonl` (local only) |
| Deeper passes (depth 22: one course, trap positions, flagged positions; depth 26: Polerio/Bd7 study) | `analyze-deep.mjs`, `analyze-polerio.mjs` | same cache, `data-src/polerio-nodes.json` |
| Trap verification + ranking (+ curated text merge) | `build-traps.mjs` | `data/traps.json`, `data-src/traps-report.json` |
| One-move tactics (forks, mate in one) from the parallel build, re-verified with chess.js + Stockfish | `build-tactics.mjs` | `data/tactics.json`, `data-src/tactics-report.json` |
| Course datasets | `build-courses.mjs` | `data/manifest.json`, `data/course/<slug>.json`, `data/stats/<slug>.json` |
| End positions (features, candidates, threat search) | `build-ends.mjs --threats` | `ends` block inside each `data/course/<slug>.json` |
| Model games | `build-games.mjs` | `data/games/<slug>.json` |
| Reports | `build-reports.mjs` | `ENGINE_ANALYSIS_REPORT.md`, `FRIED_LIVER_CORRECTIONS.md`, `OPENING_COVERAGE_REPORT.md`, `TRAP_CATALOG.md`, `CHESS_RESEARCH_SOURCES.md` |
| Tests | `run-tests.mjs` (+ `tests/*.mjs`) | `TEST_REPORT.md` |

Build order: `build-traps` → `build-tactics` (independent) → `build-courses` → `build-ends --threats` → `build-games` → `build-reports` (traps first, because
courses link positions to trap ids).

Engine cache is append-only JSONL keyed by 4-field FEN; a record is reused only if it is at least as deep and
wide as requested and covers every required move. Re-running any step is idempotent.

## 3. Browser modules

```
js/core/ids.js        stable ids (shared with tools/)
js/core/data.js       manifest + lazy course/trap/stats loaders, graph queries
js/core/game.js       Game: thin controller over chess.js (moves, undo/redo, legal map, FEN/PGN)
js/core/board.js      Board: rendering, tap/drag input, promotion, orientation, annotation overlay
js/core/overlays.js   tactical geometry: attackers, legal captures, pins, hanging, forks, files, weak squares
js/core/coach.js      Syrian-Arabic generator: physical move description + position-specific facts
js/core/engine.js     Stockfish 18 WASM in a Worker (lazy, optional, fails soft)
js/core/opponent.js   adaptive opponent profiles (beginner/club/advanced/trap-aware/engine)
js/core/store.js      persistence + legacy migration
js/core/srs.js        FSRS scheduler
js/core/mastery.js    skill model, mastery ladder, daily plan
js/core/ui.js         DOM helpers, icons, modal/sheet, toast, eval formatting
js/core/pieces.js     piece sprite + Arabic piece names
js/core/boot.js       one-time start-up work (legacy progress migration)
js/views/*.js         one module per route, each exports `mount(el, params, query) -> unmount()`
js/views/sections/    course-page tabs (traps, mistakes, counter, plans, games, exam) and the post-opening block (ending)
js/views/modes/       one module per training mode on a shared session shell (`_session.js`)
js/views/modes/tactic.js  «ضربة بنقلة»: one-move tactics from data/tactics.json (lazy), items `tac:<id>`, no due date
```

### Routes (hash router in `js/main.js`)

| Route | View | Screen |
|---|---|---|
| `#/` | `home.js` | الرئيسية — dashboard, today's session |
| `#/openings`, `#/openings/:slug` | `openings.js` | الافتتاحيات — library, course page (sections A–H) |
| `#/lesson/:slug/:lineId?mode=learn\|guided\|exam` | `lesson.js` | Learn / Guided practice / Memory exam |
| `#/traps`, `#/traps/:id` | `traps.js` | موسوعة الفخاخ — encyclopedia, trap lesson |
| `#/train`, `#/train/:mode` | `train.js` + `modes/*.js` | التدريب — hunter, punish, tactic, escape, setup, radar, opponent, understand, continue, survival |
| `#/analysis` | `analysis.js` | التحليل — free board, live engine, overlays |
| `#/exam` | `exam.js` | اختبار شامل — mixed examination |
| `#/review` | `review.js` | مراجعة اليوم — due queue |
| `#/games` | `games.js` | مبارياتي — PGN import and opening report |
| `#/progress` | `progress.js` | تقدّمي — skills, coverage, history |

### Core contracts

```js
// game.js
class Game {
  constructor(fen?)                      // default start position
  static fromMoves(sans, fen?)           // throws on illegal SAN
  move(m)                                // m = SAN string | {from,to,promotion}; returns chess.js move or null
  undo(); redo(); reset(fen?)
  get fen(); get key(); get id()         // full FEN, 4-field key, posId
  get turn()                             // 'w' | 'b'
  legal()                                // Map<from, Array<{to, san, promotion?}>>
  history()                              // verbose moves played so far
  status()                               // {over, checkmate, stalemate, draw, check, reason}
  pgn(headers?)
  raw                                    // the chess.js instance (read-only use)
}

// board.js
class Board {
  constructor(el, {orientation='w', interactive=true, coords=true})
  set(fen, {last:[from,to]|null, animate=true})
  orient(color); flip()
  allow(legalMap|null)                   // which user moves are accepted; null = locked
  onMove = ({from,to,promotion,san}) => {}      // a legal user move (promotion already chosen)
  onReject = ({from,to}) => {}                  // user tried a move the rules forbid
  mark(layer, marks)                     // replace one named overlay layer; marks=[] clears it
  clearMarks()
}
// mark = {t:'arrow', from, to, k} | {t:'sq', sq, k} | {t:'badge', sq, k, text}
// k (kind) — colour is never the only signal, every kind has its own stroke style and icon:
//   'move'   green  solid arrow        ✓   recommended move
//   'threat' red    dashed arrow       ⚠   opponent threat
//   'trap'   orange dotted + ring      !   trap trigger
//   'guard'  blue   thin double line   ◆   defensive support
//   'combo'  purple solid, numbered    ①②  tactical combination steps
//   'key'    yellow square frame       ★   important square

// engine.js  (all scores White-relative)
engine.available                          // false until loaded; UI must work without it
engine.load() -> Promise<boolean>
engine.analyse(fen, {depth=14, multipv=3, ms}) -> {depth, lines:[{san, uci, cpW, mateW, pv:[san]}]}
engine.play(fen, {skill 0-20, ms}) -> {san, uci}
engine.stop()

// store.js
store.ready -> Promise
store.get(kind, id) / put(kind, id, value) / del(kind, id) / all(kind)   // kinds: item, log, day, game, fav, meta
store.settings / store.saveSettings(patch)   // {band:1400, speed:'all', minutes:30, repertoire:{w:[slug], b:[slug]}, …}

// mastery.js
record(event)     // {item, skill, ok, hints:0-3, ms, mode, at}; updates SRS card + mastery level + day log
dueItems(now) ; planSession(minutes) ; skillSummary() ; levelOf(itemId)
```

## 4. Learning model

- **Item** = the unit that is scheduled. `pos:<posId>` (one student decision: "in this position play …",
  shared by every line and transposition that passes through it), `trap:<trapId>`, `end:<posId>` (plan /
  conversion). A *line* is a view over its student positions; its mastery is derived, so the first six moves
  of a course are not drilled 46 times.
- **Skills** tracked separately: recall, recognition, execution, defence, strategy, conversion.
- **Ladder** (never skipped, never granted for watching): unseen → viewed → practiced → recalled →
  recognized (random position) → executed → retained (passed a spaced review ≥ 7 days later) → mastered
  (retained + stability ≥ 30 days + no hint in last 3 reviews).
- **Scheduler**: FSRS-5 with default parameters; grade derived from correctness, hint level and response time.
- **Migration**: `tools`-independent, runs in the browser once; documented in `DATA_SCHEMA.md §5`.

## 5. Opponent simulation

`opponent.js` chooses a reply for the non-student side:
1. position has Lichess statistics for the profile's rating band (n ≥ 30) → sample from the observed
   distribution (trap-aware profile removes moves tagged as mistakes; advanced uses the 1800–2200 bands);
2. else position is in the repertoire graph → weighted pick among stored replies;
3. else → live engine with profile-specific strength, or (engine unavailable) end of exercise with an explanation.
Profiles are labelled as approximate training profiles, never as Elo guarantees.

## 6. Deployment

`index.html` + `css/` + `js/` + `vendor/` + `data/` + fonts are the deployable set. `tools/`, `data-src/`,
tests and reports stay in the repository but are not referenced by the page. No keys or secrets exist anywhere.

# Audit report — Naqla Chess Academy (baseline `05301ef`)

Audited 2026-12-15 against the published repository at commit `05301ef` (the version served at the GitHub Pages URL).
Every number below was **recomputed** by `tools/audit-legacy.mjs` (output: `data-src/audit-legacy.json`) and by a headless-Chrome
audit (`data-src/ui-audit-baseline.md`, screenshots in `../build-claude/baseline-shots/`); nothing is copied from the earlier audit.

## 1. Chess data

| Item | Earlier audit | Recomputed | Verdict |
|---|---:|---:|---|
| Courses | 19 | **19** | confirmed |
| Training paths | 627 | **627** | confirmed |
| Stored half-moves | 13,440 | **13,440** | confirmed |
| Paths in the main curriculum | 546 | **546** | confirmed |
| Paths in additional openings | 81 | **81** | confirmed |
| Paths based on PGN Mentor games | 491 | **491** | confirmed |
| Paths based on Lichess opening references | 60 | **60** | confirmed |
| Paths with no source metadata | 76 | **76** | confirmed |
| Paths with move-by-move explanations | 46 | **46** (all in the Fried Liver course) | confirmed |
| Paths using generic coaching only | 581 | **581** | confirmed |
| Positions with more than one stored student response | 196 | **196** course-position pairs (204 if a position shared by two courses is counted in each) | confirmed |

Additional facts measured (not in the earlier audit):

- **Legality**: 0 illegal moves, 0 SAN mismatches, 0 mismatches between the stored board snapshots and the position rebuilt from
  the moves, 0 coordinate mismatches. Replayed with chess.js 1.4.0 in strict mode.
- **Graph**: the 627 paths visit **5,553 unique positions** joined by **5,673 moves**; **786** positions are reached by more than
  one path/move order (transpositions) and **453** are branching points. The old data stores each path as a flat list, so the same
  position is stored and trained several times with no shared progress.
- **Path shape**: 510 of 627 paths are 21–22 half-moves long; 24 paths are a strict prefix of another path; no duplicate paths.
- **Endings**: 2 paths end in checkmate, 10 in check; the rest stop in ordinary middlegame positions **with no explanation of what
  to do next**.
- **Evaluations**: the dataset contains **no engine evaluations at all** — no score, depth, engine version or best line for any
  move. No student move could be called "verified".
- **Statistics**: no move frequencies, rating bands or sample sizes. "Common" replies were asserted, not measured.
- **Traps**: no trap records; traps exist only implicitly inside a few Fried Liver paths.
- **Model games**: none stored (PGN Mentor paths keep a sample count and a label, not the games).

### Source classes

| Class | Paths | What the source actually supports |
|---|---:|---|
| PGN Mentor game collections | 491 | a common prefix of master games (stored prefix depth), then a continuation |
| Lichess opening reference | 60 | the named opening's reference moves, then an unsourced continuation |
| No source metadata | 76 | nothing — includes the whole Fried Liver course (46) |

## 2. Explanations

- 581 of 627 paths have no per-move explanation; the app falls back to one generic sentence per move type.
- In the 46 Fried Liver paths there are 1,036 stored sentences, only 201 distinct. **437 are template filler** produced from the
  move type, e.g. «تغيير مكان القطعة لتكمل خطة الخط…» or the self-contradicting «الخصم أخد بيدق من الخصم».
- **A false statement is repeated in 36 paths**: at 5.exd5 the text says the bishop's road to f7 «بيرجع ينفتح». After the capture
  a white pawn stands on d5, between c4 and f7 — the diagonal is still blocked. (Verified geometrically; the new coach has a
  regression test for exactly this sentence.)
- The text is formal-neutral Arabic mixed with notation; move instructions use square names only (no physical description).

## 3. Application

Measured in headless Chrome at 320×568, 360×800, 390×844, 430×932, 768×1024 and 1440×900.

| Area | Finding | Severity |
|---|---|---|
| Rules | No rules library. A move is accepted only if it equals the stored move; **an illegal move and a legal-but-different move get the same message and both count as an error** | high |
| Alternatives | A second good move is rejected unless another stored path happens to contain it | high |
| Opponent | Always plays the single stored reply — the "opponent" never deviates | high |
| Progress | Stored under `naqla.v1`, **keyed by array index** (`"courseIndex-lineIndex"`). Reordering or inserting a path silently re-maps or loses progress | high |
| Review | Whole-path scheduling only (a fixed-interval ladder); no per-position memory, no separation of skills | medium |
| Loading | `lessons.js` is **1.52 MB** (99 % of the transfer), parser-blocking, loaded before anything renders; all 19 courses parsed up front | high |
| Phone layout | At 320×568 the "next" button is 19 px below the fold; the path selector is 415 px of scrolling away; explanation starts 126 px below the board | high |
| Touch targets | 42–45 controls are under 44 px (default `min-height:42px`); board squares are 37 px at 320 and 42 px at 360 | medium |
| Coordinates | Board labels render at 6.4–8.6 px on phones | medium |
| Safe areas | No `viewport-fit=cover`, no `env(safe-area-inset-*)`, `100vh` instead of dynamic viewport units | medium |
| Keyboard | The board is rebuilt with `innerHTML` on every tap; **focus is lost after selecting a piece**, so a move cannot be completed by keyboard; all 64 squares are tab stops | high |
| Colour-only cues | Selected square, last move and hint arrow are distinguished by colour alone; no legal-move markers | medium |
| Engine | None in the browser; no analysis board; cannot continue a game after the line ends | high |
| Overlays | One arrow type; no threat / defence / trap / key-square layers | medium |
| What works | No horizontal overflow at any width; RTL and LTR isolation correct; board orientation and labels correct for Black; all icon buttons labelled; purple board and dark theme are coherent | — |

## 4. Gap against the brief

| Brief requirement | Baseline state |
|---|---|
| Trap-first curriculum, trap library, tiers, frequencies | absent |
| Verified engine data with version/depth/PV | absent |
| Rating-band statistics | absent |
| Position graph with transpositions | absent (flat paths) |
| Adaptive opponent | absent (single stored reply) |
| 12 training modes | 3 (learn, practise, review) |
| Post-opening analysis | absent |
| Per-position spaced repetition, mastery ladder | absent (per path) |
| Stable identifiers, safe migration | absent (index keys) |
| Syrian-dialect, position-specific coaching | 46 of 627 paths, 42 % template filler, one repeated factual error |
| Analysis board, continue-the-game | absent |
| PGN import | absent |
| Automated tests | none in the repository |

## 5. What was reusable

- The 627 paths themselves: legal, well-formed, and a good coverage skeleton — kept as the seed of the position graph.
- The visual identity (dark UI, purple board, piece set, fonts) — kept.
- Course metadata (names, rating ranges, cues) — kept.
- Existing progress under `naqla.v1` / `fried46-v1` — migrated, never deleted (see DATA_SCHEMA.md → migration).

## 6. Environment findings that shaped the plan

- **Lichess Opening Explorer** (`explorer.lichess.ovh`) answers anonymous requests with **HTTP 401** (checked 2026-12-15), so it
  cannot be used from a static site or an unattended script. Statistics were therefore computed from the public CC0 database dump
  (see CHESS_RESEARCH_SOURCES.md).
- The working copy of the repository on this machine (`Desktop\chess\site`) had **uncommitted work in progress from another tool
  session** when this audit started. To avoid overwriting it, all work described in these reports was done in a separate folder,
  a separate working folder created from the `05301ef` snapshot, and merged into the repository only when the owner asked
  for it (see CHANGELOG.md → Hand-over).

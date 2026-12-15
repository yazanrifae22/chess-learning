# Engine analysis report

Generated 2026-12-15 by `node tools/build-reports.mjs` from the Stockfish cache. Numbers below are measured, not estimated.

## Reproduction

| Item | Value |
|---|---|
| Engine | Stockfish 18, official `sf_18` release, `stockfish-windows-x86-64-avx2.exe` |
| Binary check | release ZIP SHA-256 `6f6c272ebd6ea594377715235c8a7326f75940ef4f4f856f45106028fe6ae900` = digest published by the GitHub release API; EXE SHA-256 `c86215fa1977d53b82ed854540a4c7b025be4cd042276c85ba3de53fb9118911` |
| Settings | 1 thread, 64 MB hash, `ucinewgame` before every search (independent, repeatable searches) |
| Width | MultiPV 4 (5 for the Polerio study) + a restricted `searchmoves` search for every stored/played move outside the MultiPV set |
| Rules library | chess.js 1.4.0 (positions reconstructed from moves, never from snapshots) |
| Position key | first four FEN fields; en-passant square only when a capture is legal |
| Perspective | every stored score is **White-relative**; the app converts to the student's side in one place |

```
node tools/build-graph.mjs                         # lessons -> position graph
node tools/analyze-graph.mjs --depth 18            # every course position (+ every stored move)
node tools/analyze-extra.mjs --phase traps         # researched trap sequences
node tools/analyze-extra.mjs --phase mined         # frequent off-book positions from the Lichess sample
node tools/analyze-extra.mjs --phase moves         # frequent off-book moves at course positions
node tools/analyze-extra.mjs --phase traps2        # look-alike / resistance positions for traps
node tools/analyze-polerio.mjs --depth 26          # the Polerio/Bd7 study
node tools/analyze-deep.mjs --what course:fried-liver --depth 22
node tools/analyze-deep.mjs --what traps --depth 22      # before / after-mistake / after-punishment position of every trap
node tools/analyze-deep.mjs --what flagged --depth 22    # main curriculum: unstable positions, student moves losing >= 60 cp, line ends
node tools/analyze-deep.mjs --what missing --depth 22    # stored moves whose position was deepened without them
node tools/build-traps.mjs && node tools/build-courses.mjs && node tools/build-ends.mjs --threats --depth 16 \
  && node tools/build-games.mjs && node tools/build-reports.mjs
```
The cache (`../build-claude/engine-cache.jsonl`) is append-only and keyed by position; a record is reused only when it is at
least as deep and as wide as requested and already contains every required move.

## Totals

- Positions analysed: **11715** (+ 16 terminal positions decided by the rules library).
- Nodes searched: **35.51 billion**; engine time **29.3 CPU-hours**.
- Completed depth (minimum over all lines of a record): depth 16: 515 · depth 18: 8909 · depth 22: 2278 · depth 26: 13.
- Stability of the best move over the last three iterations: stable: 8911 · move-changed: 2710 · eval-swing: 94.
  "move-changed", "eval-swing" and "restricted-search-disagrees" positions are flagged in the data (`u`) and shown as «تقييم غير مستقر» in the app.

**Depth is not proof.** Depth 18 is the screening level of this dataset; traps, the Fried Liver course, the flagged positions of the
main curriculum and the Polerio study were re-searched deeper (see the depth histogram and the dedicated reports). A PV is a plausible line, not a forced one.

## Per course

Student moves are tagged by the mover's loss against the best move: best ≤ 10 cp · ok ≤ 50 · inaccuracy ≤ 100 · mistake ≤ 250 · blunder > 250.
A line is **verified** when every position on it is analysed at depth ≥ 18, no student move loses more than 100 cp and the final
position is not worse than −1.50 for the student. Only verified lines of the main curriculum are mandatory.

| Course | Lines | Verified | Review | Unverified | Positions | Student moves best / ok / inacc / mistake / blunder / n.a. | Unstable positions |
|---|---:|---:|---:|---:|---:|---|---:|
| Fried Liver Attack | 46 | 46 | 0 | 0 | 448 | 198 / 10 / 0 / 0 / 0 / 0 | 75 |
| Vienna Gambit | 50 | 44 | 6 | 0 | 582 | 201 / 62 / 10 / 5 / 2 / 0 | 73 |
| Sicilian Alapin | 60 | 60 | 0 | 0 | 528 | 218 / 46 / 0 / 0 / 0 / 0 | 86 |
| French Advance | 45 | 45 | 0 | 0 | 386 | 134 / 38 / 9 / 0 / 0 / 0 | 61 |
| Caro-Kann Advance | 50 | 49 | 1 | 0 | 573 | 227 / 47 / 6 / 1 / 0 / 0 | 72 |
| Caro-Kann Defense | 100 | 100 | 0 | 0 | 1174 | 431 / 95 / 4 / 0 / 0 / 0 | 202 |
| Slav Defense | 80 | 79 | 1 | 0 | 698 | 298 / 47 / 6 / 1 / 0 / 0 | 130 |
| Polerio Defense | 35 | 30 | 5 | 0 | 289 | 93 / 35 / 11 / 4 / 0 / 0 | 39 |
| Anti-London | 40 | 40 | 0 | 0 | 372 | 134 / 37 / 3 / 0 / 0 / 0 | 88 |
| Budapest Gambit | 40 | 39 | 1 | 0 | 370 | 147 / 35 / 5 / 1 / 0 / 0 | 61 |
| Italian Game | 9 | 8 | 1 | 0 | 206 | 44 / 14 / 5 / 1 / 0 / 0 | 56 |
| Ruy Lopez | 9 | 9 | 0 | 0 | 164 | 49 / 10 / 1 / 0 / 0 / 0 | 40 |
| Queen’s Gambit | 9 | 8 | 1 | 0 | 250 | 62 / 10 / 0 / 1 / 0 / 0 | 79 |
| London System | 9 | 5 | 4 | 0 | 197 | 35 / 20 / 3 / 4 / 0 / 0 | 52 |
| English Opening | 9 | 9 | 0 | 0 | 165 | 42 / 11 / 1 / 0 / 0 / 0 | 57 |
| Sicilian Defense | 9 | 9 | 0 | 0 | 196 | 48 / 11 / 1 / 0 / 0 / 0 | 50 |
| French Defense | 9 | 8 | 1 | 0 | 169 | 43 / 8 / 0 / 1 / 0 / 0 | 36 |
| King’s Indian Defense | 9 | 9 | 0 | 0 | 134 | 35 / 13 / 0 / 0 / 0 / 0 | 41 |
| Nimzo-Indian Defense | 9 | 9 | 0 | 0 | 133 | 36 / 15 / 0 / 0 / 0 / 0 | 40 |

## Lines held back for review (25 findings)

| Course | Line | Move | Problem | Engine's move | Note |
|---|---|---|---|---|---|
| Vienna Gambit | 11-29 · الأخذ على d5 الأخذ على d5 · 1 · Bb4 Bd2 | 9.Nce2 | 184 cp | Be2 (+0.04 W) | student move loses > 100 cp |
| Vienna Gambit | 11-29 · الأخذ على d5 الأخذ على d5 · 1 · Bb4 Bd2 | 11.Nh3 | 108 cp | Qb3 (-2.39 W) | student move loses > 100 cp |
| Vienna Gambit | 11-29 · الأخذ على d5 الأخذ على d5 · 1 · Bb4 Bd2 | final position | -3.47 for the student | — | final position is clearly worse for the student |
| Vienna Gambit | 11-35 · قبول الغامبيت قبول الغامبيت · 3 · Bb4 Bxf4 | 11.Be2 | 109 cp | e6 (+2.82 W) | student move loses > 100 cp |
| Vienna Gambit | 11-36 · قبول الغامبيت قبول الغامبيت · 4 · Ng8 d4 | 8.exd6 | 393 cp | Nd5 (+4.16 W) | student move loses > 100 cp |
| Vienna Gambit | 11-37 · قبول الغامبيت قبول الغامبيت · 5 · Bc5 d4 | 9.O-O | 415 cp | Bxh7+ (+5.94 W) | student move loses > 100 cp |
| Vienna Gambit | 11-43 · الدفاع الهادئ الدفاع الهادئ · 6 · Nc6 Bb5 | 11.Qc3 | 229 cp | fxe5 (+3.80 W) | student move loses > 100 cp |
| Vienna Gambit | 11-48 · الأحصنة الأربعة الأحصنة الأربعة · 3 · d6 exd6 | 8.exd6 | 141 cp | Bc4 (+1.82 W) | student move loses > 100 cp |
| Caro-Kann Advance | 14-24 · هجوم فان دير فيل هجوم فان دير فيل · 10 · cxd4 Nxd4 | 9.Qd2 | 132 cp | h4 (+0.63 W) | student move loses > 100 cp |
| Slav Defense | 15-20 · السلافي الرئيسي السلافي الرئيسي · 21 · Nh4 Bg6 | 9…Qxd4 | 166 cp | exd4 (+0.45 W) | student move loses > 100 cp |
| Slav Defense | 15-20 · السلافي الرئيسي السلافي الرئيسي · 21 · Nh4 Bg6 | final position | -1.87 for the student | — | final position is clearly worse for the student |
| Polerio Defense | 16-8 · مطاردة الحصان مطاردة الحصان · 9 · Nf3 Bc5 | 9…Bc5 | 108 cp | e4 (-0.09 W) | student move loses > 100 cp |
| Polerio Defense | 16-11 · مطاردة الحصان مطاردة الحصان · 12 · O-O O-O | 8…Bc5 | 108 cp | h6 (+0.02 W) | student move loses > 100 cp |
| Polerio Defense | 16-12 · مطاردة الحصان مطاردة الحصان · 13 · d3 O-O | 8…Bc5 | 108 cp | h6 (+0.02 W) | student move loses > 100 cp |
| Polerio Defense | 16-26 · صدّ الكشّ بالفيل صدّ الكشّ بالفيل · 5 · Bxd7+ Qxd7 | 9…O-O | 118 cp | Nxd5 (-0.59 W) | student move loses > 100 cp |
| Polerio Defense | 16-33 · الدفاع الهادئ الدفاع الهادئ · 5 · Nf3 Bg4 | 7…Bg4 | 178 cp | e4 (-0.36 W) | student move loses > 100 cp |
| Polerio Defense | 16-33 · الدفاع الهادئ الدفاع الهادئ · 5 · Nf3 Bg4 | final position | -2.53 for the student | — | final position is clearly worse for the student |
| Budapest Gambit | 18-25 · هجوم أليخين هجوم أليخين · 1 · Nd2 Qe7 | 9…Bc5 | 152 cp | Nc5 (-0.31 W) | student move loses > 100 cp |
| Italian Game | 1-6 ·  إيفانز المرفوض · بافلوف | 7.d4 | 143 cp | Be2 (-0.34 W) | student move loses > 100 cp |
| Queen’s Gambit | 3-4 ·  المقبول · مناورة فلور | 9.Rd1 | 103 cp | Nc3 (+0.60 W) | student move loses > 100 cp |
| London System | 4-2 ·  ضغط الوزير | 8.Qc1 | 192 cp | Qxf5 (+1.87 W) | student move loses > 100 cp |
| London System | 4-3 ·  البيدق المسموم · مطاردة الوزير | 7.Rb1 | 140 cp | a3 (+2.72 W) | student move loses > 100 cp |
| London System | 4-5 ·  جوبافا · تبييتان متعاكسان | 7.e4 | 163 cp | e3 (-0.26 W) | student move loses > 100 cp |
| London System | 4-7 ·  لندن · مناورة الحصان إلى c4 | 10.a4 | 218 cp | dxc5 (+2.56 W) | student move loses > 100 cp |
| French Defense | 8-6 ·  شتاينتز · هجوم المركز | 9…f6 | 127 cp | Qb6 (-0.32 W) | student move loses > 100 cp |

These lines stay in the library with a visible «قيد المراجعة» banner that names the weak move and the engine's alternative;
they are excluded from the mandatory curriculum and from the review queue.

## Known limits

- Single-thread fixed-depth searches are repeatable but shallow by modern standards; evaluations within ±0.3 should be read as "equal".
- Mate distances come from the engine and are exhaustively re-proved only for mates in ≤ 3 (see TEST_REPORT.md).
- No tablebase or opening book was used.

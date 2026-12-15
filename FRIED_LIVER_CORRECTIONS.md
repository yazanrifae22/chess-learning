# Fried Liver course — re-analysis and corrections

Generated 2026-12-15. Engine: Stockfish 18 (see ENGINE_ANALYSIS_REPORT.md); every position of the 46 paths analysed at depth ≥ 18,
MultiPV 4, plus a restricted search for each course move outside the MultiPV set. Evaluations are from White's side (the student).

## Summary

- **Moves**: all 46 paths replay legally. No White move in any path loses more than 0.50 against the engine's first choice
  (46 of 46 paths verified). Nothing had to be replaced; 36 paths carry notes below.
- **The Fried Liver is not a forced win.** After 5…Nxd5 the engine's best for White is about +1.18 — a clear advantage, not a win.
  The course text was rewritten to say so. What makes it a great practical weapon is measured: 5…Nxd5 is played by
  63% of 1000–1199 players, 36% of 1400–1599 players, 12% of 1800–1999 players.
- **Explanations (before)**: 1036 stored sentences; **437** were template filler (e.g. «تغيير مكان القطعة لتكمل خطة الخط…»,
  «الخصم أخد بيدق من الخصم»), and **36** paths repeated a false statement at 5.exd5 («طريق الفيل باتجاه f7 بيرجع ينفتح» — the pawn
  that just landed on d5 still blocks the c4–f7 diagonal).
- **Explanations (after)**: the stored template text is no longer shipped. Every move is explained from the actual position by
  `js/core/coach.js` (physical move description relative to the board orientation, legal attacks/defences/pins, blockers on lines,
  engine verdict, measured opponent replies), plus curated coach notes where they exist. A regression test fails the build if the
  5.exd5 explanation ever claims the diagonal is open.

## All 46 paths — before and after

"Worst White move" = the largest loss of any White move on the path. "Opponent errors punished" = Black moves that lose ≥ 1.00.
"Old text" = template sentences / total sentences in the legacy explanations.

| # | Family | Plies | Worst White move | Opponent errors punished | Final eval (White) | Old text: template / total | Status |
|---:|---|---:|---|---|---:|---|---|
| 1 | Fried Liver | 25 | 9.O-O −0.08 | 10…Nxc2 (−2.43), 11…Nxa1 (−4.71) | +8.41 | 8/25 + false diagonal claim | verified |
| 2 | Fried Liver | 23 | 12.d3 −0.14 | 7…Qf6 (−1.55) | +2.46 | 9/23 + false diagonal claim | verified |
| 3 | Fried Liver | 17 | 1.e4 −0.00 | 7…Ke8 (−1.65), 8…Nd4 (−mate) | mate for White | 2/17 + false diagonal claim | verified |
| 4 | Fried Liver | 21 | 1.e4 −0.00 | 7…Ke8 (−1.65) | +2.36 | 6/21 + false diagonal claim | verified |
| 5 | Fried Liver | 21 | 1.e4 −0.00 | 10…Kd7 (−1.06) | +2.86 | 4/21 + false diagonal claim | verified |
| 6 | Fried Liver | 21 | 1.e4 −0.00 | — | +1.74 | 6/21 + false diagonal claim | verified |
| 7 | Fried Liver | 23 | 9.O-O −0.08 | — | +1.33 | 6/23 + false diagonal claim | verified |
| 8 | Fried Liver | 19 | 1.e4 −0.00 | 7…Kg8 (−mate) | mate for White | 4/19 + false diagonal claim | verified |
| 9 | Polerio / c6 | 23 | 8.Be2 −0.18 | — | -0.12 | 10/23 + false diagonal claim | verified |
| 10 | Polerio / c6 | 23 | 8.Be2 −0.18 | — | -0.18 | 9/23 + false diagonal claim | verified |
| 11 | Polerio / c6 | 23 | 8.Be2 −0.18 | — | -0.12 | 10/23 + false diagonal claim | verified |
| 12 | Polerio / c6 | 29 | 10.O-O −0.24 | — | +0.99 | 15/29 + false diagonal claim | verified |
| 13 | Polerio / c6 | 23 | 10.O-O −0.24 | — | +0.23 | 10/23 + false diagonal claim | verified |
| 14 | Polerio / c6 | 21 | 10.O-O −0.24 | — | -0.28 | 8/21 + false diagonal claim | verified |
| 15 | Polerio / c6 | 27 | 8.Be2 −0.18 | — | +0.60 | 15/27 + false diagonal claim | verified |
| 16 | Polerio / c6 | 27 | 8.Be2 −0.18 | — | +0.84 | 15/27 + false diagonal claim | verified |
| 17 | Polerio / Bd7 | 25 | 8.O-O −0.09 | — | +0.39 | 10/25 + false diagonal claim | verified |
| 18 | Polerio / Bd7 | 21 | 11.Nd3 −0.03 | — | +0.38 | 10/21 + false diagonal claim | verified |
| 19 | Polerio / Bd7 | 21 | 1.e4 −0.00 | — | +0.68 | 8/21 + false diagonal claim | verified |
| 20 | Polerio / Bd7 | 23 | 1.e4 −0.00 | — | +0.92 | 11/23 + false diagonal claim | verified |
| 21 | Polerio / Bd7 | 21 | 8.O-O −0.09 | — | +0.76 | 8/21 + false diagonal claim | verified |
| 22 | Polerio / Bd7 | 23 | 8.O-O −0.09 | — | +1.71 | 9/23 + false diagonal claim | verified |
| 23 | Fritz | 21 | 1.e4 −0.00 | — | +0.66 | 8/21 + false diagonal claim | verified |
| 24 | Fritz | 23 | 1.e4 −0.00 | — | +1.31 | 9/23 + false diagonal claim | verified |
| 25 | Fritz | 21 | 8.O-O −0.09 | — | +1.16 | 8/21 + false diagonal claim | verified |
| 26 | Fritz | 25 | 13.Be3 −0.12 | — | +1.20 | 11/25 + false diagonal claim | verified |
| 27 | Fritz | 17 | 9.d4 −0.19 | — | +2.09 | 5/17 + false diagonal claim | verified |
| 28 | Fritz | 17 | 1.e4 −0.00 | — | +1.51 | 6/17 + false diagonal claim | verified |
| 29 | Fritz | 23 | 1.e4 −0.00 | — | +1.74 | 11/23 + false diagonal claim | verified |
| 30 | Ulvestad | 23 | 8.d4 −0.04 | — | +0.49 | 10/23 + false diagonal claim | verified |
| 31 | Ulvestad | 27 | 10.Bxc6+ −0.03 | 7…Qd8 (−1.39) | +2.71 | 15/27 + false diagonal claim | verified |
| 32 | Ulvestad | 25 | 1.e4 −0.00 | 7…Qd8 (−1.39) | +3.50 | 14/25 + false diagonal claim | verified |
| 33 | Ulvestad | 27 | 10.Be3 −0.17 | — | +1.94 | 13/27 + false diagonal claim | verified |
| 34 | Ulvestad | 23 | 1.e4 −0.00 | — | +1.68 | 9/23 + false diagonal claim | verified |
| 35 | Ulvestad | 13 | 1.e4 −0.00 | — | +0.67 | 2/13 + false diagonal claim | verified |
| 36 | Ulvestad | 21 | 1.e4 −0.00 | — | +2.48 | 10/21 + false diagonal claim | verified |
| 37 | Traxler | 29 | 13.Qxf7+ −0.04 | 12…Qf6 (−2.21) | +4.28 | 14/29 | verified |
| 38 | Traxler | 21 | 9.Kg1 −0.10 | 6…Bxf2+ (−2.03), 9…Qxg5 (−1.08) | +5.04 | 9/21 | verified |
| 39 | Traxler | 27 | 1.e4 −0.00 | 6…h6 (−1.91) | +6.93 | 16/27 | verified |
| 40 | Traxler | 21 | 7.exd5 −0.18 | 7…Bxf2+ (−1.58), 9…Qxg5 (−1.08) | +5.04 | 9/21 | verified |
| 41 | Traxler | 25 | 7.exd5 −0.18 | 9…Bxf2+ (−1.15) | +3.26 | 12/25 | verified |
| 42 | Traxler | 23 | 9.Nc3 −0.24 | — | +1.12 | 12/23 | verified |
| 43 | Traxler | 23 | 12.Qd1 −0.29 | 8…Bg4 (−3.14) | +4.60 | 12/23 | verified |
| 44 | Ponziani-Steinitz | 17 | 1.e4 −0.00 | 4…Nxe4 (−1.81) | +3.37 | 6/17 | verified |
| 45 | Ponziani-Steinitz | 25 | 13.Nbd2 −0.21 | 4…Nxe4 (−1.81), 9…Nf5 (−1.20) | +3.37 | 15/25 | verified |
| 46 | Ponziani-Steinitz | 19 | 1.e4 −0.00 | 4…Nxe4 (−1.81), 7…Nf5 (−1.10) | +4.18 | 8/19 | verified |

## Notes per path

### Path 1 · Fried Liver · الخط الرئيسي — شوكة c2
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nb4 9.O-O c6 10.d4 Nxc2 11.dxe5 Nxa1 12.Nxd5 cxd5 13.Rd1`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 2 · Fried Liver · الوزير يدافع f6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Qf6 8.Bxd5+ Be6 9.Bxc6 bxc6 10.Qxc6 Bd6 11.Nc3 Rhf8 12.d3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 3 · Fried Liver · الملك يعود e8 — مات
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5 Nd4 9.Qf7#`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 4 · Fried Liver · الملك يعود e8 — دفاع الوزير
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5 Qf6 9.Bxc6+ bxc6 10.Qh5+ g6 11.Qe2`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 5 · Fried Liver · الحصان إلى e7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Ne7 9.d4 c6 10.dxe5 Kd7 11.Bg5`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 6 · Fried Liver · الحصان إلى d4
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nd4 9.Bxd5+ Kd6 10.Qd1 c6 11.Be4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 7 · Fried Liver · الوزير f6 بعد d4
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nb4 9.O-O c6 10.d4 Qf6 11.Qd1 exd4 12.Ne4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 8 · Fried Liver · الملك يهرب g8 — مات
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Kg8 8.Qxd5+ Qxd5 9.Bxd5+ Be6 10.Bxe6#`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 9 · Polerio / c6 · الفيل يأخذ الحصان
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bxh3 10.gxh3 Bc5 11.O-O O-O 12.Nc3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |
| final position | slightly worse for White (-0.12) | -0.12 (White) | **kept** as a "strong defence" example: it shows Black's best play, not a White win | — | Stockfish 18 | verified |

### Path 10 · Polerio / c6 · الفيل c5 والتبييت
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bc5 10.O-O O-O 11.d3 Nb7 12.Nc3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |
| final position | slightly worse for White (-0.18) | -0.18 (White) | **kept** as a "strong defence" example: it shows Black's best play, not a White win | — | Stockfish 18 | verified |

### Path 11 · Polerio / c6 · الفيل c5 ثم يأخذ h3
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bc5 10.O-O Bxh3 11.gxh3 O-O 12.Nc3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |
| final position | slightly worse for White (-0.12) | -0.12 (White) | **kept** as a "strong defence" example: it shows Black's best play, not a White win | — | Stockfish 18 | verified |

### Path 12 · Polerio / c6 · الفيل d6 — هجوم الوزير
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bd6 10.O-O Bxh3 11.gxh3 Qd7 12.Bg4 Nxg4 13.Qxg4 f5 14.Qg6+ Kd8 15.d3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 13 · Polerio / c6 · الفيل d6 والتبادل
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bd6 10.O-O Bxh3 11.gxh3 O-O 12.Nc3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 14 · Polerio / c6 · الفيل d6 والتبييت
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bd6 10.O-O O-O 11.Nc3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |
| final position | slightly worse for White (-0.28) | -0.28 (White) | **kept** as a "strong defence" example: it shows Black's best play, not a White win | — | Stockfish 18 | verified |

### Path 15 · Polerio / c6 · الوزير d5 والفيل c5
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bxh3 10.gxh3 Qd5 11.O-O Bc5 12.Nc3 Qe6 13.Bg4 Nxg4 14.hxg4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 16 · Polerio / c6 · الوزير d5 والفيل d6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nh3 Bxh3 10.gxh3 Qd5 11.O-O Bd6 12.Nc3 Qe6 13.Bg4 Nxg4 14.hxg4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 17 · Polerio / Bd7 · الخط الرئيسي
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Bd6 8.O-O O-O 9.Bxd7 Qxd7 10.Nc3 c6 11.dxc6 Nxc6 12.d3 Nd4 13.Qd1`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 18 · Polerio / Bd7 · Be7 والحصان يأخذ d5
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 Nxd5 9.Bxd7+ Qxd7 10.Nxe5 Qe6 11.Nd3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 19 · Polerio / Bd7 · Be7 والتبييت
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 O-O 9.Bxd7 Qxd7 10.Nxe5 Qxd5 11.O-O`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 20 · Polerio / Bd7 · Be7 ودفع e4
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 e4 9.Ne5 O-O 10.Nxd7 Nxd7 11.Qxe4 Nf6 12.Qf3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 21 · Polerio / Bd7 · Bd6 والحصان يأخذ d5
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Bd6 8.O-O Nxd5 9.d4 Bxb5 10.Qxb5+ c6 11.Qe2`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 22 · Polerio / Bd7 · الحصان يسترجع d7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Bd6 8.O-O O-O 9.Bxd7 Nxd7 10.Ne4 b6 11.Nxd6 cxd6 12.c4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 23 · Fritz · الخط الرئيسي
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 b5 7.Bf1 Nxd5 8.cxd4 Qxg5 9.Bxb5+ Kd8 10.O-O Bb7 11.Qf3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 24 · Fritz · الحصان f5 ثم h6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 Nf5 7.d3 h6 8.Nf3 Bd6 9.O-O O-O 10.Re1 Re8 11.Nbd2 a6 12.Bb3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 25 · Fritz · الحصان f5 ثم Bd6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 Nf5 7.d3 Bd6 8.O-O O-O 9.Ne4 Nxe4 10.dxe4 Nh4 11.Qh5`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 26 · Fritz · الحصان f5 ثم d6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 Nf5 7.d3 Nd6 8.Bb3 Be7 9.O-O O-O 10.h3 h6 11.Nf3 e4 12.dxe4 Ndxe4 13.Be3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 27 · Fritz · b5 ثم Nf5 ثم Nd7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 b5 7.Bf1 Nf5 8.Bxb5+ Nd7 9.d4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 28 · Fritz · b5 ثم Nf5 ثم Bd7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 b5 7.Bf1 Nf5 8.Bxb5+ Bd7 9.Qa4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 29 · Fritz · b5 ثم h6
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 b5 7.Bf1 h6 8.cxd4 hxg5 9.dxe5 Nxd5 10.Bxb5+ Bd7 11.Bxd7+ Qxd7 12.O-O`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 30 · Ulvestad · الخط الرئيسي
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Nxd5 7.Bxb5 Bb7 8.d4 exd4 9.O-O Be7 10.Qh5 g6 11.Qh6 Qd7 12.Re1`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 31 · Ulvestad · الوزير يأخذ d5 ثم d8
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Qxd5 7.Nc3 Qd8 8.Bxb5 Bb7 9.Qe2 Bd6 10.Bxc6+ Bxc6 11.Nxf7 Kxf7 12.Qc4+ Kg6 13.Qxc6 Qe8 14.Qc4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 32 · Ulvestad · الوزير d8 ثم Bd7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Qxd5 7.Nc3 Qd8 8.Bxb5 Bd7 9.Bc4 Be6 10.Nxe6 fxe6 11.Bb5 Qd6 12.Qf3 Nd5 13.Ne4`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 33 · Ulvestad · الوزير c5 ثم Bb7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Qxd5 7.Nc3 Qc5 8.Bxb5 Bb7 9.d3 h6 10.Be3 Qd6 11.Nge4 Nxe4 12.dxe4 O-O-O 13.Qxd6 Rxd6 14.f3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 34 · Ulvestad · الوزير c5 ثم Bd7
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Qxd5 7.Nc3 Qc5 8.Bxb5 Bd7 9.d3 h6 10.Nge4 Nxe4 11.dxe4 Rd8 12.O-O`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 35 · Ulvestad · الانتقال إلى Fritz
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Nd4 7.c3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |

### Path 36 · Ulvestad · h6 — تضحية واسترجاع
`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 h6 7.Nxf7 Kxf7 8.dxc6 Qd5 9.Qf3 e4 10.Qb3 Qxb3 11.axb3`

| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |
|---|---|---|---|---|---|---|
| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | +0.24 (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test `unit-coach` | corrected |


## Polerio / Bd7 study (legacy path 18)

`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 Nxd5 9.Bxd7+ Qxd7 10.Nxe5 Qe6 11.Nd3`

**P6 after 5...Na5 (White to move)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Bb5+ | +0.10 | 0.00 | Bb5+ c6 dxc6 bxc6 Bd3 Nd5 Nf3 |
| d3 | -0.17 | 0.27 | d3 h6 Nf3 e4 Nd4 Bc5 c3 |
| b3 | -0.74 | 0.84 | b3 h6 Nf3 e4 Ne5 Bd6 Bb5+ |
| Be2 | -0.94 | 1.04 | Be2 h6 Nf3 e4 Ne5 Qxd5 f4 |
| Qe2 | -1.03 | 1.13 | Qe2 Nxc4 Qxc4 Qxd5 Qxd5 Nxd5 d3 |

**P7 after 6.Bb5+ Bd7** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Qe2 | +0.41 | 0.00 | Qe2 Bd6 Bxd7+ Qxd7 Nc3 c6 dxc6 |
| Be2 | 0.00 | 0.41 | Be2 Nxd5 d4 Be7 Nf3 exd4 Qxd4 |
| Nc3 | -0.17 | 0.58 | Nc3 Bxb5 Nxb5 Nxd5 Qf3 Qxg5 Qxd5 |
| Bxd7+ | -0.40 | 0.81 | Bxd7+ Qxd7 O-O O-O-O d4 Nxd5 dxe5 |
| a4 | -0.53 | 0.94 | a4 a6 Be2 Nxd5 d4 Bb4+ c3 |

**P8 after 7.Qe2 Be7** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Nf3 | +0.37 | 0.00 | Nf3 Nxd5 Nxe5 c6 Bd3 Be6 O-O |
| Nc3 | +0.29 | 0.08 | Nc3 Bxb5 Qxb5+ c6 dxc6 Nxc6 O-O |
| O-O | +0.08 | 0.29 | O-O Nxd5 Nf3 c6 Qxe5 O-O Bd3 |
| Bxd7+ | -0.11 | 0.48 | Bxd7+ Qxd7 c4 c6 d4 exd4 Bd2 |
| Bd3 | -0.22 | 0.59 | Bd3 O-O Nc3 h6 Nf3 Re8 O-O |

**P9 after 8.Nf3 Nxd5** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Bxd7+ | +0.35 | 0.00 | Bxd7+ Qxd7 Nxe5 Qe6 Nd3 Qd7 Nc3 |
| Nxe5 | +0.34 | 0.01 | Nxe5 c6 Bd3 Be6 O-O Nf4 Qe4 |
| O-O | +0.03 | 0.32 | O-O c6 Qxe5 O-O Bd3 Nb4 Bf5 |
| Nc3 | -0.22 | 0.57 | Nc3 Bxb5 Qxb5+ c6 Qe2 O-O O-O |
| d4 | -0.92 | 1.27 | d4 exd4 Nxd4 O-O O-O Re8 Qf3 |
| Qxe5 | -4.25 | 4.60 | Qxe5 Bxb5 d3 O-O O-O Nc6 Qh5 |

**P10 after 9.Bxd7+ Qxd7** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Nxe5 | +0.33 | 0.00 | Nxe5 Qe6 Nf3 Qg4 d4 Qxg2 Rg1 |
| O-O | -0.41 | 0.74 | O-O Nf4 Qxe5 Qg4 g3 Nh3+ Kg2 |
| d3 | -0.61 | 0.94 | d3 f6 Bd2 Nc6 Nc3 O-O-O O-O-O |
| Nc3 | -0.76 | 1.09 | Nc3 Nc6 Nxe5 Nxe5 Qxe5 Nb4 Kd1 |
| h3 | -1.13 | 1.46 | h3 f6 d4 exd4 Nxd4 O-O-O O-O |
| Qxe5 | -1.52 | 1.85 | Qxe5 Nc6 Qe4 f5 Qc4 g5 d4 |

**P11 after 10.Nxe5 Qe6 (the Nd3 decision)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Nf3 | +0.41 | 0.00 | Nf3 Qg6 d4 Qxg2 Rg1 Qh3 Rg3 |
| d3 | +0.39 | 0.02 | d3 Nb4 Na3 O-O-O Nf3 Qf5 O-O |
| Nd3 | +0.34 | 0.07 | Nd3 Qd7 Ne5 Qf5 d4 Nb4 Na3 |
| O-O | +0.27 | 0.14 | O-O O-O-O Re1 Rhe8 Nf3 Qf5 Nc3 |
| d4 | +0.15 | 0.26 | d4 O-O-O Nd3 Qxe2+ Kxe2 Rhe8 Kf3 |
| f4 | -2.85 | 3.26 | f4 Nxf4 Qe4 Nxg2+ Kd1 O-O-O Qxg2 |
| Qb5+ | -3.68 | 4.09 | Qb5+ Nc6 O-O Qxe5 d4 Qd6 c4 |

**P12a after 11.Nd3 (Black to move)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Qd7 | +0.38 | 0.00 | Qd7 Ne5 Qf5 d4 Nb4 Na3 O-O-O |
| O-O | +0.47 | 0.09 | O-O Qxe6 fxe6 Nc3 c5 Ne4 c4 |
| c5 | +0.60 | 0.22 | c5 Qxe6 fxe6 O-O O-O Ne1 c4 |
| Qxe2+ | +0.71 | 0.33 | Qxe2+ Kxe2 Nc6 Nc3 O-O-O Re1 h5 |
| Qd6 | +0.72 | 0.34 | Qd6 Nc3 Nc6 O-O Rd8 Nxd5 Qxd5 |
| Nc6 | +0.89 | 0.51 | Nc6 Qxe6 fxe6 Kd1 a5 Nc3 O-O |
| O-O-O | +0.93 | 0.55 | O-O-O Qxe6+ fxe6 Nc3 Nc6 Kd1 h5 |

**P12b after 11.Nd3 Qxe2+ 12.Kxe2 (queenless)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Nc6 | +0.67 | 0.00 | Nc6 Nc3 O-O-O Re1 h5 Rb1 a5 |
| h5 | +0.69 | 0.02 | h5 Nc3 O-O-O Nxd5 Rxd5 b3 Bf6 |
| O-O-O | +0.70 | 0.03 | O-O-O Nc3 c5 Nxd5 Rxd5 b3 Bf6 |
| c5 | +0.76 | 0.09 | c5 Re1 f6 Nc3 Nc7 a4 Nc6 |
| Bf6 | +0.86 | 0.19 | Bf6 Rd1 O-O-O Kf1 Rhe8 Na3 Nc6 |
| O-O | +0.98 | 0.31 | O-O Nc3 Rad8 Re1 c5 Kd1 Nxc3+ |
| Nb4 | +1.82 | 1.15 | Nb4 Nxb4 Bxb4 c3 Bd6 d4 f6 |

**P12c after 11.O-O (Black to move)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| O-O-O | +0.05 | 0.00 | O-O-O Re1 Rhe8 Nf3 Qf5 Nc3 Bf6 |
| Nc6 | +0.36 | 0.31 | Nc6 Re1 O-O-O Nxc6 Qxc6 Nc3 Rhe8 |
| Bf6 | +0.40 | 0.35 | Bf6 Qb5+ c6 Qxa5 Qxe5 d3 O-O |
| Nb4 | +0.71 | 0.66 | Nb4 d4 Nac6 c3 Nxe5 dxe5 Nc6 |
| O-O | +0.79 | 0.74 | O-O Re1 Rfe8 Nf3 Qd7 Nc3 Bd6 |
| f6 | +1.18 | 1.13 | f6 Qh5+ g6 Nxg6 Qf7 Nf4 Nxf4 |
| Qxe5 | +6.22 | 6.17 | Qxe5 Qxe5 O-O-O Nc3 Nxc3 bxc3 Nc6 |

**P12d after 11.Nf3 (Black to move)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Qg6 | +0.20 | 0.00 | Qg6 d4 Qxg2 Rg1 Qh3 Rg3 Qe6 |
| Qg4 | +0.25 | 0.05 | Qg4 d4 Qxg2 Rg1 Qh3 Rg3 Qe6 |
| Qd7 | +0.80 | 0.60 | Qd7 Nc3 O-O-O O-O Bf6 Ne4 Rhe8 |
| Qxe2+ | +0.88 | 0.68 | Qxe2+ Kxe2 Nf4+ Kf1 Ne6 Nc3 c5 |
| Qf5 | +0.94 | 0.74 | Qf5 Nc3 O-O O-O Nf4 Qe4 Qxe4 |
| O-O | +1.33 | 1.13 | O-O Qxe6 fxe6 d3 c5 Bd2 Nc6 |
| Nc6 | +1.47 | 1.27 | Nc6 Qxe6 fxe6 d3 Rf8 Nbd2 e5 |
| Nb4 | +1.65 | 1.45 | Nb4 Qxe6 fxe6 Kd1 Nac6 d3 O-O-O |

**P12e after 11.Nf3 Qxe2+ 12.Kxe2 (queenless)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| O-O-O | +0.77 | 0.00 | O-O-O d3 Rhe8 Kd1 Nc6 a4 g5 |
| Nf4+ | +0.94 | 0.17 | Nf4+ Kf1 Ne6 h4 O-O-O Nc3 Nc6 |
| Bf6 | +0.95 | 0.18 | Bf6 d3 O-O-O Re1 Nc6 Nbd2 Rhe8+ |
| Rg8 | +1.10 | 0.33 | Rg8 Re1 g5 Kf1 g4 Nd4 O-O-O |
| Nc6 | +1.14 | 0.37 | Nc6 d4 O-O-O c3 Rhe8 Nbd2 b5 |
| Nb4 | +1.18 | 0.41 | Nb4 Kd1 c5 d3 Nac6 a3 Na6 |
| O-O | +1.19 | 0.42 | O-O d3 Rfe8 Kd1 c5 Nc3 Rad8 |

**P13 after 11.Nd3 O-O** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| Nc3 | +0.46 | 0.00 | Nc3 c5 Qxe6 fxe6 Ne4 c4 Ne5 |
| Qxe6 | +0.45 | 0.01 | Qxe6 fxe6 Nc3 c5 Ne4 c4 Ne5 |
| b3 | -0.31 | 0.77 | b3 Qf5 Qe5 Qxe5+ Nxe5 Bf6 d4 |
| h3 | -0.45 | 0.91 | h3 Qc6 O-O Qxc2 Nc3 Nxc3 bxc3 |
| Kf1 | -0.50 | 0.96 | Kf1 Qd7 Nc3 Nc6 Nxd5 Qxd5 Nf4 |
| O-O | -7.04 | 7.50 | O-O Qxe2 Re1 Qh5 b3 Bd6 g3 |

**P9b after 9.Nxe5 (alternative order, Black to move)** — depth 26

| Move | Eval (White) | Loss vs best | Line |
|---|---:|---:|---|
| c6 | +0.38 | 0.00 | c6 Bd3 Be6 O-O Nf4 Qe4 Nxd3 |
| Bxb5 | +0.67 | 0.29 | Bxb5 Qxb5+ c6 Qe2 O-O O-O c5 |
| Nf4 | +1.39 | 1.01 | Nf4 Bxd7+ Qxd7 Qe4 Qe6 Qxf4 f6 |
| Bc6 | +1.59 | 1.21 | Bc6 Nxc6 bxc6 Ba4 O-O Nc3 Bd6 |
| Nc6 | +1.95 | 1.57 | Nc6 Nxf7 Kxf7 Qh5+ g6 Qxd5+ Kg7 |
| O-O | +3.07 | 2.69 | O-O Nxd7 Re8 Nf6+ Bxf6 Bxe8 Qxe8 |

### Conclusion (depth 26, MultiPV 5, all positions stable)

| Question from the brief | Answer from the analysis |
|---|---|
| Is 11.Nd3 the best move? | It is one of five practically equal moves: Nf3 +0.41, d3 +0.39, **Nd3 +0.34**, O-O +0.27, d4 +0.15. The spread is 0.26 pawns — no move is objectively "the" move. |
| Should castling replace it? | **No.** 11.O-O (+0.27) is not better than 11.Nd3, and after 11.O-O O-O-O the engine gives +0.05 — White's extra pawn is fully compensated. |
| Is the queen trade good? | After 11.Nd3 Black's best is to keep queens with …Qd7 (+0.38); trading with …Qxe2+ gives White +0.71 — the queenless position is the **better** version for White (extra pawn, no attack to fear). So Nd3 is justified *because* it invites the trade. |
| What is White aiming for? | A sound extra pawn: finish development (Nc3, O-O once the queen on e2 is no longer loose), trade pieces, keep the d-pawn. It is a small, durable advantage — not an attack. |
| Is there a trap for the student? | **Yes — the automatic castle.** After 11.Nd3 O-O, 12.O-O?? (-7.04) loses the queen to …Qxe2: the king was the only defender of e2. Correct is 12.Nc3 (+0.46) or 12.Qxe6 (+0.45). Also 11.f4? (-2.85) and 11.Qb5+? (-3.68) lose material at once, and 9.Qxe5?? (-4.25) drops the b5-bishop. |
| Were earlier moves sound? | 7.Qe2 is the engine's first choice (+0.41); 8.Nf3 (+0.37) first; 9.Bxd7+ (+0.35) and 9.Nxe5 (+0.34) are equal; 10.Nxe5 (+0.33) is the only move that keeps an edge (10.O-O -0.41). |

**Decision:** the line is kept unchanged through 11.Nd3. The app now (1) explains 11.Nd3 as "block the e-file, keep the extra pawn,
welcome the queen trade", (2) accepts 11.Nf3, 11.d3 and 11.O-O as equally good in practical mode, (3) adds a warning marker on
12.O-O?? after …O-O, and (4) ends the line with a post-opening plan instead of stopping silently.


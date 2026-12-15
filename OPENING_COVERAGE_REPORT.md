# Opening coverage report

Generated 2026-12-15. Statistics: 5,846,027 rated blitz/rapid/classical games from the first 3.0 GB of `lichess_db_standard_rated_2026-11.pgn.zst` (CC0), bucketed by the mover's own rating.

## Courses

"Traps" counts verified entries: traps / opponent mistakes / counter-traps. "Reach" = how often an opponent rated 1400–1599
plays into the course's entry position when the student plays the repertoire moves (product of the measured opponent
frequencies along the common opening moves; n/a = sample below 30 games somewhere on the way).

The last column follows the games that reached the entry position, move by move, using the measured reply frequencies:
**in book to the end** = the opponent stayed inside the course until a stored line finished; **left the book** = the opponent
played a reply the course has no answer for (listed below per course); **sample ran out** = the game was still inside the course
when fewer than 30 games remained to measure (usually 6–10 moves deep) — this part is *not* counted as covered. With one month of
games the sample runs out long before most 11-move lines end, so "in book to the end" is small by construction; the useful
numbers are "left the book" and the list of replies that cause it.

| Course | Student | Shelf | Lines | Verified / review / unverified | Positions | Traps | Model games | Reach @1400 | In book to the end / left the book / sample ran out |
|---|---|---|---:|---|---:|---|---:|---:|---|
| Fried Liver Attack | White | main | 46 | 46/0/0 | 448 | 10 / 21 / 21 | 5 | 9.5% | 2% / 41% / 56% |
| Vienna Gambit | White | main | 50 | 44/6/0 | 582 | 7 / 14 / 3 | 5 | 12.6% | 0% / 62% / 38% |
| Sicilian Alapin | White | main | 60 | 60/0/0 | 528 | 1 / 0 / 1 | 5 | 13.3% | 0% / 88% / 12% |
| French Advance | White | main | 45 | 45/0/0 | 386 | 8 / 0 / 3 | 5 | 4.8% | 0% / 70% / 29% |
| Caro-Kann Advance | White | main | 50 | 49/1/0 | 573 | 2 / 3 / 1 | 5 | 7.8% | 0% / 52% / 48% |
| Caro-Kann Defense | Black | main | 100 | 100/0/0 | 1174 | 0 / 2 / 6 | 5 | 63.2% | 0% / 92% / 8% |
| Slav Defense | Black | main | 80 | 79/1/0 | 698 | 0 / 0 / 0 | 5 | 7.7% | 0% / 80% / 19% |
| Polerio Defense | Black | main | 35 | 30/5/0 | 289 | 2 / 4 / 3 | 5 | 4.6% | 0% / 65% / 35% |
| Anti-London | Black | main | 40 | 40/0/0 | 372 | 0 / 0 / 0 | 5 | 3.9% | 0% / 95% / 5% |
| Budapest Gambit | Black | main | 40 | 39/1/0 | 370 | 4 / 0 / 1 | 5 | 4.2% | 0% / 59% / 41% |
| Italian Game | White | extra | 9 | 8/1/0 | 206 | 6 / 7 / 2 | 5 | 30.2% | 0% / 95% / 5% |
| Ruy Lopez | White | extra | 9 | 9/0/0 | 164 | 2 / 1 / 3 | 5 | 30.2% | 0% / 98% / 2% |
| Queen’s Gambit | White | extra | 9 | 8/1/0 | 250 | 1 / 1 / 1 | 5 | 100.0% | 0% / 99% / 1% |
| London System | White | extra | 9 | 5/4/0 | 197 | 1 / 3 / 0 | 5 | 100.0% | 0% / 96% / 4% |
| English Opening | White | extra | 9 | 9/0/0 | 165 | 0 / 4 / 2 | 0 | 100.0% | 0% / 91% / 9% |
| Sicilian Defense | Black | extra | 9 | 9/0/0 | 196 | 2 / 0 / 2 | 5 | 63.2% | 0% / 94% / 6% |
| French Defense | Black | extra | 9 | 8/1/0 | 169 | 0 / 2 / 0 | 5 | 63.2% | 0% / 97% / 2% |
| King’s Indian Defense | Black | extra | 9 | 9/0/0 | 134 | 0 / 1 / 1 | 2 | 7.6% | 0% / 93% / 7% |
| Nimzo-Indian Defense | Black | extra | 9 | 9/0/0 | 133 | 0 / 0 / 0 | 5 | 4.9% | 0% / 86% / 14% |

An opening cannot be forced: "Reach" is the measured chance that the opponent cooperates. Example: the Fried Liver needs
1…e5, 2…Nc6, 3…Nf6 and then 5…Nxd5; every one of those is the opponent's choice.

## Uncovered replies per course

### Fried Liver Attack
Entry position after `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Bc5` — 3.1% (played in 13% of 120 games from `r1bqkb1r/p4ppp/2p2n2/n3p1N1/8/8/PPPPBPPP/RNBQK2R b KQkq -`) · engine tag: mistake
- `Nd5` — 2.9% (played in 12% of 120 games from `r1bqkb1r/p4ppp/2p2n2/n3p1N1/8/8/PPPPBPPP/RNBQK2R b KQkq -`) · engine tag: inacc
- `Nxc6` — 2.5% (played in 9% of 944 games from `r1bqkb1r/pp3ppp/2P2n2/nB2p1N1/8/8/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Be7` — 1.9% (played in 8% of 120 games from `r1bqkb1r/p4ppp/2p2n2/n3p1N1/8/8/PPPPBPPP/RNBQK2R b KQkq -`) · engine tag: inacc
- `Bd6` — 1.2% (played in 5% of 120 games from `r1bqkb1r/p4ppp/2p2n2/n3p1N1/8/8/PPPPBPPP/RNBQK2R b KQkq -`)

### Vienna Gambit
Entry position after `1.e4 e5 2.Nc3 Nf6 3.f4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `d6` — 9.4% (played in 40% of 373 games from `rnbqkbnr/pppp1ppp/8/4P3/5p2/2N2N2/PPPP2PP/R1BQKB1R b KQkq -`) · engine tag: best
- `Bb4` — 3.8% (played in 4% of 2165 games from `rnbqkb1r/pppp1ppp/5n2/4p3/4PP2/2N5/PPPP2PP/R1BQKBNR b KQkq -`) · engine tag: blunder
- `Bc5` — 3.8% (played in 4% of 2165 games from `rnbqkb1r/pppp1ppp/5n2/4p3/4PP2/2N5/PPPP2PP/R1BQKBNR b KQkq -`) · engine tag: blunder
- `Bb4` — 3.3% (played in 54% of 67 games from `r1bqkbnr/pppp1ppp/2n5/4P3/3P4/2N2N2/PPP3PP/R1BQKB1R b KQkq -`) · engine tag: inacc
- `exf4` — 3.0% (played in 14% of 288 games from `rnbqkb1r/ppp2ppp/3p1n2/4p3/4PP2/2N2N2/PPPP2PP/R1BQKB1R b KQkq -`) · engine tag: ok

### Sicilian Alapin
Entry position after `1.e4 c5 2.c3`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Nc6` — 41.2% (played in 41% of 5616 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/2P5/PP1P1PPP/RNBQKBNR b KQkq -`) · engine tag: best
- `d6` — 16.9% (played in 17% of 5616 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/2P5/PP1P1PPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `cxd4` — 7.9% (played in 55% of 1348 games from `rnbqkbnr/pp1p1ppp/4p3/2p5/3PP3/2P5/PP3PPP/RNBQKBNR b KQkq -`) · engine tag: best
- `e5` — 5.1% (played in 5% of 5616 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/2P5/PP1P1PPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `Bg7` — 2.7% (played in 88% of 134 games from `rnbqkbnr/pp1ppp1p/6p1/8/3PP3/8/PP3PPP/RNBQKBNR b KQkq -`) · engine tag: ok

### French Advance
Entry position after `1.e4 e6 2.d4 d5 3.e5 c5 4.c3`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `cxd4` — 12.5% (played in 12% of 4542 games from `rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/2P5/PP3PPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `Nge7` — 6.8% (played in 11% of 1847 games from `r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R b KQkq -`) · engine tag: ok
- `cxd4` — 5.9% (played in 9% of 1847 games from `r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R b KQkq -`) · engine tag: ok
- `Nge7` — 3.8% (played in 25% of 294 games from `r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/2P2N2/PP2BPPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Nge7` — 3.4% (played in 22% of 149 games from `r1b1kbnr/pp3ppp/1qn1p3/2ppP3/3P4/P1P2N2/1P3PPP/RNBQKB1R b KQkq -`) · engine tag: ok

### Caro-Kann Advance
Entry position after `1.e4 c6 2.d4 d5 3.e5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Nc6` — 7.8% (played in 49% of 888 games from `rnbqkbnr/pp2pppp/8/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq -`) · engine tag: best
- `h6` — 6.1% (played in 41% of 440 games from `rn1qkbnr/pp2pppp/2p5/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR b KQkq -`) · engine tag: best
- `Bg4` — 5.3% (played in 33% of 888 games from `rnbqkbnr/pp2pppp/8/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R b KQkq -`) · engine tag: best
- `e6` — 4.9% (played in 5% of 11415 games from `rnbqkbnr/pp2pppp/2p5/3pP3/3P4/8/PPP2PPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `e6` — 4.1% (played in 28% of 440 games from `rn1qkbnr/pp2pppp/2p5/3pPb2/3P3P/8/PPP2PP1/RNBQKBNR b KQkq -`) · engine tag: blunder

### Caro-Kann Defense
Entry position after `1.e4 c6`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `exd5` — 19.1% (played in 61% of 17558 games from `rnbqkbnr/pp2pppp/2p5/3p4/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -`) · engine tag: best
- `Bc4` — 9.1% (played in 9% of 59555 games from `rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: inacc
- `e5` — 7.7% (played in 24% of 17558 games from `rnbqkbnr/pp2pppp/2p5/3p4/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -`) · engine tag: best
- `c3` — 4.8% (played in 51% of 3698 games from `rnbqkbnr/pp2pppp/8/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq -`) · engine tag: best
- `f4` — 3.9% (played in 4% of 59555 games from `rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: ok

### Slav Defense
Entry position after `1.d4 d5 2.c4 c6`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Bg5` — 13.4% (played in 25% of 1828 games from `rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: inacc
- `e3` — 10.0% (played in 10% of 6607 games from `rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -`) · engine tag: best
- `Bf4` — 6.2% (played in 12% of 1828 games from `rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: inacc
- `e3` — 4.9% (played in 9% of 1828 games from `rnbqkb1r/pp2pppp/2p2n2/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: best
- `Bg5` — 4.3% (played in 30% of 30 games from `rnbqkb1r/1p2pppp/p1p2n2/3p4/2PP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq -`) · engine tag: inacc

### Polerio Defense
Entry position after `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Ba4` — 15.7% (played in 43% of 877 games from `r1bqkb1r/p4ppp/2p2n2/nB2p1N1/8/8/PPPP1PPP/RNBQK2R w KQkq -`) · engine tag: mistake
- `Bd3` — 8.3% (played in 23% of 877 games from `r1bqkb1r/p4ppp/2p2n2/nB2p1N1/8/8/PPPP1PPP/RNBQK2R w KQkq -`) · engine tag: best
- `Qe2` — 7.2% (played in 7% of 1732 games from `r1bqkb1r/ppp2ppp/5n2/n2Pp1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq -`) · engine tag: mistake
- `Bb3` — 6.8% (played in 7% of 1732 games from `r1bqkb1r/ppp2ppp/5n2/n2Pp1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq -`)
- `Qf3` — 2.6% (played in 12% of 131 games from `r3kb1r/pppq1ppp/5n2/n2Pp1N1/8/8/PPPP1PPP/RNBQK2R w KQkq -`) · engine tag: inacc

### Anti-London
Entry position after `1.d4 Nf6 2.Nf3`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `e3` — 13.8% (played in 28% of 1322 games from `rnbqkb1r/pppp1ppp/4pn2/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -`) · engine tag: ok
- `e3` — 12.6% (played in 25% of 2081 games from `rnbqkb1r/pppppp1p/5np1/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -`) · engine tag: best
- `Nc3` — 6.8% (played in 14% of 2081 games from `rnbqkb1r/pppppp1p/5np1/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -`) · engine tag: ok
- `Bg5` — 5.7% (played in 11% of 1322 games from `rnbqkb1r/pppp1ppp/4pn2/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -`) · engine tag: ok
- `c4` — 5.7% (played in 11% of 2081 games from `rnbqkb1r/pppppp1p/5np1/8/3P4/5N2/PPP1PPPP/RNBQKB1R w KQkq -`) · engine tag: best

### Budapest Gambit
Entry position after `1.d4 Nf6 2.c4 e5 3.dxe5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `f3` — 7.4% (played in 15% of 68 games from `rnbqkb1r/pppp1ppp/8/4P3/2P1n3/8/PP2PPPP/RNBQKBNR w KQkq -`)
- `Nc3` — 5.9% (played in 12% of 68 games from `rnbqkb1r/pppp1ppp/8/4P3/2P1n3/8/PP2PPPP/RNBQKBNR w KQkq -`) · engine tag: inacc
- `Qc2` — 4.4% (played in 9% of 68 games from `rnbqkb1r/pppp1ppp/8/4P3/2P1n3/8/PP2PPPP/RNBQKBNR w KQkq -`) · engine tag: inacc
- `e3` — 3.7% (played in 7% of 68 games from `rnbqkb1r/pppp1ppp/8/4P3/2P1n3/8/PP2PPPP/RNBQKBNR w KQkq -`)
- `Qd4` — 3.7% (played in 7% of 68 games from `rnbqkb1r/pppp1ppp/8/4P3/2P1n3/8/PP2PPPP/RNBQKBNR w KQkq -`) · engine tag: mistake

### Italian Game
Entry position after `1.e4 e5 2.Nf3 Nc6 3.Bc4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `h6` — 17.1% (played in 17% of 54724 games from `r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `d6` — 6.9% (played in 7% of 54724 games from `r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `d6` — 4.4% (played in 29% of 4561 games from `r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Nd4` — 4.2% (played in 4% of 54724 games from `r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: inacc
- `dxc3` — 3.3% (played in 60% of 167 games from `r1bqk1nr/pppp1ppp/2n5/2b5/2BpP3/2P2N2/P4PPP/RNBQ1RK1 b kq -`) · engine tag: inacc

### Ruy Lopez
Entry position after `1.e4 e5 2.Nf3 Nc6 3.Bb5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `d6` — 28.8% (played in 29% of 24403 games from `r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Bc5` — 11.8% (played in 12% of 24403 games from `r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Nge7` — 7.4% (played in 7% of 24403 games from `r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `Nd4` — 5.9% (played in 6% of 24403 games from `r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`) · engine tag: ok
- `other rare moves` — 5.8% (played in 6% of 24403 games from `r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -`)

### Queen’s Gambit
Entry position after `1.d4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `e6` — 9.8% (played in 10% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `Nf6` — 8.2% (played in 17% of 42590 games from `rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -`) · engine tag: inacc
- `e5` — 7.9% (played in 8% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`) · engine tag: mistake
- `other rare moves` — 5.6% (played in 6% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`)
- `g6` — 4.4% (played in 33% of 12046 games from `rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq -`) · engine tag: best

### London System
Entry position after `1.d4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `e6` — 9.8% (played in 10% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `e5` — 7.9% (played in 8% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`) · engine tag: mistake
- `other rare moves` — 5.6% (played in 6% of 272972 games from `rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -`)
- `Nc6` — 4.2% (played in 26% of 30802 games from `rnbqkbnr/ppp1pppp/8/3p4/3P1B2/8/PPP1PPPP/RN1QKBNR b KQkq -`) · engine tag: ok
- `Nc6` — 4.2% (played in 26% of 22138 games from `rnbqkbnr/ppp1pppp/8/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R b KQkq -`) · engine tag: ok

### English Opening
Entry position after `1.c4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Nf6` — 12.1% (played in 12% of 27223 games from `rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `d5` — 10.3% (played in 10% of 27223 games from `rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq -`) · engine tag: ok
- `other rare moves` — 6.2% (played in 6% of 27223 games from `rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq -`)
- `Nc6` — 6.2% (played in 16% of 6001 games from `rnbqkbnr/pppp1ppp/8/4p3/2P5/2N5/PP1PPPPP/R1BQKBNR b KQkq -`) · engine tag: ok
- `Bc5` — 5.5% (played in 14% of 6001 games from `rnbqkbnr/pppp1ppp/8/4p3/2P5/2N5/PP1PPPPP/R1BQKBNR b KQkq -`) · engine tag: ok

### Sicilian Defense
Entry position after `1.e4 c5`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Bc4` — 14.4% (played in 14% of 95010 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: ok
- `d4` — 8.3% (played in 8% of 95010 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: ok
- `Nc3` — 7.7% (played in 8% of 95010 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: best
- `other rare moves` — 5.5% (played in 5% of 95010 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`)
- `f4` — 4.8% (played in 5% of 95010 games from `rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: ok

### French Defense
Entry position after `1.e4 e6`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Nf3` — 32.3% (played in 32% of 66643 games from `rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: ok
- `exd5` — 12.4% (played in 31% of 20277 games from `rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq -`) · engine tag: ok
- `Bc4` — 6.1% (played in 6% of 66643 games from `rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: inacc
- `Nf3` — 5.1% (played in 26% of 7964 games from `rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq -`) · engine tag: ok
- `f4` — 4.2% (played in 4% of 66643 games from `rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -`) · engine tag: inacc

### King’s Indian Defense
Entry position after `1.d4 Nf6 2.c4 g6`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Nf3` — 16.3% (played in 23% of 2480 games from `rnbqk2r/ppppppbp/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: ok
- `Bg5` — 6.9% (played in 10% of 2480 games from `rnbqk2r/ppppppbp/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: ok
- `Nc3` — 6.5% (played in 50% of 712 games from `rnbqk2r/ppppppbp/5np1/8/2PP4/5N2/PP2PPPP/RNBQKB1R w KQkq -`) · engine tag: best
- `e3` — 4.7% (played in 5% of 4089 games from `rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -`) · engine tag: best
- `e3` — 4.6% (played in 6% of 2480 games from `rnbqk2r/ppppppbp/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: inacc

### Nimzo-Indian Defense
Entry position after `1.d4 Nf6 2.c4 e6 3.Nc3 Bb4`. Largest uncovered opponent replies at 1400–1599 (share of games that reached the entry position):

- `Bd2` — 20.2% (played in 20% of 1338 games from `rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: ok
- `Bg5` — 16.6% (played in 17% of 1338 games from `rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`) · engine tag: ok
- `Nf3` — 5.7% (played in 42% of 53 games from `rnbq1rk1/pppp1ppp/4pn2/8/2PP4/P1P5/4PPPP/R1BQKBNR w KQ -`) · engine tag: ok
- `other rare moves` — 5.5% (played in 6% of 1338 games from `rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq -`)
- `e3` — 5.4% (played in 31% of 42 games from `rnbqk2r/pp1p1ppp/4pn2/2p5/1bPP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq -`) · engine tag: ok


## Section availability (brief §9)

| Section | Source in this dataset |
|---|---|
| A · Main theory | course lines with status and source class (`cls`) |
| B · Opening traps | `data/traps.json`, kind `trap` |
| C · Opponent mistakes | kind `mistake` + line `opp` markers (opponent errors ≥ 100 cp inside lines) |
| D · Counter-traps | kind `counter` (errors the student's own side commonly makes, measured) |
| E · Strong defences | lines in which no opponent move loses ≥ 100 cp |
| F · Positional continuations | `ends` records of every final position (features, candidates, conditional replies) |
| G · Model games | `data/games/<slug>.json` (PGN Mentor collections) |
| H · Practical examination | generated in the app from the items above |

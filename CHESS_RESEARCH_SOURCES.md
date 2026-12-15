# Chess research sources

Generated 2026-12-15. Every dataset shipped in `data/` is derived from the sources below by the scripts in `tools/`; nothing was typed in
from memory. Retrieval dates are the dates the files were downloaded for this build.

## 1. Rules and legality

| Source | Use | Licence |
|---|---|---|
| chess.js 1.4.0 (`vendor/chess.js`) | move legality, SAN, check/mate/stalemate/repetition, FEN — the single source of rules truth in the pipeline and in the browser | BSD-2-Clause (`vendor/chess.LICENSE`) |

## 2. Engine

| Source | Use | Licence |
|---|---|---|
| Stockfish 18, official release `sf_18` (stockfishchess.org / GitHub `official-stockfish/Stockfish`), Windows x86-64 AVX2 build | all offline evaluations (see ENGINE_ANALYSIS_REPORT.md for hashes and settings) | GPL-3.0 — used as a tool; the binary is **not** redistributed with the site |
| Stockfish.js 18 "lite, single-threaded" WASM (npm `stockfish@18.0.0`, files in `vendor/stockfish/`) | on-demand analysis in the browser (analysis board, "continue the game", threat button) | GPL-3.0 — shipped unmodified with `Copying.txt` and a README pointing to the source |

## 3. Practical statistics (what players actually play)

| Item | Value |
|---|---|
| Source | Lichess open database, standard rated games, file `lichess_db_standard_rated_2026-11.pgn.zst` (https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst) |
| Licence | Creative Commons CC0 |
| Retrieved | 2026-12-15 — the first 3.0 GB of the compressed file (a contiguous slice from the start of the month, **not** a random sample) |
| Games read / used | 9,167,236 read · 5,846,027 used |
| Filters | rated; blitz, rapid or classical (bullet, ultrabullet and correspondence dropped: 3,295,890); both ratings present; games shorter than 4 plies dropped (25,275); first 32 plies kept |
| Rating bands | 0 · 1000 · 1200 · 1400 · 1600 · 1800 · 2000 · 2200 (lower bound; each move is counted in the band of the **player who made it**) |
| Per move | games, mover's wins, draws, per band; time controls kept separately in the raw file (`../build-claude/stats-raw.json`) |
| Off-book moves | a move outside the course graph is added when ≥ 40 games and ≥ 2 % of the games at that position play it (two levels deep) |

**Lichess Opening Explorer** (`explorer.lichess.ovh`): not used. Anonymous requests return HTTP 401 (checked 2026-12-15); a static
site cannot hold credentials, and the brief forbids scraping around limits. The database dump gives the same information with a
known sample.

Limits to keep in mind: one month, one site, three time controls pooled in the app's default view; frequencies under 30 games are
hidden in the app («التكرار غير معروف»); win rates are stored but never shown as a prediction.

## 4. Master games

PGN Mentor opening collections (https://www.pgnmentor.com/files.html), downloaded for the previous build of this project and
re-read for this one. Used for (a) the 491 legacy paths that came from them and (b) the model games in `data/games/`. Players,
event, date and result are copied from the PGN headers; a model game is selected only if it passes through a position of the course
and replays legally. PGN Mentor publishes the files for free download; individual game scores are facts and not copyrightable, and
no annotation text from the collections is used.

| Collection | Model games used in |
|---|---|
| PGN Mentor · BudapestGambit | Budapest Gambit |
| PGN Mentor · Caro-KannAdv | Caro-Kann Advance |
| PGN Mentor · Caro-KannClassic | Caro-Kann Defense |
| PGN Mentor · FrenchAdvance | French Advance, French Defense |
| PGN Mentor · GiuocoPiano | Italian Game |
| PGN Mentor · KIDClassical | King’s Indian Defense |
| PGN Mentor · London2e6 | Anti-London |
| PGN Mentor · London2g6 | Anti-London, London System |
| PGN Mentor · NimzoClOther | Nimzo-Indian Defense |
| PGN Mentor · QGDExchange | Queen’s Gambit |
| PGN Mentor · RuyLopezBerlin | Ruy Lopez |
| PGN Mentor · SicilianAlapin2d5 | Sicilian Alapin |
| PGN Mentor · SicilianNajdorf6Bg5 | Sicilian Defense |
| PGN Mentor · SlavMain | Slav Defense |
| PGN Mentor · TwoKnights | Fried Liver Attack, Polerio Defense |
| PGN Mentor · Vienna | Vienna Gambit |

Courses with no matching local collection have fewer or no model games (shown as «ما في مباريات نموذجية لهالافتتاح» in the app).

## 5. Trap literature

Used only to **find candidates** — every candidate was replayed with chess.js and judged by the engine and the Lichess sample.
"Status" is the engine's verdict in this build.

| Trap | Name | Source | Status |
|---|---|---|---|
| Caro-Kann Smothered Mate (4...Nd7 5.Qe2) | named in source | [Caro–Kann Defence – Wikipedia](https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence) | verified |
| Classical Caro-Kann h-pawn attack (Milman-Fang) | unnamed (descriptive title) | [Caro–Kann Defence (Milman vs Fang, 2005) – Wikipedia](https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence) | weak |
| Early ...Bf5 Slav b7 pitfall (cxd5 + Qb3) | unnamed (descriptive title) | [Slav Defense – Wikipedia](https://en.wikipedia.org/wiki/Slav_Defense) | refuted |
| Fried Liver Attack | named in source | [Two Knights Defense – Wikipedia](https://en.wikipedia.org/wiki/Two_Knights_Defense) | weak |
| Polerio 8.Ba4? h6 9.Nf3 e4 10.Ne5 Qd4 | unnamed (descriptive title) | [Two Knights Defense – Wikipedia](https://en.wikipedia.org/wiki/Two_Knights_Defense) | verified |
| Kieninger Trap | named in source | [Budapest Gambit – Wikipedia](https://en.wikipedia.org/wiki/Budapest_Gambit) | verified |
| Kieninger Trap (after knight exchange on e5) | named in source | [Budapest Gambit – Wikipedia](https://en.wikipedia.org/wiki/Budapest_Gambit) | verified |
| Fajarowicz Miniature (Nd3# finish) | named in source | [Budapest Gambit – Wikipedia](https://en.wikipedia.org/wiki/Budapest_Gambit) | verified |
| Budapest Alekhine 7.Nbd2? loses a pawn | unnamed (descriptive title) | [Budapest Gambit – Wikipedia](https://en.wikipedia.org/wiki/Budapest_Gambit) | verified |
| Budapest Alekhine 7.Bd2 Qe7 8.Bxb4? | unnamed (descriptive title) | [Budapest Gambit – Wikipedia](https://en.wikipedia.org/wiki/Budapest_Gambit) | weak |
| Noah's Ark Trap | named in source | [Noah's Ark Trap – Wikipedia](https://en.wikipedia.org/wiki/Noah%27s_Ark_Trap) | verified |
| Mortimer Trap | named in source | [Mortimer Trap – Wikipedia](https://en.wikipedia.org/wiki/Mortimer_Trap) | verified |
| Fishing Pole Trap (Exchange Ruy) | named in source | [Fishing Pole Trap – Wikipedia](https://en.wikipedia.org/wiki/Fishing_Pole_Trap) | verified |
| Tarrasch Trap (Open Ruy Lopez) | named in source | [Tarrasch Trap – Wikipedia](https://en.wikipedia.org/wiki/Tarrasch_Trap) | verified |
| Elephant Trap | named in source | [Elephant Trap – Wikipedia (list of traps links here)](https://en.wikipedia.org/wiki/List_of_chess_traps) | verified |
| Rubinstein Trap | named in source | [Rubinstein Trap – Wikipedia](https://en.wikipedia.org/wiki/Rubinstein_Trap) | verified |
| QGA ...b5 greedy pawn trap (a4, Qf3) | unnamed (descriptive title) | [Queen's Gambit Accepted - Wikipedia](https://en.wikipedia.org/wiki/Queen%27s_Gambit_Accepted) | weak |
| London Bxh7+ shot (Kamsky-Shankland 2014) | unnamed (descriptive title) | [London System – Wikipedia](https://en.wikipedia.org/wiki/London_System) | verified |
| Siberian Trap | named in source | [Siberian Trap – Wikipedia](https://en.wikipedia.org/wiki/Siberian_Trap) | verified |
| Magnus Smith Trap | named in source | [Magnus Smith Trap – Wikipedia](https://en.wikipedia.org/wiki/Magnus_Smith_Trap) | verified |
| Noah's Ark Trap (Rossolimo version) | named in source | [Noah's Ark Trap – Wikipedia](https://en.wikipedia.org/wiki/Noah%27s_Ark_Trap) | verified |
| Polerio / Bd7: the automatic castle | unnamed (descriptive title) | This project's Stockfish 18 study of the Polerio/Bd7 line (depth 26), tools/analyze-polerio.mjs | verified |
| Fried Liver Attack (the Nxf7 sacrifice) | named in source | [Two Knights Defense – Wikipedia](https://en.wikipedia.org/wiki/Two_Knights_Defense) | weak |
| Légal Trap | named in source | [Légal Trap – Wikipedia](https://en.wikipedia.org/wiki/L%C3%A9gal_Trap) | verified |
| Légal Trap (Cheron vs Jeanlose, 3...Nc6 order) | named in source | [Légal Trap – Wikipedia](https://en.wikipedia.org/wiki/L%C3%A9gal_Trap) | verified |
| Légal Trap in the Scotch Gambit order (Falkbeer vs NN) | named in source | [Légal Trap – Wikipedia](https://en.wikipedia.org/wiki/L%C3%A9gal_Trap) | verified |
| Blackburne Shilling Gambit | named in source | [Blackburne Shilling Gambit – Wikipedia](https://en.wikipedia.org/wiki/Blackburne_Shilling_Gambit) | verified |
| Traxler / Wilkes-Barre Counterattack | named in source | [Two Knights Defense – Wikipedia (Traxler section)](https://en.wikipedia.org/wiki/Two_Knights_Defense) | weak |
| Two Knights, Polerio line: 8.Ba4? pitfall | unnamed (descriptive title) | [Two Knights Defense – Wikipedia](https://en.wikipedia.org/wiki/Two_Knights_Defense) | verified |
| Fried Liver Attack: 7...Kg8? trap | unnamed (descriptive title) | [Fried Liver Attack – Wikipedia](https://en.wikipedia.org/wiki/Fried_Liver_Attack) | verified |
| Würzburger Trap | named in source | [Vienna Game, Würzburger Trap – Wikipedia](https://en.wikipedia.org/wiki/Vienna_Game,_W%C3%BCrzburger_Trap) | verified (re-anchored) |
| Vienna Gambit: 3...exf4? 4.e5 | unnamed (descriptive title) | [Vienna Game – Wikipedia](https://en.wikipedia.org/wiki/Vienna_Game) | weak |
| Alapin: 2...d6 3.d4 Nf6 4.dxc5 Nxe4?? 5.Qa4+ | unnamed (descriptive title) | [Sicilian Defence, Alapin Variation – Wikipedia](https://en.wikipedia.org/wiki/Sicilian_Defence,_Alapin_Variation) | verified |
| Alapin: Szabo-Barcza trap (5.Bc4 e6 6.Qxd4 Nc6 7.Qe4 d6? 8.Bxd5) | named in source | [chessbio.com: Sicilian Alapin 2...Nf6 3.e5 Nd5 5.Bc4 (found via search, page not opened)](https://chessbio.com/term/sicilian: alapin, 2...nf6, 5.bc4) | refuted |
| French Advance: Qxd4?? Bb5+ (Milner-Barry-type trap) | named in source | [French Defence – Wikipedia (Advance, Milner-Barry Gambit)](https://en.wikipedia.org/wiki/French_Defence) | verified |
| French Advance: 9...O-O? 10.g4! (ChessBase trap 1) | unnamed (descriptive title) | [Traps in the French Advance Variation – ChessBase Magazine 28](https://en.chessbase.com/post/new-chessbase-magazine-28) | verified |
| French Advance: 6...Bb5? 7.dxc5 Bxc5? 8.b4 (ChessBase trap 2) | unnamed (descriptive title) | [Traps in the French Advance Variation – ChessBase Magazine 28](https://en.chessbase.com/post/new-chessbase-magazine-28) | verified (re-anchored) |
| Caro-Kann Advance, Tal: 4.h4 e6?? 5.g4 | unnamed (descriptive title) | [Caro–Kann Defence – Wikipedia (Tal Variation, 4.h4)](https://en.wikipedia.org/wiki/Caro%E2%80%93Kann_Defence) | verified |

Named traps keep the name their source uses. Unnamed ones get a descriptive title (opening + move) and are flagged `named: false`;
the app never presents a descriptive title as a historical name.

## 6. Not used (and why)

- Opening books / ECO text: no licence to redistribute; ECO codes appear only as labels copied from PGN headers.
- Chess.com or other proprietary statistics: not licensed.
- Syzygy tablebases: the curriculum ends in the middlegame.
- Any generated or remembered "theory": forbidden by the project rules; a line without a source is labelled `legacy` and is only
  mandatory when the engine verifies every student move in it.

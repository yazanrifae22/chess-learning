# Chess evidence · version 1 · 2026-12-15

## Practical responses

The [Lichess Opening Explorer specification](https://raw.githubusercontent.com/lichess-org/api/master/doc/specs/tags/openingexplorer/lichess.yaml) requires OAuth. An anonymous request returned HTTP 401. No private credentials were used. Future collectors must follow the [single-request and rate-limit policy](https://lichess.org/page/api-tips).

Instead, data/stats.json aggregates the [January 2013 standard rated archive](https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst), retrieved 2026-12-15 under [CC0](https://database.lichess.org/). This historical sample cannot establish current popularity. It includes 45,353 blitz and 41,679 classical records before position filtering. Event labels were preserved. No rapid sample exists here. Archive month can differ from UTC start month.

Run `node tools/stats.cjs ../build/2013-01.pgn.zst` from site with Node 24, Python 3.14 and chess.js 1.4.0. SHA-256 is checked. For each game with numeric ratings and known result, follow legal SAN through the graph including the first departure. Ignore later re-entry and repeat visits. 26 unmatched tokens ended traversal early. Bin by **mover's recorded rating** using lower bounds 1000, 1200, 1400, 1600, 1800, 2000, 2200 and 2500. This local method differs from querying Explorer. Each FEN key uses the first four fields. Within each rating-speed group, frequency is move sample divided by group sample. All 3,691 groups across 897 positions passed outcome and move count reconciliation. Only 563 groups reach 30 observations. Treat smaller samples as descriptive only. Even larger samples can be biased by era and move order. Missing rows mean unknown.

## Game examples and taxonomy

[PGN Mentor opening files](https://www.pgnmentor.com/files.html) supply one fully replayed game for each of 19 courses. Download the source ZIP links in data/games.json to ../build and run `node tools/games.cjs ../build`. Records preserve the ZIP hash, one-based game index, event, players, date and result as recorded. Selection uses a shared SAN prefix, both recorded ratings at least 2000, 24–120 plies, and strict chess.js replay. Only game facts are included. Historical headers lack independent corroboration. A shared prefix does not validate subsequent recommendations. Legacy sample counts refer to shorter prefixes in filtered archives.

[Lichess opening names](https://github.com/lichess-org/chess-openings) are CC0. Legacy refLength marks the named prefix only. Neither a name nor a tournament move establishes best play or a forced trap.

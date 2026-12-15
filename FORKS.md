# Royal knight forks

Run `node tools/forks.cjs` to mine and validate, or `node tools/forks.cjs --check` to replay the shipped evidence using chess.js 1.4.0. These optional mistake examples are not claims of theory, setup soundness, frequency, engine approval or a won game.

Every graph position was searched for legal deviations permitting a knight to check the king while attacking the queen. If a course lacked one attacking color, the search also tried an extra knight move from course positions after at least six plies, filtered by proximity to the king or queen. These extra setups are experimental. Transpositions use the first associated course. B indicates conditional, situational play.

The proof starts **before** the mistake and includes that move, the fork, every legal check evasion, capture of the queen by the same knight and the immediate reply maximizing opposing material gain, including captures elsewhere and promotions. Every immediate reply is tested, one worst witness is stored. Pawns count 1, bishops and knights 3, rooks 5 and queens 9. Checkmate on the immediate counter is excluded. No gain beyond this five-ply horizon is established. Avoidances rule out this specific positive-gain fork test and mate in one, not other dangerous tactics.

252 cards and 230 additional triggers grouped by setup, knight move and targets. Every variant stores its own proof and material floor for its first listed answer.

| Course | White forks | Black forks | Experimental cards |
|---|---:|---:|---:|
| Fried Liver Attack | 21 | 12 | 0 |
| Italian Game | 22 | 1 | 22 |
| Ruy Lopez | 9 | 3 | 9 |
| Queen’s Gambit | 10 | 2 | 12 |
| London System | 1 | 14 | 15 |
| English Opening | 3 | 1 | 4 |
| Sicilian Defense | 3 | 13 | 13 |
| Caro-Kann Defense | 2 | 9 | 0 |
| French Defense | 13 | 1 | 13 |
| King’s Indian Defense | 0 | 3 | 0 |
| Nimzo-Indian Defense | 1 | 1 | 1 |
| Vienna Gambit | 3 | 12 | 0 |
| Sicilian Alapin | 4 | 1 | 0 |
| French Advance | 2 | 30 | 30 |
| Caro-Kann Advance | 2 | 5 | 0 |
| Slav Defense | 1 | 3 | 0 |
| Polerio Defense | 3 | 3 | 0 |
| Anti-London | 19 | 2 | 19 |
| Budapest Gambit | 1 | 16 | 0 |

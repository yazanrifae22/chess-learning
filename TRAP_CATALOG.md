# Conditional mate exercises

Run `node tools/traps.cjs` after rebuilding the position graph. This checks every legal defense at graph nodes after at least five plies and every immediate reply. When a color is missing, it also searches for a non-checking piece move threatening mate from positions after six plies. A hypothetical pass filters search candidates only. Published sequences use actual legal moves.

111 cards from 101 positions cover 1161 mate-in-one mistakes. Alternative mistakes with the same first mating move share a card. Every answer is checkmate by legal replay. Every avoidance rules out mate in one only. B denotes a situational tactic and does not grade the setup as sound. No frequency, optimal defense, engine score or real-game attribution is inferred. Experimental setups remain optional. Difficulty is an instructional estimate. No search for longer forced combinations is implied.

| Course | White attacks | Black attacks | Experimental setups (cards) |
|---|---:|---:|---:|
| Fried Liver Attack | 13 | 12 | 0 |
| Italian Game | 9 | 1 | 9 |
| Ruy Lopez | 1 | 1 | 1 |
| Queen’s Gambit | 0 | 1 | 0 |
| London System | 0 | 0 | 0 |
| English Opening | 0 | 0 | 0 |
| Sicilian Defense | 2 | 1 | 0 |
| Caro-Kann Defense | 9 | 2 | 0 |
| French Defense | 2 | 2 | 4 |
| King’s Indian Defense | 0 | 0 | 0 |
| Nimzo-Indian Defense | 0 | 0 | 0 |
| Vienna Gambit | 8 | 5 | 0 |
| Sicilian Alapin | 4 | 3 | 3 |
| French Advance | 4 | 1 | 5 |
| Caro-Kann Advance | 2 | 2 | 0 |
| Slav Defense | 3 | 2 | 0 |
| Polerio Defense | 9 | 1 | 0 |
| Anti-London | 2 | 0 | 2 |
| Budapest Gambit | 0 | 9 | 0 |

| ID | Course | Example mistake | Mate | Avoidance example |
|---|---|---|---|---|
| mate-2266ef44064e69faf601 | Fried Liver Attack | Ne7 | Bxf7# | Nxe4 |
| mate-67bee0f151a6eafb3fb9 | Fried Liver Attack | Nd4 | Qf7# | Qf6 |
| mate-0dbe6cf27a365d9fcf67 | Fried Liver Attack | Be6 | Qxe6# | Qxd5 |
| mate-13ebb7fc163ece911db9 | Fried Liver Attack | Kf1 | Qxh1# | O-O |
| mate-f961ec3216651116d743 | Fried Liver Attack | Kf8 | Qxf7# | g6 |
| mate-d907dd742950df2a3100 | Fried Liver Attack | O-O | Qxh7# | g6 |
| mate-b4fa39f4805a7fe62a07 | Fried Liver Attack | Ne7 | Bxf7# | Be6 |
| mate-fb40b7efbe159bd6319c | Fried Liver Attack | Nb1 | Qxd1# | Qxd6 |
| mate-4c13f0653a2a903eab1d | Fried Liver Attack | Bxc6 | Qxf2# | dxe4 |
| mate-3fbc67fcb8a892fa3d33 | Fried Liver Attack | Nd8 | Qxd7# | Rd8 |
| mate-b7b423f9b55be45bcd98 | Fried Liver Attack | Ke2 | Qe4# | Qf3 |
| mate-38f44cd657e16eae3de8 | Fried Liver Attack | axb6 | Qxf7# | Qf6 |
| mate-39dbf57f38c970918ffd | Fried Liver Attack | cxb7 | Qf2# | Qe2 |
| mate-7f720e52fc01550fc77f | Fried Liver Attack | Qxg4 | Qe1# | Qe2 |
| mate-6949450250a1f0bfcc86 | Fried Liver Attack | Nxh8 | Qf2# | Qf1 |
| mate-c59e9e2dd52dab21d35c | Fried Liver Attack | Qe1 | Qxe1# | Qf1 |
| mate-9884470150db65a528ac | Fried Liver Attack | Qd3 | Qf2# | Nxh8 |
| mate-0dc567b129c9336b247d | Fried Liver Attack | Qe1 | Qxe1# | Nxh8 |
| mate-282d2f1800f403b55095 | Fried Liver Attack | Kd8 | Qf8# | Qf6 |
| mate-c29d96a6a7b5e96bff91 | Fried Liver Attack | Qd3 | Qf2# | Nc3 |
| mate-40da41d2e07155ea0de3 | Fried Liver Attack | Qe2 | Nxe2# | Qxf6+ |
| mate-e33c847dafd257d11f4c | Fried Liver Attack | Rb8 | Qe6# | Nd4 |
| mate-04ab7b60f9525ca4b782 | Fried Liver Attack | Nxc2 | Qe6# | Rf4 |
| mate-68ea7f20d5478bda7ffd | Fried Liver Attack | Nxg5 | Bxg5# | d6 |
| mate-cf6649c03ef2dab47870 | Fried Liver Attack | Nxf2 | Qxe5# | d6 |
| mate-956d2b76ee7b8d73bf74 | Italian Game | O-O | Qxg2# | Nd2 |
| mate-b21b7853916b76fbbe87 | Ruy Lopez | Kh1 | Qxh2# | g3 |
| mate-c69f41366917d7b51337 | Queen’s Gambit | dxc5 | Qxd1# | bxc3 |
| mate-fab60d4818d558f24831 | Sicilian Defense | Ke2 | Qe4# | d4 |
| mate-a71779d28a1c8451588a | Sicilian Defense | Ne7 | Nd6# | d6 |
| mate-18af1c52d46e19052746 | Sicilian Defense | Ne7 | Nxf6# | f5 |
| mate-28226810f41225a18ec9 | Caro-Kann Defense | f6 | Qg6# | Ngf6 |
| mate-eac85b0b914c8b3763fe | Caro-Kann Defense | O-O | Qh7# | Nf6 |
| mate-828f8443f7760d7aea7a | Caro-Kann Defense | Nxd5 | Nf3# | Nd4 |
| mate-017f448b6b28fceb1c68 | Caro-Kann Defense | Qd7 | Qxd7# | Nxb5 |
| mate-1a009af7ea1ff9f642b7 | Caro-Kann Defense | Kd7 | Bb5# | Nxf4 |
| mate-a4d15fce360d3ae4827f | Caro-Kann Defense | Kd7 | Bb5# | g5 |
| mate-e806cfedc4058daef045 | Caro-Kann Defense | Rb8 | Bxf7# | e6 |
| mate-7206921bfdd88026fa4a | Caro-Kann Defense | Nbd7 | Nd6# | Nxe4 |
| mate-97b885978841108f85b5 | Caro-Kann Defense | g6 | Nxf6# | Nxe4 |
| mate-f95195d931fe20166873 | Caro-Kann Defense | Nxe4 | Bxf7# | e6 |
| mate-f0588c6b8c015dde0120 | Caro-Kann Defense | e6 | Qxf2# | d4 |
| mate-f652b961ffbc06164216 | Vienna Gambit | Kh8 | Qxh7# | g6 |
| mate-2ac82ae8823d0b1ea835 | Vienna Gambit | fxe5 | Qxh7# | hxg6 |
| mate-424fb232d22c986358f5 | Vienna Gambit | Kf8 | Qxf7# | cxd4 |
| mate-9633028a7cd5fa47278e | Vienna Gambit | Bxh3 | Qxh7# | Nxd3+ |
| mate-f07cd6c1e47eae59fd62 | Vienna Gambit | Ne2 | Bf2# | d4 |
| mate-86922acd2ae68f53fa8c | Vienna Gambit | Ke2 | Qf2# | g3 |
| mate-e52d36fff1ce489fed25 | Vienna Gambit | Nd2 | Qh4# | Bg2 |
| mate-a8c7e43b3a0d7ed17e9d | Vienna Gambit | d6 | Bf2# | Nh3 |
| mate-b1cba47de804fcf28de4 | Vienna Gambit | g4 | Qh4# | bxc3 |
| mate-3d76ecbcc72325902f64 | Vienna Gambit | Nfd7 | Qxf7# | dxe5 |
| mate-9bd92e8cd4e2d5fc6d54 | Vienna Gambit | Nfd7 | Qxf7# | Nc6 |
| mate-831c82a0e7100fe5acb5 | Vienna Gambit | Nd7 | Qxf7# | Qd7 |
| mate-78cdf9de8ceaf1c4f999 | Vienna Gambit | Ne7 | Nxc7# | axb5 |
| mate-550e6be684934ba91bfe | Sicilian Alapin | Nxd4 | Nf6# | Qxd7 |
| mate-88ca1c07cba582cdc078 | Sicilian Alapin | dxc3 | Bxf7# | d5 |
| mate-7ff8205df09f8cac8e7f | Sicilian Alapin | Bd7 | Bxf7# | e6 |
| mate-601201692ebbff4788ea | Sicilian Alapin | Bxd6 | Qxf7# | Ne5 |
| mate-5782b953b63443292bb5 | Caro-Kann Advance | Nxd5 | Nf3# | Nf4 |
| mate-d8515a7dd5aa19fbc135 | Caro-Kann Advance | Nfe2 | Nf3# | Bg2 |
| mate-9763f89f560a2bb76d7f | Caro-Kann Advance | Nd7 | Nd6# | Nec6 |
| mate-fc259f0b2cc8ddc7e82d | Caro-Kann Advance | Nxe5 | Qxh7# | Qh4 |
| mate-e5d045c86ba666e4b321 | Slav Defense | Nxc6 | Qf2# | Nxe4 |
| mate-ac2e4fc672c3e3bd3829 | Slav Defense | Qb3 | Qxd2# | Nxe4 |
| mate-b1979d07f0cc105a2635 | Slav Defense | Rb8 | Bxf7# | e6 |
| mate-3d86c7b73eab395e5054 | Slav Defense | Ne7 | Nd6# | Nxc3 |
| mate-ece2ec5c6268e1558d28 | Slav Defense | Bxg2 | Qxf7# | g6 |
| mate-7851cfb61f51489621d1 | Polerio Defense | Nd7 | Qxf7# | cxb5 |
| mate-5651ceeaa06845048146 | Polerio Defense | Nd7 | Qxf7# | O-O |
| mate-13e2ca05cefd226dbab1 | Polerio Defense | Nd7 | Qxf7# | Nxc6 |
| mate-1422272c1b96c709b51d | Polerio Defense | Kf8 | Qxf7# | O-O |
| mate-46dba534658fb5964998 | Polerio Defense | Nd7 | Qxf7# | Nxc6 |
| mate-dc8bade7e99cf0bc6f5f | Polerio Defense | Nd7 | Qxf7# | Be7 |
| mate-f3cab9d5b464e948cc4d | Polerio Defense | Nd7 | Qxf7# | h6 |
| mate-b13f85957f8d1d6ff649 | Polerio Defense | Nd7 | Qxf7# | Bg4 |
| mate-bb43cdc58c54e246a59d | Polerio Defense | Qd8 | Qxf7# | Qxf3 |
| mate-fd05f205b3ad768efae3 | Polerio Defense | Kf1 | Qd1# | Nxf3 |
| mate-cadf904082a8503eaf6b | Budapest Gambit | axb4 | Nd3# | Nxe5 |
| mate-f387253860921a4a122a | Budapest Gambit | g3 | Nxf3# | Nxe5 |
| mate-fca19b739d284bfb1ece | Budapest Gambit | axb4 | Nd3# | e3 |
| mate-a90813d2d339de088228 | Budapest Gambit | g3 | Nf3# | e3 |
| mate-ad0c2af8cabd57205737 | Budapest Gambit | Nfd2 | Bxf2# | e3 |
| mate-d95e7c695040d98c4263 | Budapest Gambit | e6 | Nxf3# | Nbxd2 |
| mate-892665e3c8e08b2491a1 | Budapest Gambit | e6 | Nxf3# | Bxd2 |
| mate-6882aaeb34d331335926 | Budapest Gambit | Bd2 | Nd3# | Qd4 |
| mate-122e8fa2d43172306fc8 | Budapest Gambit | g3 | Nf3# | Qd4 |
| mate-c2012d93ae03f02012f6 | Italian Game | Nxd5 | Qxh7# | Bf5 |
| mate-a38108da21d5c2a081a6 | Italian Game | Bxd4 | Qf7# | Kxe8 |
| mate-b5da7995579abc362f81 | Italian Game | Bxd4 | Qf7# | Rxg8 |
| mate-40b7fb1f967ab5a75944 | Italian Game | Bxd4 | Qf7# | hxg6 |
| mate-3134638404093a3b3d05 | Italian Game | Bxd4 | Qf7# | Nxb3 |
| mate-a886cf8dfcbfd31bb97e | Italian Game | gxh6 | Qxf7# | Qxd4 |
| mate-a822766332d05320978b | Italian Game | gxh6 | Qxf7# | Qxd4 |
| mate-159fec10c14e6067e5ca | Italian Game | Bxd4 | Qxf7# | Qxd4 |
| mate-38ff786da9e51e6641e7 | Italian Game | Bxd4 | Qxf7# | Qxd4 |
| mate-9188738214d8a9d0d23f | Ruy Lopez | Rb8 | Qxd8# | Qxg5 |
| mate-0cc2ea49fee68152b532 | French Defense | Bxe6 | Qxh2# | Qxg4 |
| mate-09d60c24f9dc0095a5e7 | French Defense | Kd1 | Qxd2# | Qxe6+ |
| mate-03334dc8d2cd125ecfd5 | French Defense | Nxf2 | Qxd8# | Qxg5 |
| mate-0189679a9c203f575856 | French Defense | Nxf2 | Qxd8# | Qxh4 |
| mate-562a767cf1f883d7e69d | Sicilian Alapin | Nxf7 | Qh2# | hxg4 |
| mate-214f5e0aa7e6dded41db | Sicilian Alapin | c6 | Qxd1# | gxf3 |
| mate-29f20239b9e1e862856e | Sicilian Alapin | c6 | Qxd1# | gxf3 |
| mate-cb041e09f70cdff8abfa | French Advance | Nxe5 | Nd6# | Qc7 |
| mate-01f56e2d3ca18fdd646a | French Advance | Nxe5 | Nd6# | dxc4 |
| mate-f2e03b7e8aa465532786 | French Advance | Bxh7 | Qxg2# | Nxg5 |
| mate-7b9a3d484c9918b386eb | French Advance | Rb8 | Nd6# | Nxc4 |
| mate-bd2652df1854354838fb | French Advance | Rb8 | Nd6# | dxe4 |
| mate-fe42aec9da5577f080f7 | Anti-London | Nxe5 | Qxh7# | Bxd2+ |
| mate-903e96846ce7e3e7bee6 | Anti-London | Ndxe5 | Qxh7# | Re8 |

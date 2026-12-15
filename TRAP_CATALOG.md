# Trap catalog

Generated 2026-12-15 from `data/traps.json` (168 entries: 51 traps, 63 opponent mistakes, 54 counter-traps;
159 verified, 7 weak, 2 refuted, 0 unverified).

## Where the entries come from

1. **Documented** — traps collected from the literature with sources (`data-src/traps-research/`). Every move order was replayed with
   chess.js; names are used only when a source uses them. A documented claim is *not* trusted: the engine decides.
2. **Mined** — at every position of every course, each move that real players in the Lichess sample actually play was searched with
   Stockfish. A move that costs the mover ≥ 100 cp is an error; it is called a **trap** when it is also tempting (≥ 8 % of 1000–1999
   players choose it, n ≥ 100), otherwise an **opponent mistake**; the same test on the student's own side yields **counter-traps**
   (≥ 5 %). No quota: everything that passes is included.

## Verification (per entry)

- Legality of setup, mistake and punishment (chess.js, strict SAN).
- `vBefore` / `vTrigger`: best-play value before and after the mistake **from the trapper's side**. Verified = the mistake costs ≥ 100 cp
  and leaves the trapper ≥ +1.00 (for counter-traps the loss alone decides). 50–99 cp = *weak*; < 50 cp = *refuted*.
- The punishment shown is the engine's line unless the documented first move is within 60 cp of it.
- When the literature blames move A but the engine finds the decisive error on move B of the same sequence, the entry is anchored
  on B and the original claim is kept (`reanchored`).
- Best defence, the trapper's alternatives, the victim's best resistance after the punishment, and a look-alike position where
  the trap does **not** work (`avoided.decoy`) are stored for the Escape / Trap-Hunter / Radar exercises.
- Frequency `[position games, mistake games]` and how often the punishment was actually found, per rating band. Unknown stays unknown.

## Tiers

| Tier | Rule |
|---|---|
| **S** — sound tactical opportunity | setup independently playable (value before ≥ −0.30, own setup moves lose ≤ 50 cp) · reward winning (≥ +3.00 or mate) · the mistake is measured in ≥ 5 % of 1000–1999 games (n ≥ 200) |
| **A** — strong practical trap | setup reasonable (value before > −0.70) · mistake measured in ≥ 2 % of games (n ≥ 100) |
| **B** — situational | verified by the engine, but the frequency is unknown or below 2 % |
| **C** — risky / speculative | value before ≤ −0.70, or the trapper's own setup moves lose > 100 cp |
| **R** — refuted | setup is ≤ −1.50 with correct play, or the claimed mistake is not confirmed. Taught only as defensive awareness. |

## Trap opportunity score (0–100)

Weighted mean of the **known** components — setup soundness 25 · measured mistake frequency 20 · tactical reward 20 · execution
simplicity 15 · recovery safety 10 · evidence quality 10. If the frequency is unknown that component is left out and the others are
renormalised (the card says «التكرار غير معروف»). Simplicity uses the measured rate at which players found the first punishing
move when ≥ 30 games reached the trigger, otherwise a heuristic (quiet first move, single winning move, length). The weights are
the brief's starting values; they were **not** calibrated against outcomes, and the score is a ranking aid, **never a probability
of winning**. The app shows five separate ratings (effect, frequency, safety, difficulty, confidence) next to it.

## Fried Liver Attack (54)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| عقاب أكل الوزير الغافل: مات على f7 *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Nd4` → `Qf7#` | +2.39 → mate | mate | 38% of 332 · 27% of 212 · – | 99 |
| عقاب هروب الملك لـ e7: مات بحصان *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nd4 9.Bxd5+` | `Ke7` → `Qf7+ Kd6 Ne4#` | +1.84 → mate | mate | 19% of 43 · 33% of 73 · – | 93 |
| عقاب أكل فيل d5 بالوزير *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nd4 9.Bxd5+` | `Qxd5` → `Qxd5+ Ke7 Qxe5+ Ne6 d3` | +1.84 → +6.85 | rook | 26% of 43 · 12% of 73 · – | 86 |
| Fried Liver Attack: 7...Kg8? trap *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+` | `Kg8` → `Bxd5+ Qxd5 Qxd5+ Be6 Qxe6#` | +0.84 → mate | mate | 13% of 828 · 6% of 753 · 1% of 167 | 85 |
| عقاب رجوع الملك e8 وترك الحصان على d5 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+` | `Ke8` → `Bxd5 Qf6 Bxc6+ bxc6 Qh5+` | +0.84 → +2.49 | piece | 43% of 828 · 29% of 753 · 14% of 167 | 84 |
| عقاب تطوير الفيل ونسيان f7 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Bd7` → `Qf7#` | +2.39 → mate | mate | 2% of 332 · 7% of 212 · – | 82 |
| عقاب أكل بيدق f2 بالفيل *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8 6.Bb3` | `Bxf2+` → `Kxf2 d5 d3 h6 Nf3` | +1.30 → +3.33 | pawn | – · 26% of 57 · – | 82 |
| عقاب حصان b4 اللي نسي f7 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Nb4` → `Qf7#` | +2.39 → mate | mate | 4% of 332 · 2% of 212 · – | 81 |
| عقاب فيل c5 اللي ترك f8 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Bc5` → `Qf7#` | +2.39 → mate | mate | 5% of 332 · 3% of 212 · – | 81 |
| عقاب أكل الرخ بحصان c2 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nb4 9.O-O c6 10.d4 Nxc2 11.dxe5` | `Nxa1` → `Rd1 h6 Nxd5 Qxd5 Bxd5+` | +3.16 → +7.87 | exchange | – · – · – | 80 |
| عقاب الوزير e7 وحصان c6 الضعيف *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Qe7` → `Bxc6+ Bd7 Bxd7+ Qxd7 Nc3` | +2.39 → +5.52 | piece | 10% of 332 · 16% of 212 · – | 80 |
| عقاب الوزير f6 وحصان d5 المعلّق *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+` | `Qf6` → `Bxd5+ Be6 Bxc6 bxc6 Qxc6` | +0.84 → +2.39 | piece | 18% of 828 · 21% of 753 · 20% of 167 | 77 |
| عقاب أكل حصان g5 وبيدق c6 المتقدم *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8 6.Bb3 Bxf2+ 7.Kxf2 d5 8.exd5 Ng4+ 9.Kg1` | `Qxg5` → `dxc6 a5 h3 a4 Bc4` | +3.61 → +4.69 | attack | – · – · – | 76 |
| عقاب أكل فيل d5 بالوزير: وزير مقابل فيل *(unnamed)* | mistake | verified · S | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Qxd5` → `Qxd5 Bf5 d3 Rd8 Qf3` | +2.39 → +5.10 | rook | 9% of 332 · 5% of 212 · – | 75 |
| عقاب أكل c2: فتح الوسط على ملك e6 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nb4 9.O-O c6 10.d4` | `Nxc2` → `dxe5 Bc5 Nxd5 cxd5 Bg5` | +0.72 → +3.15 | piece | – · – · – | 74 |
| عقاب Qf6: الوزير بيدافع عن f7 وبيخسر *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Ke7 6.Bc4 Rf8 7.O-O d6 8.Nc3 h6 9.Nh7 Nxh7 10.Nd5+ Ke8 11.Qh5+ Rf7 12.Nb6` | `Qf6` → `Bxf7+ Qxf7 Qxf7+ Kxf7 Nxa8` | +1.96 → +4.17 | rook | unknown | 74 |
| عقاب Bg4: فيل بيهدّد الوزير بس بيضيع *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Ke7 6.Bc4 Rf8 7.O-O d6 8.Nc3` | `Bg4` → `Nd5+ Nxd5 Qxg4 Nd4 exd5` | +1.43 → +4.57 | attack | – · – · – | 72 |
| Two Knights, Polerio line: 8.Ba4? pitfall *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6` | `Ba4` → `h6 Nf3 e4 Ne5 Qd4` | -0.20 → +1.52 | attack | 51% of 278 · 43% of 877 · 14% of 887 | 70 |
| عقاب حصان f5 وحصان e4 المعلّق *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Nxe4 5.Bxf7+ Ke7 6.d4 Nxd4 7.c3` | `Nf5` → `Qd5 d6 Qxe4 c6 Bb3` | +3.01 → +4.11 | piece | – · – · – | 70 |
| عقاب رجوع الوزير d8: Bxb5 بتثبيت *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5 6.Bf1 Qxd5 7.Nc3` | `Qd8` → `Bxb5 Qd6 Qe2 Bd7 Qc4` | +0.65 → +2.04 | pawn | – · – · – | 69 |
| عقاب ضحية الفيل على f2 (مع h6) *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8 6.Bb3 d5 7.exd5` | `Bxf2+` → `Kxf2 h6 Nf3 Nd4 Rf1` | +1.63 → +3.21 | exchange | – · – · – | 68 |
| عقاب ضحية الفيل f2 مع كش حصان g4 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8 6.Bb3 d5 7.exd5 Nd4 8.Nc3 Nxb3 9.axb3` | `Bxf2+` → `Kxf2 Ng4+ Kg1 Qxg5 h3` | +2.36 → +3.51 | attack | – · – · – | 68 |
| Polerio / Bd7: the automatic castle *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 Nxd5 9.Bxd7+ Qxd7 10.Nxe5 Qe6 11.Nd3 O-O` | `O-O` → `Qxe2` | -0.46 → +6.90 | queen | unknown | 67 |
| عقاب h6: شوكة الحصان على f7 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8 6.Bb3` | `h6` → `Nf7 Qe8 Nxh8 d5 Bxd5` | +1.30 → +3.21 | rook | – · 11% of 57 · – | 67 |
| عقاب ملك e7 وفيل d5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+` | `Ke7` → `Bxd5 Nd4 Qf7+ Kd6 Na3` | +0.84 → +2.01 | piece | 4% of 828 · 4% of 753 · 2% of 167 | 66 |
| عقاب الوزير f6 وحصان d5 المكشوف *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7` | `Qf6` → `Bxd5 Bc5 O-O Rf8 Nc3` | +0.86 → +3.98 | attack | 4% of 955 · 4% of 845 · 1% of 177 | 65 |
| عقاب Nf5: تثبيت الحصان بـ Qf3 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Nxe4 5.Bxf7+ Ke7 6.d4 h6 7.Nxe4 Kxf7 8.d5 Nd4 9.c3` | `Nf5` → `Qf3 d6 g4 g6 gxf5` | +2.29 → +3.49 | exchange | – · – · – | 64 |
| عقاب حصان e7 وكش الفيل على f7 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5` | `Ne7` → `Bf7+ Kd7 Qd3+ Nd5 Bxd5` | +2.39 → +5.54 | piece | 3% of 332 · 3% of 212 · – | 63 |
| عقاب ملك d7 ومطاردة بالوسط *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Ne7 9.d4 c6 10.dxe5` | `Kd7` → `Bg5 Kc7 Bxd5 cxd5 Nb5+` | +2.01 → +3.07 | attack | – · – · – | 63 |
| انتبه من فيل b3 قدّام حصان a5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5` | `Bb3` → `Nxb3 axb3 h6 Nf3 e4` | -0.10 → +1.37 | pawn | 9% of 750 · 7% of 1732 · 1% of 1203 | 59 |
| عقاب أكل e4 بالحصان: تضحية الفيل على f7 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5` | `Nxe4` → `Bxf7+ Ke7 d4 h6 Nxe4` | +0.31 → +2.12 | attack | 6% of 5004 · 6% of 4804 · 6% of 2302 | 58 |
| تحذير: Qe2 بدل Bb5+ *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5` | `Qe2` → `Nxc4 Qxc4 Qxd5 Qxd5 Nxd5` | -0.10 → +1.12 | pawn | 7% of 750 · 7% of 1732 · 3% of 1203 | 58 |
| عقاب Qe7: Bxf7+ بحماية الحصان *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5` | `Qe7` → `Bxf7+ Kd8 Bb3 Ke8 Nf7` | +0.31 → +1.98 | pawn | 6% of 5004 · 1% of 4804 · 0% of 2302 | 56 |
| عقاب Bc5: التطوير بدون h6 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2` | `Bc5` → `d3 O-O O-O h6 Nf3` | +0.02 → +1.10 | attack | – · 13% of 120 · 7% of 171 | 56 |
| انتبه من Bb3 قبل ما ترجّع الفيل f1 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 b5` | `Bb3` → `Nxb3 Qxb3 Qxd5 O-O Bb7` | -0.70 → +1.02 | exchange | – · 19% of 73 · 11% of 72 | 54 |
| عقاب فيل c5 المبكّر وبيدق e5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3` | `Bc5` → `Nxe5 Nc6 Nf3 d5 exd5` | +0.43 → +1.60 | pawn | 3% of 143312 · 3% of 200463 · 2% of 103029 | 52 |
| انتبه من دفع d6 المتسرّع *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4 6.c3 Nf5` | `d6` → `Nxd6 Be2 h6 Nf3 e4` | -0.88 → +0.82 | pawn | – · 21% of 82 · 10% of 71 | 52 |
| انتبه من Bb3 قدّام حصان d4 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 b5` | `Bb3` → `Nd4 d3 Bg4 f3 Bh5` | -0.56 → +0.45 | pawn | 14% of 81 · 9% of 230 · 12% of 278 | 51 |
| انتبه من Bxd5+ لأنو ملكه بيحمي d5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6` | `Bxd5+` → `Qxd5 Qxd5+ Kxd5 d3 Kd6` | -0.87 → +3.99 | attack | 20% of 186 · 3% of 283 · 1% of 96 | 50 |
| انتبه من a3 قدّام حصان b4 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke6 8.Nc3 Nb4` | `a3` → `Nxc2+ Kd1 Nxa1 Nxd5 Qh4` | -0.86 → +0.62 | piece | 16% of 38 · 11% of 97 · 9% of 47 | 50 |
| انتبه من أخد e4 وشوكة البيدق d5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Nxe4` | `Nxe4` → `d5 Bd3 dxe4 Bxe4 Bd7` | -2.12 → +1.33 | attack | 29% of 284 · 29% of 293 · 10% of 124 | 45 |
| تحذير: Nxe4 بعد Bxf7+ *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Nxe4 5.Bxf7+ Ke7` | `Nxe4` → `Kxf7 c4 Be7 d3 Rf8` | -2.13 → +0.29 | attack | 61% of 38 · 61% of 97 · 64% of 70 | 44 |
| انتبه من تبادل الوزراء بعد أخد c6 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5 Qf6 9.Bxc6+ bxc6` | `Qxf6` → `gxf6 d3 Rg8 g3 a5` | -2.55 → -1.34 | attack | – · – · – | 43 |
| انتبه من التبييت قبل ما تحمي حصان g5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5 5.Bxf7+ Kf8` | `O-O` → `h6 d4 Bxd4 Bc4 hxg5` | -1.37 → +3.12 | piece | 21% of 53 · 15% of 104 · 2% of 49 | 42 |
| تحذير: Qf3 وترك حصان g5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5` | `Qf3` → `Qxg5 Bxd5 Nd4 Qxf7+ Kd8` | -1.18 → +1.05 | rook | 22% of 2001 · 16% of 1350 · 9% of 245 | 41 |
| تحذير: Nxf7 بدل Bxf7+ *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Nxe4` | `Nxf7` → `Qh4 Qe2 Nd4 g3 Nxe2` | -2.12 → +0.46 | attack | 54% of 284 · 35% of 293 · 33% of 124 | 41 |
| انتبه من تبادل الوزراء قبل Bxc6+ *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Ke8 8.Bxd5 Qf6` | `Qxf6` → `gxf6 Bxc6+ bxc6 d3 Rg8` | -2.50 → -1.27 | attack | 22% of 54 · 19% of 67 · – | 38 |
| انتبه من التبييت قبل c3 ضد حصان d4 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nd4` | `O-O` → `Bg4 f3 Bf5 Nc3 Bc5` | -0.70 → +0.33 | pawn | 10% of 343 · 11% of 436 · 16% of 253 | 37 |
| انتبه من التبييت بدل أخد f7 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5` | `O-O` → `O-O Nc3 Nd4 Nf3 c6` | -1.12 → +0.50 | attack | 6% of 499 · 7% of 493 · 7% of 258 | 36 |
| انتبه من d3 بدل ضحية f7 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5` | `d3` → `f6 Nc3 Bb4 Ne4 Be6` | -1.18 → +0.39 | attack | 16% of 2001 · 10% of 1350 · 5% of 245 | 30 |
| انتبه من تبادل الوزراء بعد Be6 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Qf6 8.Bxd5+ Be6` | `Qxf6+` → `gxf6 Bxe6+ Kxe6 d3 h5` | -2.35 → -0.76 | attack | 19% of 79 · 15% of 100 · – | 30 |
| انتبه من أخد d5 بالوزير *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Nxd5 6.Nxf7 Kxf7 7.Qf3+ Qf6` | `Qxd5+` → `Ke8 c3 a6 d3 Bf5` | -2.39 → -0.79 | attack | 14% of 130 · 11% of 148 · 14% of 37 | 19 |
| Fried Liver Attack (the Nxf7 sacrifice) | trap | weak | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5` | `Nxd5` → `Nxf7 Kxf7 Qf3+ Ke6 Nc3` | +0.24 → +1.18 | – | 63% of 3373 · 36% of 3762 · 12% of 1876 | – |
| Traxler / Wilkes-Barre Counterattack | counter | weak | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 Bc5` | `Nxf7` → `Bxf2+ Kf1 Qe7 Nxh8 d5` | -1.12 → -0.54 | – | 74% of 499 · 51% of 493 · 30% of 258 | – |

## Vienna Gambit (25)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| عقاب وزير e7 قدّام بيدق e5 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5` | `Qe7` → `Qe2 Ng8 d4 Qh4+ Kd1` | +0.62 → +1.85 | attack | 19% of 501 · 30% of 693 · 31% of 217 | 80 |
| عقاب حصان c6 قدّام مركز قوي *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.fxe5 Nxe4 5.Qf3 Nxc3 6.bxc3` | `Nc6` → `d4 Be6 Rb1 Na5 Bd3` | +0.08 → +1.18 | attack | – · 29% of 35 · 17% of 75 | 77 |
| عقاب الوزير e7 اللي ضيّع تطويره *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4 Ng6 6.e5` | `Qe7` → `Qe2 Ng8 Nf3 Qd8 Qe4` | +1.45 → +2.63 | attack | – · 21% of 76 · 13% of 40 | 77 |
| عقاب التبييت: الهدية اليونانية على h7 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Ng8 5.Nf3 Bc5 6.d4 Bb6 7.Bxf4 Ne7 8.Bd3` | `O-O` → `Bxh7+ Kh8 Ng5 Ng6 Bxg6` | +2.12 → +5.94 | attack | – · – · – | 76 |
| عقاب حصان e7 وفيل d7 المعلّق *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4 Nc6 6.e5 Ng8 7.Nf3 d6 8.Bb5 Bd7 9.Qe2 dxe5 10.d5` | `Nce7` → `Nxe5 Bxb5 Qxb5+ c6 dxc6` | +3.01 → +4.90 | piece | unknown | 76 |
| عقاب بيدق f3 اللي ما رجّع شي *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Qe7 5.Qe2` | `f3` → `Nxf3 Ng8 d4 d5 Nxd5` | +2.18 → +3.45 | exchange | 12% of 73 · 14% of 169 · 4% of 56 | 73 |
| عقاب حصان g4 وبيدق e5 اللي بيضرب f6 *(unnamed)* | mistake | verified · S | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4` | `Neg4` → `e5 Bb4 exf6 Nxf6 Bd3` | +1.41 → +3.86 | pawn | 14% of 100 · 7% of 201 · 5% of 82 | 73 |
| عقاب حصان g4 اللي ما حدا بيحميه *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5` | `Ng4` → `Qxg4 d6 Qxf4 dxe5 Qxe5+` | +0.62 → +3.76 | piece | 9% of 501 · 2% of 693 · 2% of 217 | 70 |
| عقاب d6 وحصان d5 على الوزير *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Qe7 5.Qe2 Ng8 6.d4 Nc6 7.Nf3` | `d6` → `Nd5 dxe5 Nxe7 Bxe7 dxe5` | +2.12 → +4.16 | rook | – · – · – | 70 |
| عقاب حصان h5 المكشوف *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5` | `Nh5` → `Qxh5 Nc6 Bc4 g6 Qe2` | +0.62 → +3.40 | attack | 8% of 501 · 2% of 693 · 2% of 217 | 69 |
| عقاب حصان e7 وهجوم h7 *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4 Ng6 6.e5 Ng8 7.Nf3 Bb4 8.Bc4` | `N8e7` → `Ng5 Rf8 O-O d5 exd6` | +1.30 → +3.82 | piece | – · – · – | 69 |
| عقاب Bc5: d4 بيطرد الفيل *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Ng8 5.Nf3` | `Bc5` → `d4 Bb4 Bxf4 d5 Bd3` | +0.77 → +1.95 | pawn | 6% of 217 · 8% of 373 · 6% of 125 | 68 |
| عقاب حصان d5 وكشات الوزير *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5` | `Nd5` → `Nxd5 Qh4+ Ke2 f3+ Ke3` | +0.62 → +2.94 | piece | 4% of 501 · 2% of 693 · 1% of 217 | 67 |
| عقاب b5: Nxb5 بتفتح الجناح *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 d6 4.Nf3 Bg4 5.h3 Bxf3 6.Qxf3 Nc6 7.Bb5 a6 8.Ba4` | `b5` → `Nxb5 Nd7 Nxd6+ cxd6 Bxc6` | +0.82 → +2.94 | exchange | – · – · – | 67 |
| عقاب الوزير e7 والفيل e2 *(unnamed)* | trap | verified · S | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4 Nc6 6.e5` | `Qe7` → `Be2 Ng8 Nf3 d6 O-O` | +1.79 → +3.17 | attack | 26% of 39 · 15% of 86 · 18% of 33 | 66 |
| عقاب f6 وبنية c6 المضاعفة *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Ng8 5.Nf3` | `f6` → `d4 d5 Bxf4 Nc6 Bb5` | +0.77 → +2.34 | pawn | 11% of 217 · 4% of 373 · 2% of 125 | 65 |
| عقاب Nc6: fxe5 بيطرد الحصان *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4` | `Nc6` → `fxe5 Nxe5 d4 Ng6 e5` | -0.21 → +1.50 | attack | 16% of 1238 · 17% of 2165 · 10% of 1287 | 63 |
| Würzburger Trap | trap | verified · B | `1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.fxe5 Nxe4 5.d3 Qh4+ 6.g3 Nxg3 7.Nf3 Qh5 8.Nxd5 Bg4 9.Nf4 Bxf3 10.Nxh5 Bxd1 11.hxg3` | `Bxc2` → `b3` | +0.10 → +2.23 | attack | unknown | 58 |
| عقاب فيل c5 بدل d5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4` | `Bc5` → `fxe5 Ng8 d4 Bb6 Qg4` | -0.21 → +3.27 | pawn | 3% of 1238 · 4% of 2165 · 2% of 1287 | 58 |
| عقاب Bb4: fxe5 وQg4 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nc3 Nf6 3.f4` | `Bb4` → `fxe5 Bxc3 dxc3 Nxe4 Qg4` | -0.21 → +2.48 | attack | 3% of 1238 · 4% of 2165 · 3% of 1287 | 57 |
| عقاب h6 وضغط على f7 وg6 *(unnamed)* | mistake | verified · C | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6 4.fxe5 Nxe5 5.d4 Ng6 6.e5 Ng8 7.Nf3 d6 8.exd6 Bxd6 9.Bc4 Nf6 10.O-O` | `h6` → `Qd3 c6 Bd2 b5 Bb3` | +0.40 → +1.74 | attack | unknown | 46 |
| انتبه من Nf3 قبل أخد e5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nc3 Nf6 3.f4 Nc6` | `Nf3` → `exf4 Bc4 Bb4 O-O O-O` | -1.50 → +0.17 | attack | 26% of 201 · 25% of 363 · 34% of 149 | 35 |
| انتبه من Nf3 بدل طرد حصان f6 *(unnamed)* | counter | verified | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4` | `Nf3` → `d5 exd5 Nxd5 Bb5+ Nc6` | -0.82 → +0.45 | attack | 11% of 612 · 14% of 863 · 18% of 313 | 34 |
| انتبه من Nf3 بدل Qe2 *(unnamed)* | counter | verified | `1.e4 e5 2.Nc3 Nf6 3.f4 exf4 4.e5 Qe7` | `Nf3` → `d6 d4 dxe5 dxe5 Nh5` | -1.85 → -0.04 | attack | 17% of 103 · 10% of 223 · 11% of 75 | 29 |
| Vienna Gambit: 3...exf4? 4.e5 *(unnamed)* | trap | weak | `1.e4 e5 2.Nc3 Nf6 3.f4` | `exf4` → `e5 Ng8` | -0.21 → +0.82 | – | 49% of 1238 · 39% of 2165 · 22% of 1287 | – |

## Sicilian Alapin (3)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Alapin: 2...d6 3.d4 Nf6 4.dxc5 Nxe4?? 5.Qa4+ *(unnamed)* | trap | verified · B | `1.e4 c5 2.c3 d6 3.d4 Nf6 4.dxc5` | `Nxe4` → `Qa4+ Bd7 Qxe4` | +0.37 → +3.13 | exchange | – · – · – | 71 |
| انتبه من d4 قبل تأمين e4 *(unnamed)* | counter | verified | `1.e4 c5 2.c3 Nf6` | `d4` → `Nxe4 Nf3 d5 Nbd2 cxd4` | -0.19 → +0.89 | exchange | 22% of 45 · 11% of 414 · 4% of 1217 | 55 |
| Alapin: Szabo-Barcza trap (5.Bc4 e6 6.Qxd4 Nc6 7.Qe4 d6? 8.Bxd5) | trap | refuted · R | `1.e4 c5 2.c3 Nf6 3.e5 Nd5 4.d4 cxd4 5.Bc4 e6 6.Qxd4 Nc6 7.Qe4` | `d6` → `exd6 Nf6 Qe2 Bxd6 Nf3` | -0.62 → -0.17 | – | unknown | – |

## French Advance (11)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| French Advance: Qxd4?? Bb5+ (Milner-Barry-type trap) | trap | verified · B | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 cxd4 7.cxd4 Nxd4 8.Nxd4` | `Qxd4` → `Bb5+ Bd7 Bxd7+ Kxd7 Qxd4` | +3.18 → +6.66 | rook | – · – · – | 86 |
| عقاب حصان e7 اللي ما حسب b4 *(unnamed)* | trap | verified · A | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 Bd7 7.dxc5 Bxc5 8.O-O` | `Nge7` → `b4 Nxb4 cxb4 Bd4 Nxd4` | +0.71 → +3.44 | pawn | – · – · 26% of 110 | 83 |
| عقاب أكل d4 بالحصان *(unnamed)* | trap | verified · S | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 cxd4 7.cxd4` | `Nxd4` → `Nxd4 Bc5 Nb5 a6 Nd6+` | 0.00 → +3.23 | pawn | – · 19% of 91 · 5% of 204 | 72 |
| انتبه من التبييت وبيدق d4 المضغوط *(unnamed)* | counter | verified | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Be2 cxd4 7.cxd4 Nge7` | `O-O` → `Nf5 Na3 Nfxd4 Nxd4 Qxd4` | -0.38 → +1.06 | pawn | – · 53% of 36 · 33% of 60 | 70 |
| عقاب كش الفيل b4 المبكّر *(unnamed)* | trap | verified · A | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 Bd7 7.Bc2 cxd4 8.cxd4` | `Bb4+` → `Nc3 Nge7 O-O Na5 Ne2` | -0.16 → +1.16 | attack | – · 21% of 33 · 17% of 114 | 69 |
| French Advance: 9...O-O? 10.g4! (ChessBase trap 1) *(unnamed)* | trap | verified · B | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Nge7 6.Na3 cxd4 7.cxd4 Nf5 8.Nc2 Be7 9.Bd3` | `O-O` → `g4 Nh4 Nxh4 Bxh4` | +0.44 → +1.88 | attack | – · – · – | 67 |
| عقاب كش الفيل b4 وزوج الفيلين *(unnamed)* | trap | verified · A | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 cxd4 7.cxd4` | `Bb4+` → `Nc3 Bd7 Be3 Na5 O-O` | 0.00 → +1.26 | attack | – · 14% of 91 · 11% of 204 | 66 |
| عقاب حصان e7 وضغط d5 *(unnamed)* | trap | verified · A | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6 6.Bd3 Bd7 7.Bc2 cxd4 8.cxd4` | `Nge7` → `Nc3 h6 O-O Na5 Rb1` | -0.16 → +1.00 | attack | – · 24% of 33 · 15% of 114 | 58 |
| تحذير: Bb5 بعد Bd7 بتخسر بيدق *(unnamed)* | counter | verified | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Bd7` | `Bb5` → `Nxe5 Nxe5 Bxb5 Na3 Bc6` | -0.31 → +1.50 | pawn | 19% of 64 · 20% of 334 · 7% of 825 | 58 |
| تحذير: Be3 بيترك b2 والرخ a1 *(unnamed)* | counter | verified | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6` | `Be3` → `Qxb2 Qb3 Qxa1 dxc5 Nh6` | -0.50 → +1.19 | rook | 21% of 219 · 9% of 1393 · 1% of 1975 | 50 |
| French Advance: 6...Bb5? 7.dxc5 Bxc5? 8.b4 (ChessBase trap 2) *(unnamed)* | trap | verified · R | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Bd7 5.Nf3 Qb6 6.Bd3 Bb5 7.dxc5 Bxc5 8.b4 Bxd3 9.bxc5` | `Qxc5` → `Qxd3` | -1.89 → +3.99 | exchange | unknown | 30 |

## Caro-Kann Advance (6)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Caro-Kann Advance, Tal: 4.h4 e6?? 5.g4 *(unnamed)* | trap | verified · A | `1.e4 c6 2.d4 d5 3.e5 Bf5 4.h4` | `e6` → `g4 Bg6 h5 Bxc2 Qxc2` | +0.31 → +2.91 | pawn | 62% of 47 · 28% of 440 · 8% of 911 | 77 |
| عقاب فيل f5 مع حصان c6 المسمّر *(unnamed)* | trap | verified · A | `1.e4 c6 2.d4 d5 3.e5 c5 4.dxc5 Nc6 5.Bb5` | `Bf5` → `Nf3 e6 Nd4 Ne7 O-O` | +0.46 → +1.68 | attack | 27% of 30 · 35% of 60 · 36% of 84 | 72 |
| عقاب cxd4 وهجوم f5 *(unnamed)* | mistake | verified · B | `1.e4 c6 2.d4 d5 3.e5 Bf5 4.Nc3 e6 5.g4 Bg6 6.Nge2 c5 7.h4` | `cxd4` → `Nxd4 h5 Bb5+ Nd7 f4` | +0.10 → +1.13 | attack | – · – · – | 63 |
| انتبه من Bf4 قبل تأمين c5 *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.e5 c5 4.dxc5 Nc6 5.Nf3 Bg4` | `Bf4` → `e6 Nbd2 Bxc5 Bd3 Nge7` | -0.53 → +0.52 | attack | 21% of 70 · 16% of 138 · 14% of 148 | 58 |
| عقاب Bf5 وبيدق c5 المحمي بـ b4 *(unnamed)* | mistake | verified · A | `1.e4 c6 2.d4 d5 3.e5 c5 4.dxc5` | `Bf5` → `b4 e6 Bb5+ Nc6 Nf3` | +0.39 → +1.47 | attack | 5% of 222 · 8% of 377 · 4% of 521 | 52 |
| عقاب c5 وبيدق d5 المفتوح *(unnamed)* | mistake | verified · B | `1.e4 c6 2.d4 d5 3.e5 Bf5 4.Be3 Qb6 5.Qc1 e6 6.c4 Bxb1 7.Rxb1 Bb4+ 8.Bd2 Bxd2+ 9.Qxd2 dxc4 10.Bxc4` | `c5` → `d5 exd5 Qxd5 Nh6 Nf3` | 0.00 → +1.35 | attack | unknown | 51 |

## Caro-Kann Defense (9)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Caro-Kann Smothered Mate (4...Nd7 5.Qe2) | counter | verified | `1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Qe2` | `Ngf6` → `Nd6#` | +0.31 → mate | mate | – · – · 11% of 54 | 89 |
| انتبه من e6 قبل ما تأمّن الفيل *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.e5 Bf5 4.h4` | `e6` → `g4 Be4 f3 Bxc2 Qxc2` | +0.31 → +2.91 | pawn | 62% of 47 · 28% of 440 · 8% of 911 | 78 |
| انتبه من فيل f5 مع حصان c6 المسمّر *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.e5 c5 4.dxc5 Nc6 5.Bb5` | `Bf5` → `Nf3 e6 Nd4 Ne7 O-O` | +0.46 → +1.68 | attack | 27% of 30 · 35% of 60 · 36% of 84 | 72 |
| انتبه من h6 قبل ما تتحكم بـ e5 *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.Nf3` | `h6` → `Ne5 Qd6 Bf4 Nd7 Nxf7` | +0.45 → +2.07 | pawn | 14% of 44 · 11% of 447 · 8% of 868 | 58 |
| انتبه من Bg4 قبل ما تحمي b7 *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3` | `Bg4` → `Qb3 Nbd7 cxd5 e5 dxe6` | +0.13 → +1.18 | exchange | – · 12% of 193 · 7% of 881 | 56 |
| انتبه من Bf5 قبل ما تأمّن c5 *(unnamed)* | counter | verified | `1.e4 c6 2.d4 d5 3.e5 c5 4.dxc5` | `Bf5` → `b4 e6 Bb5+ Nc6 Nf3` | +0.39 → +1.47 | attack | 5% of 222 · 8% of 377 · 4% of 521 | 52 |
| عقاب Bxh7+: خد الفيل وتحمّل *(unnamed)* | mistake | verified · B | `1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6 5.c3 Qc7 6.h3 e6 7.Nf3 Bd6 8.O-O Nge7 9.Re1 O-O` | `Bxh7+` → `Kxh7 Ng5+ Kg6 Qg4 f5` | -0.40 → +1.06 | exchange | – · – · – | 49 |
| عقاب c5 المتقدّم وضربة e5 *(unnamed)* | mistake | verified · A | `1.e4 c6 2.c4 d5 3.exd5 cxd5` | `c5` → `e5 d4 exd4 Qxd4 a6` | -0.24 → +1.21 | attack | 11% of 64 · 6% of 217 · 2% of 423 | 46 |
| Classical Caro-Kann h-pawn attack (Milman-Fang) *(unnamed)* | counter | weak | `1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 5.Ng3 Bg6 6.h4 h6 7.Nf3 Nd7 8.h5 Bh7 9.Bd3 Bxd3 10.Qxd3 e6 11.Bf4 Bb4+ 12.c3 Be7 13.O-O-O Ngf6 14.Kb1 O-O 15.Ne5 c5 16.Qf3` | `Qb6` → `Nxd7 Nxd7 d5 exd5 Nf5` | +0.52 → +1.19 | – | unknown | – |

## Slav Defense (1)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Early ...Bf5 Slav b7 pitfall (cxd5 + Qb3) *(unnamed)* | counter | refuted | `1.d4 d5 2.c4 c6 3.Nf3 Bf5 4.cxd5 cxd5 5.Qb3` | `e6` → `Qxb7` | +0.87 → +1.29 | – | – · – · – | – |

## Polerio Defense (10)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Polerio 8.Ba4? h6 9.Nf3 e4 10.Ne5 Qd4 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6` | `Ba4` → `h6 Nf3 e4 Ne5 Qd4` | -0.20 → +1.52 | attack | 51% of 278 · 43% of 877 · 14% of 887 | 70 |
| عقاب رجوع الحصان لـ g1 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nf3 e4` | `Ng1` → `Bc5 d4 exd3 Qxd3 Qb6` | 0.00 → +1.20 | attack | – · 29% of 41 · 15% of 93 | 69 |
| عقاب فيل b3 قدّام حصان a5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5` | `Bb3` → `Nxb3 axb3 h6 Nf3 e4` | -0.10 → +1.37 | pawn | 9% of 750 · 7% of 1732 · 1% of 1203 | 59 |
| تحذير: لا تاكل e4 بالحصان بعد Ng5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5` | `Nxe4` → `Bxf7+ Ke7 d4 h6 Nxe4` | +0.31 → +2.12 | attack | 6% of 5004 · 6% of 4804 · 6% of 2302 | 58 |
| عقاب Qe2: Nxc4 وبيدق d5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5` | `Qe2` → `Nxc4 Qxc4 Qxd5 Qxd5 Nxd5` | -0.10 → +1.12 | pawn | 7% of 750 · 7% of 1732 · 3% of 1203 | 58 |
| تحذير: Bc5 وترك الحصان g5 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2` | `Bc5` → `d3 O-O O-O h6 Nf3` | +0.02 → +1.10 | attack | – · 13% of 120 · 7% of 171 | 56 |
| انتبه من أخد الفيل بحصان f6 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Bxd7+` | `Nxd7` → `d3 Nf6 c4 c6 Qa4` | -0.41 → +0.98 | attack | 8% of 63 · 25% of 167 · 10% of 59 | 55 |
| عقاب 8.b4: حصان بياكل الفيل *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.d3 h6 7.Nf3 Bd6` | `b4` → `Nxc4 dxc4 Bxb4+ Bd2 Bd6` | -0.54 → +1.50 | attack | – · – · – | 46 |
| الخصم أخد f3 بالحصان بدل بيدق g *(unnamed)* | mistake | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.d3 Nxc4 7.dxc4 h6 8.Nf3 e4 9.Nd4 Bg4 10.f3 exf3` | `Nxf3` → `Bc5 Qe2+ Kf8 Be3 Qe7` | -0.51 → +1.15 | attack | – · – · – | 45 |
| Fried Liver Attack | counter | weak | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5` | `Nxd5` → `Nxf7 Kxf7 Qf3+ Ke6 Nc3` | +0.24 → +1.18 | – | 63% of 3373 · 36% of 3762 · 12% of 1876 | – |

## Budapest Gambit (6)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| انتبه من فيل c5 في غامبيت بودابست *(unnamed)* | counter | verified | `1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.Bf4` | `Bc5` → `e3 d6 exd6 g5 Bg3` | +0.66 → +2.22 | attack | – · 33% of 40 · 12% of 173 | 77 |
| Kieninger Trap | trap | verified · B | `1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.Bf4 Nc6 5.Nf3 Bb4+ 6.Nbd2 Qe7 7.a3 Ngxe5` | `axb4` → `Nd3#` | -0.43 → mate | mate | – · – · – | 74 |
| Kieninger Trap (after knight exchange on e5) | trap | verified · B | `1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.Bf4 Nc6 5.Nf3 Bb4+ 6.Nbd2 Qe7 7.a3 Ngxe5 8.Nxe5 Nxe5` | `axb4` → `Nd3#` | -0.46 → mate | mate | – · – · – | 73 |
| Fajarowicz Miniature (Nd3# finish) | trap | verified · C | `1.d4 Nf6 2.c4 e5 3.dxe5 Ne4 4.Qc2 Bb4+ 5.Nd2 d5 6.exd6 Bf5 7.Qa4+ Nc6 8.a3 Nc5` | `dxc7` → `Qe7 Qd1 Nd3#` | +0.43 → +3.57 | rook | unknown | 55 |
| Budapest Alekhine 7.Nbd2? loses a pawn *(unnamed)* | trap | verified · C | `1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.e4 Nxe5 5.f4 Ng6 6.Nf3 Bb4+` | `Nbd2` → `Nxf4` | -0.84 → +1.19 | pawn | – · – · – | 46 |
| Budapest Alekhine 7.Bd2 Qe7 8.Bxb4? *(unnamed)* | trap | weak | `1.d4 Nf6 2.c4 e5 3.dxe5 Ng4 4.e4 Nxe5 5.f4 Ng6 6.Nf3 Bb4+ 7.Bd2 Qe7` | `Bxb4` → `Qxb4+ Qd2 Qxd2+ Nbxd2 Nxf4` | -0.78 → +0.06 | – | – · – · – | – |

## Italian Game (15)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Légal Trap (Cheron vs Jeanlose, 3...Nc6 order) | trap | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bc4 d6 4.Nc3 Bg4 5.h3 Bh5 6.Nxe5` | `Bxd1` → `Bxf7+ Ke7 Nd5#` | +1.94 → mate | mate | – · – · – | 90 |
| Légal Trap | trap | verified · B | `1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6 5.Nxe5` | `Bxd1` → `Bxf7+ Ke7 Nd5#` | +1.92 → mate | mate | – · – · – | 88 |
| Légal Trap in the Scotch Gambit order (Falkbeer vs NN) | trap | verified · B | `1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.c3 dxc3 5.Nxc3 d6 6.Bc4 Bg4 7.O-O Ne5 8.Nxe5` | `Bxd1` → `Bxf7+ Ke7 Nd5#` | +5.30 → mate | mate | – · – · – | 88 |
| انتبه من رجوع الحصان لـ g1 *(unnamed)* | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ c6 7.dxc6 bxc6 8.Be2 h6 9.Nf3 e4` | `Ng1` → `Bc5 d4 exd3 Qxd3 Qb6` | 0.00 → +1.20 | attack | – · 29% of 41 · 15% of 93 | 69 |
| عقاب أخد d4 بالحصان: حصان مقابل بيدق *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4` | `Nxd4` → `Nxd4 O-O O-O Nxe4 Nc3` | +0.02 → +3.23 | pawn | 9% of 620 · 2% of 1050 · 0% of 691 | 65 |
| عقاب ضربة d5 وهجوم f7 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d4 exd4 5.O-O` | `d5` → `exd5 Nxd5 Ng5 Ne5 Re1` | -0.08 → +1.60 | pawn | 11% of 110 · 9% of 306 · 7% of 486 | 64 |
| عقاب حصان f6 وبيدق e5 اللي بيرجّعو *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Bc5 6.d4 exd4 7.O-O` | `Nf6` → `cxd4 Be7 e5 Ng8 d5` | +0.44 → +2.49 | pawn | 18% of 55 · 9% of 167 · 10% of 134 | 60 |
| عقاب فيل b6 وهجوم المركز *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4` | `Bb6` → `d5 Ne7 e5 Ne4 O-O` | +0.02 → +1.74 | attack | 20% of 620 · 17% of 1050 · 5% of 691 | 60 |
| عقاب d5: exd5 وdxe5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d4` | `d5` → `exd5 Nxd5 O-O Nb6 Bb5` | +0.06 → +1.11 | attack | 7% of 834 · 6% of 1206 · 3% of 848 | 59 |
| عقاب ضربة d5 المتسرعة *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb4+ 7.Nc3` | `d5` → `exd5 Qe7+ Kf1 Na5 Bd3` | -0.24 → +1.37 | pawn | 8% of 209 · 4% of 500 · 9% of 390 | 58 |
| عقاب فيل b6 وتضحية f7 وبعدين كشات *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4` | `Bb6` → `dxe5 Ng4 Bxf7+ Kxf7 Ng5+` | +0.12 → +1.29 | pawn | 5% of 829 · 2% of 1488 · 1% of 1130 | 54 |
| عقاب حصان g4 المتحمّس *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d3` | `Ng4` → `d4 Bd6 O-O O-O Re1` | +0.31 → +1.77 | attack | 9% of 621 · 5% of 1515 · 1% of 1457 | 53 |
| عقاب d6 بدل أخد e4 وضغط d5 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb4+ 7.Nc3` | `d6` → `O-O O-O Nd5 h6 Qa4` | -0.24 → +1.21 | attack | 5% of 209 · 6% of 500 · 3% of 390 | 53 |
| عقاب h6 وزحف b4 وd4 *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3` | `h6` → `b4 Bd6 d4 a6 O-O` | +0.29 → +1.54 | attack | 6% of 2051 · 7% of 4561 · 3% of 3878 | 52 |
| Blackburne Shilling Gambit | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4` | `Nxe5` → `Qg5 Nxf7 Qxg2 Rf1 Qxe4+` | -1.20 → +0.72 | piece | 33% of 1301 · 22% of 2272 · 16% of 908 | 50 |

## Ruy Lopez (6)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Fishing Pole Trap (Exchange Ruy) | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Bxc6 dxc6 5.O-O Bg4 6.h3 h5 7.hxg4 hxg4` | `Nxe5` → `Qh4 f4 g3 Qh5 Rxh5` | +0.87 → mate | mate | – · – · – | 82 |
| Noah's Ark Trap | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 d6 5.d4 b5 6.Bb3 Nxd4 7.Nxd4 exd4` | `Qxd4` → `c5 Qd5 Be6 Qc6+ Bd7` | -0.18 → +2.78 | attack | – · – · – | 72 |
| Tarrasch Trap (Open Ruy Lopez) | trap | verified · B | `1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Nxe4 6.d4 b5 7.Bb3 d5 8.dxe5 Be6 9.c3 Be7 10.Re1 O-O 11.Nd4` | `Qd7` → `Nxe6 fxe6 Rxe4` | -0.31 → +3.70 | exchange | – · – · – | 63 |
| عقاب a6: Bxc6 وNxe5 *(unnamed)* | trap | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O` | `a6` → `Bxc6 dxc6 Nxe5 Bc5 Nc3` | +0.37 → +1.40 | pawn | 13% of 938 · 13% of 1356 · 6% of 1427 | 60 |
| عقاب فيل d6 المسدود *(unnamed)* | mistake | verified · A | `1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.O-O` | `Bd6` → `d4 Qe7 Re1 O-O Nbd2` | +0.37 → +1.72 | attack | 3% of 938 · 4% of 1356 · 3% of 1427 | 53 |
| Mortimer Trap | counter | verified | `1.e4 e5 2.Nf3 Nc6 3.Bb5 Nf6 4.d3 Ne7` | `Nxe5` → `c6 Bc4 Qa5+ Nc3 Qxe5` | -0.54 → +1.49 | pawn | – · – · – | 48 |

## Queen’s Gambit (4)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Elephant Trap | counter | verified | `1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Bg5 Nbd7 5.cxd5 exd5` | `Nxd5` → `Nxd5 Bxd8 Bb4+ Qd2 Bxd2+` | -0.37 → +3.63 | piece | – · – · 15% of 100 | 67 |
| Rubinstein Trap | trap | verified · B | `1.d4 d5 2.Nf3 Nf6 3.c4 e6 4.Bg5 Nbd7 5.e3 Be7 6.Nc3 O-O 7.Rc1 Re8 8.Qc2 a6 9.cxd5 exd5 10.Bd3 c6 11.O-O Ne4 12.Bf4 f5 13.Nxd5` | `cxd5` → `Bc7 Qxc7 Qxc7` | +2.87 → +4.09 | piece | unknown | 61 |
| عقاب e5 بعد d4: خد البيدق *(unnamed)* | mistake | verified · A | `1.d4` | `e5` → `dxe5 Nc6 Nf3 d6 Bg5` | +0.25 → +1.43 | pawn | 9% of 136466 · 8% of 272972 · 5% of 254366 | 61 |
| QGA ...b5 greedy pawn trap (a4, Qf3) *(unnamed)* | trap | weak | `1.d4 d5 2.c4 dxc4 3.e3` | `b5` → `a4 c6 axb5 cxb5 Qf3` | +0.34 → +1.04 | – | 23% of 1652 · 21% of 3001 · 11% of 1496 | – |

## London System (4)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| London Bxh7+ shot (Kamsky-Shankland 2014) *(unnamed)* | trap | verified · B | `1.d4 Nf6 2.Bf4 d5 3.e3 e6 4.Nd2 c5 5.c3 Nc6 6.Ngf3 Bd6 7.Bg3 O-O 8.Bd3 Qe7 9.Ne5 Nd7 10.Nxd7 Bxd7 11.Bxd6 Qxd6 12.dxc5` | `Qxc5` → `Bxh7+ Kxh7 Qh5+ Kg8 Ne4` | +0.90 → +2.07 | attack | unknown | 68 |
| عقاب فيل f5 المعلّق *(unnamed)* | mistake | verified · B | `1.d4 d5 2.Bf4 Nf6 3.e3 c5 4.c3 Nc6 5.Nd2 Qb6 6.Qb3 c4 7.Qc2` | `Bf5` → `Qxf5 Qxb2 Qb1 Qxc3 Nf3` | +0.44 → +1.87 | pawn | – · – · – | 68 |
| عقاب Qc7: dxc5 وسلسلة تبادلات *(unnamed)* | mistake | verified · B | `1.d4 Nf6 2.Nf3 g6 3.Bf4 Bg7 4.e3 d6 5.h3 c5 6.Be2 O-O 7.c3 Nc6 8.Nbd2 Qb6 9.Nc4` | `Qc7` → `dxc5 Rd8 cxd6 exd6 Bxd6` | +0.64 → +2.56 | exchange | unknown | 66 |
| عقاب أكل b2: حصان b5 وكش c7 *(unnamed)* | mistake | verified · B | `1.d4 Nf6 2.Nf3 d5 3.Bf4 c5 4.e3 Qb6 5.Nc3` | `Qxb2` → `Nb5 c4 Rb1 Qxa2 Nc7+` | +0.21 → +2.68 | piece | – · – · – | 61 |

## English Opening (6)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| عقاب فيل c5 وبيدق e5 المتروك *(unnamed)* | mistake | verified · A | `1.c4 e5 2.Nc3 Nf6 3.Nf3` | `Bc5` → `Nxe5 O-O d4 Bb4 Nd3` | +0.20 → +1.57 | pawn | 10% of 124 · 8% of 449 · 6% of 565 | 61 |
| انتبه من Nxd5 وضعف h1 والقطر *(unnamed)* | counter | verified | `1.c4 e5 2.Nc3 Nf6 3.g3 d5 4.cxd5 Nxd5` | `Nxd5` → `Qxd5 Nf3 e4 Nh4 Nc6` | -0.28 → +1.76 | attack | 23% of 48 · 8% of 160 · 1% of 176 | 61 |
| عقاب d5 وبيدق c4 المفتوح *(unnamed)* | mistake | verified · A | `1.c4 e5 2.Nc3 Nf6 3.Nf3` | `d5` → `cxd5 Bd6 e4 O-O Be2` | +0.20 → +1.22 | attack | 5% of 124 · 5% of 449 · 2% of 565 | 60 |
| عقاب فيل b4 وبيدق e5 المتروك *(unnamed)* | mistake | verified · A | `1.c4 e5 2.Nc3 Nf6 3.Nf3` | `Bb4` → `Nxe5 O-O e3 Re8 Nf3` | +0.20 → +1.29 | pawn | 3% of 124 · 7% of 449 · 4% of 565 | 59 |
| عقاب c6 وبيدق e5 المتروك *(unnamed)* | mistake | verified · A | `1.c4 e5 2.Nc3 Nf6 3.Nf3` | `c6` → `Nxe5 Bb4 a3 Bxc3 dxc3` | +0.20 → +1.42 | pawn | 2% of 124 · 2% of 449 · 5% of 565 | 58 |
| انتبه من Bg2 وبيدق d5 المتروك *(unnamed)* | counter | verified | `1.c4 e5 2.Nc3 Nf6 3.g3 d5` | `Bg2` → `d4 Ne4 d3 Qb3 Nc6` | -0.23 → +0.99 | attack | 8% of 63 · 9% of 193 · 16% of 218 | 57 |

## Sicilian Defense (4)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| Magnus Smith Trap | counter | verified | `1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 Nc6 6.Bc4 g6 7.Nxc6 bxc6 8.e5` | `dxe5` → `Bxf7+ Kxf7 Qxd8` | +0.62 → +5.03 | piece | – · – · – | 77 |
| انتبه من Be7 قبل ما تطرد حصان b5 *(unnamed)* | counter | verified | `1.e4 c5 2.Nf3 Nc6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 e5 6.Ndb5 d6 7.Bg5` | `Be7` → `Bxf6 gxf6 Nd5 O-O Ne3` | +0.38 → +1.78 | attack | – · – · 7% of 215 | 67 |
| Siberian Trap | trap | verified · B | `1.e4 c5 2.d4 cxd4 3.c3 dxc3 4.Nxc3 Nc6 5.Nf3 e6 6.Bc4 Qc7 7.O-O Nf6 8.Qe2 Ng4` | `h3` → `Nd4 Nxd4 Qh2#` | -0.16 → +2.92 | piece | – · – · – | 53 |
| Noah's Ark Trap (Rossolimo version) | trap | verified · C | `1.e4 c5 2.Nf3 Nc6 3.Bb5 a6` | `Ba4` → `b5 Bb3 c4` | -0.77 → +2.37 | exchange | 16% of 143 · 8% of 536 · 1% of 427 | 51 |

## French Defense (2)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| عقاب Be3: وزيرك بياخد b2 وa1 *(unnamed)* | mistake | verified · A | `1.e4 e6 2.d4 d5 3.e5 c5 4.c3 Nc6 5.Nf3 Qb6` | `Be3` → `Qxb2 Qb3 Qxa1 dxc5 Nh6` | -0.50 → +1.19 | rook | 21% of 219 · 9% of 1393 · 1% of 1975 | 50 |
| عقاب Nf3 وبيدق e4 المتروك *(unnamed)* | mistake | verified · A | `1.e4 e6 2.d4 d5 3.Nc3 Nf6 4.Bg5 Be7` | `Nf3` → `Nxe4 Bxe7 Qxe7 Nxe4 dxe4` | -0.49 → +1.10 | pawn | – · 10% of 114 · 3% of 548 | 41 |

## King’s Indian Defense (2)

| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |
|---|---|---|---|---|---|---|---|---:|
| تحذير: e5 بعد d4 بتخسر بيدق *(unnamed)* | counter | verified | `1.d4` | `e5` → `dxe5 Nc6 Nf3 d6 Bg5` | +0.25 → +1.43 | pawn | 9% of 136466 · 8% of 272972 · 5% of 254366 | 61 |
| عقاب g4 المتسرعة وهجوم b5 *(unnamed)* | mistake | verified · B | `1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 5.f4 O-O 6.Be2 c5 7.d5 e6 8.dxe6 fxe6` | `g4` → `Nc6 h4 b5 g5 Nh5` | -0.01 → +1.12 | pawn | – · – · – | 58 |

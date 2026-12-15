# Opening analysis v1

## Reproduction

Generate data/graph.json first. Use Python 3.14 and `python -m pip install chess==1.11.2`, plus an official [Stockfish 18 executable](https://github.com/official-stockfish/Stockfish/releases/tag/sf_18). We used Windows x86-64 AVX2, verified release ZIP SHA256 `6f6c272ebd6ea594377715235c8a7326f75940ef4f4f856f45106028fe6ae900`. The executable is external to this site.

```powershell
py tools/engine.py ../build/sf18.exe --scope all --depth 7 --workers 5
py tools/engine.py ../build/sf18.exe --scope polerio --depth 20 --workers 5
py tools/engine.py ../build/sf18.exe --scope critical --depth 24 --workers 4
py tools/engine_check.py
```

For further review use `--scope fried --depth 16`, then `--scope all --depth 20`, then `--scope all --unstable --depth 24`. Optional --seconds and --nodes apply per search. Run commands sequentially for one output. Separate --output paths can be merged by keeping the deepest covered record for each key. Cache reuse checks engine name, version, PV width, searched moves and actual depth. Clear the output if switching engine builds or search settings for fresh comparisons.

## Reading the evidence

One thread and 32 MiB hash per engine, new game per search. Three principal variations where possible, then independent restricted searches for every stored move outside those results. All cp and mate scores are White-relative. Positive favors White. Loss is relative to the mover, floored at zero, unavailable for mate comparisons. Restricted searches can outscore the unrestricted leader, triggering an instability flag. The last full iteration provides the PV, depth, cumulative engine nodes and time. MultiPV rows share work. Position totals add the separate searches, depth is the minimum. Stability compares the leading move with two depths earlier and allows 30 cp movement or identical mate score. This is a screening heuristic. UTC dates identify runs. Four-field legal-EP keys normalize counters and ignore repetition history, so never use this cache for draw adjudication.

Depth 7 is triage only. No ranking guarantees, verified sacrifices or forced mate proofs follow from a PV. Terminal positions use chess rules directly. Engine candidate lines model possible continuations without population frequencies.

## Measured results

engine_check.py replayed PV moves and checked coverage, root SAN, mover loss and metadata for 5,556 positions (5,553 graph plus three comparison positions). Two terminal positions, 5,538 at depth 7, twelve at depth 20 and four at depth 24. In this combined set 2,859 positions flagged unstable and 102 stored or comparison moves lost at least 100 cp, counting both sides. Review them before teaching. Full standard-depth verification remains outstanding.

### Polerio, line 18

* Depth 20 preferred 6.Bb5+, 7.Qe2 and 8.Nf3 at +17, +47 and +38 cp. At move nine 9.Nxe5 +61 versus Bxd7+ +27 narrowed at depth 24 to +34 vs +33. Keep the exchange as an example and show Nxe5 with possible ...c6 Bd3. After the exchange and ...Qxd7, 10.Nxe5 scored +39 versus immediate castling −30 at depth 20. Black can vary with 10...Qf5 (+39) instead of ...Qe6 (+49).
* After ...Qe6, depth 20 favored 11.Nd3 +37 over Nf3 +34. Depth 24 reversed this to Nf3 +27, Nd3 +25, d3 +21. Keep Nd3 as an acceptable retreat, with Nf3 as an alternative. The order is unstable. Nd3 uncovers the queens' file and defends e5. After Nf3 watch ...Qg6 and potential pressure on g2.
* Against Nd3 the depth-24 leader was ...Qd7 +34, with ...O-O +43 and ...c5 +54. One example is ...Qd7 Nc3 Nc6 O-O. The separately searched ...Qxe2+ scored +72. Only Kxe2 is legal. White has one extra pawn but loses castling rights. Without queens the king is less exposed. Develop the b1 knight, look for a rook on e1 and monitor Black's lead in activity. Depth 20 after Kxe2 gave ...Nc6 +68 and ...O-O-O +70.
* The restricted 11.O-O search scored +2 at depth 24. Reanalysis from the resulting position gave ...O-O-O +16, with Re1 Bf6 possible. The knight still blocks e6–e2. No immediate queen trade on e2 is legal. Different root searches need not agree. No evidence here for replacing Nd3 with castling.

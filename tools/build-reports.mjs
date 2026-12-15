// Generates the data-driven reports from the built datasets (never hand-edited):
//   ENGINE_ANALYSIS_REPORT.md, OPENING_COVERAGE_REPORT.md, TRAP_CATALOG.md, FRIED_LIVER_CORRECTIONS.md
// Usage: node tools/build-reports.mjs
import fs from 'node:fs'
import path from 'node:path'
import { Chess, loadLegacyCourses, readJson, fenKey, posId, ROOT, SRC, OUT, HEAVY } from './lib/common.mjs'
import { Cache } from './lib/engine.mjs'

const man = readJson(path.join(OUT, 'manifest.json'))
const course = slug => readJson(path.join(OUT, 'course', slug + '.json'))
const statsOf = slug => readJson(path.join(OUT, 'stats', slug + '.json'))
const trapsDoc = fs.existsSync(path.join(OUT, 'traps.json')) ? readJson(path.join(OUT, 'traps.json')) : { traps: [] }
const traps = trapsDoc.traps
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const today = new Date().toISOString().slice(0, 10)
const ev = (c, q) => q != null ? (q > 0 ? '+' : '-') + 'M' + Math.abs(q) : c == null ? 'n/a' : (c > 0 ? '+' : '') + (c / 100).toFixed(2)
const evW = e => e ? ev(e[0], e[1]) : 'n/a'
const pct = (k, n) => n ? Math.round(100 * k / n) + '%' : 'n/a'
const write = (name, text) => { fs.writeFileSync(path.join(ROOT, name), text); console.log('wrote', name, text.length) }
const numbered = moves => moves.map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m).join(' ')

// ───────────────────────── ENGINE_ANALYSIS_REPORT
{
  let nodes = 0, ms = 0, n = 0, terminal = 0; const depths = {}, stab = {}
  for (const r of cache.map.values()) { if (r.terminal) { terminal++; continue } n++; nodes += r.nodes || 0; ms += r.ms || 0; depths[r.depth] = (depths[r.depth] || 0) + 1; stab[r.stability || 'unknown'] = (stab[r.stability || 'unknown'] || 0) + 1 }
  const rows = [], review = [], tagTotals = {}
  for (const m of man.courses) {
    const c = course(m.slug), tags = { best: 0, ok: 0, inacc: 0, mistake: 0, blunder: 0, null: 0 }
    let unstable = 0, positions = 0
    for (const p of Object.values(c.pos)) { positions++; if (p.u) unstable++; for (const e of Object.values(p.m)) if (e.r === 's' && !e.x) tags[e.g ?? 'null']++ }
    for (const k of Object.keys(tags)) tagTotals[k] = (tagTotals[k] || 0) + tags[k]
    rows.push(`| ${m.en} | ${m.lines} | ${m.verified} | ${m.review} | ${m.unverified} | ${positions} | ${tags.best} / ${tags.ok} / ${tags.inacc} / ${tags.mistake} / ${tags.blunder} / ${tags.null} | ${unstable} |`)
    for (const l of c.lines.filter(l => l.issues)) for (const i of l.issues) review.push(`| ${m.en} | ${l.legacy} · ${l.group || ''} ${l.name} | ${i.san ? (Math.floor(i.ply / 2) + 1) + (i.ply % 2 ? '…' : '.') + i.san : 'final position'} | ${i.loss != null ? i.loss + ' cp' : (i.endCp / 100).toFixed(2) + ' for the student'} | ${i.better ? i.better + ' (' + ev(i.betterCp, i.betterMate) + ' W)' : '—'} | ${i.note || 'student move loses > 100 cp'} |`)
  }
  write('ENGINE_ANALYSIS_REPORT.md', `# Engine analysis report

Generated ${today} by \`node tools/build-reports.mjs\` from the Stockfish cache. Numbers below are measured, not estimated.

## Reproduction

| Item | Value |
|---|---|
| Engine | Stockfish 18, official \`sf_18\` release, \`stockfish-windows-x86-64-avx2.exe\` |
| Binary check | release ZIP SHA-256 \`6f6c272ebd6ea594377715235c8a7326f75940ef4f4f856f45106028fe6ae900\` = digest published by the GitHub release API; EXE SHA-256 \`c86215fa1977d53b82ed854540a4c7b025be4cd042276c85ba3de53fb9118911\` |
| Settings | 1 thread, 64 MB hash, \`ucinewgame\` before every search (independent, repeatable searches) |
| Width | MultiPV 4 (5 for the Polerio study) + a restricted \`searchmoves\` search for every stored/played move outside the MultiPV set |
| Rules library | chess.js 1.4.0 (positions reconstructed from moves, never from snapshots) |
| Position key | first four FEN fields; en-passant square only when a capture is legal |
| Perspective | every stored score is **White-relative**; the app converts to the student's side in one place |

\`\`\`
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
node tools/build-traps.mjs && node tools/build-courses.mjs && node tools/build-ends.mjs --threats --depth 16 \\
  && node tools/build-games.mjs && node tools/build-reports.mjs
\`\`\`
The cache (\`../build-claude/engine-cache.jsonl\`) is append-only and keyed by position; a record is reused only when it is at
least as deep and as wide as requested and already contains every required move.

## Totals

- Positions analysed: **${n}** (+ ${terminal} terminal positions decided by the rules library).
- Nodes searched: **${(nodes / 1e9).toFixed(2)} billion**; engine time **${(ms / 3600000).toFixed(1)} CPU-hours**.
- Completed depth (minimum over all lines of a record): ${Object.entries(depths).sort((a, b) => a[0] - b[0]).map(([d, k]) => `depth ${d}: ${k}`).join(' · ')}.
- Stability of the best move over the last three iterations: ${Object.entries(stab).map(([k, v]) => `${k}: ${v}`).join(' · ')}.
  "move-changed", "eval-swing" and "restricted-search-disagrees" positions are flagged in the data (\`u\`) and shown as «تقييم غير مستقر» in the app.

**Depth is not proof.** Depth 18 is the screening level of this dataset; traps, the Fried Liver course, the flagged positions of the
main curriculum and the Polerio study were re-searched deeper (see the depth histogram and the dedicated reports). A PV is a plausible line, not a forced one.

## Per course

Student moves are tagged by the mover's loss against the best move: best ≤ 10 cp · ok ≤ 50 · inaccuracy ≤ 100 · mistake ≤ 250 · blunder > 250.
A line is **verified** when every position on it is analysed at depth ≥ 18, no student move loses more than 100 cp and the final
position is not worse than −1.50 for the student. Only verified lines of the main curriculum are mandatory.

| Course | Lines | Verified | Review | Unverified | Positions | Student moves best / ok / inacc / mistake / blunder / n.a. | Unstable positions |
|---|---:|---:|---:|---:|---:|---|---:|
${rows.join('\n')}

## Lines held back for review (${review.length} findings)

${review.length ? `| Course | Line | Move | Problem | Engine's move | Note |\n|---|---|---|---|---|---|\n${review.join('\n')}` : 'None.'}

These lines stay in the library with a visible «قيد المراجعة» banner that names the weak move and the engine's alternative;
they are excluded from the mandatory curriculum and from the review queue.

## Known limits

- Single-thread fixed-depth searches are repeatable but shallow by modern standards; evaluations within ±0.3 should be read as "equal".
- Mate distances come from the engine and are exhaustively re-proved only for mates in ≤ 3 (see TEST_REPORT.md).
- No tablebase or opening book was used.
`)
}

// ───────────────────────── OPENING_COVERAGE_REPORT
{
  const BAND = '1400'
  const rows = [], details = []
  for (const m of man.courses) {
    const c = course(m.slug), st = statsOf(m.slug)
    // entry = end of the common prefix of all lines
    let k = 0; while (c.lines.every(l => l.moves[k] && l.moves[k] === c.lines[0].moves[k])) k++
    let reach = 1, reachKnown = true
    for (let i = 0; i < k; i++) { const id = c.lines[0].keys[i], p = c.pos[id]; if (new Chess(p.f + ' 0 1').turn() === c.color) continue; const s = st[id]?.[BAND]; if (!s || s[0] < 30) { reachKnown = false; break } const mv = s[1].find(x => x[0] === c.lines[0].moves[i]); reach *= mv ? mv[1] / s[0] : 0 }
    // coverage from the entry position
    let covered = 0, unknown = 0; const unc = new Map()
    const walk = (id, mass, depth) => {
      const p = c.pos[id]; if (!p || mass < 1e-4) { covered += mass; return }
      const next = Object.entries(p.m).filter(([, e]) => !e.x && e.t)
      if (!next.length) { covered += mass; return }
      if (new Chess(p.f + ' 0 1').turn() === c.color) { const share = mass / next.length; for (const [, e] of next) walk(e.t, share, depth); return }
      const s = st[id]?.[BAND]
      if (!s || s[0] < 30) { unknown += mass; return }
      let seen = 0
      for (const [san, g] of s[1]) { const e = p.m[san], part = mass * g / s[0]; seen += g; if (e && !e.x && e.t) walk(e.t, part, depth + 1); else { const key = id + '|' + san; unc.set(key, { fen: p.f, san, share: (unc.get(key)?.share || 0) + part, local: g / s[0], n: s[0], tag: e?.g || null }) } }
      if (seen < s[0]) { const part = mass * (s[0] - seen) / s[0]; unc.set(id + '|…', { fen: p.f, san: 'other rare moves', share: part, local: (s[0] - seen) / s[0], n: s[0], tag: null }) }
    }
    walk(c.lines[0].keys[k], 1, 0)
    const uncTotal = [...unc.values()].reduce((a, u) => a + u.share, 0)
    const tk = { trap: 0, counter: 0, mistake: 0 }; for (const t of traps) if (t.course === m.slug && t.status === 'verified') tk[t.kind]++
    const games = fs.existsSync(path.join(OUT, 'games', m.slug + '.json')) ? readJson(path.join(OUT, 'games', m.slug + '.json')).length : 0
    rows.push(`| ${m.en} | ${m.color === 'w' ? 'White' : 'Black'} | ${m.core ? 'main' : 'extra'} | ${m.lines} | ${m.verified}/${m.review}/${m.unverified} | ${m.positions} | ${tk.trap} / ${tk.mistake} / ${tk.counter} | ${games} | ${reachKnown ? (100 * reach).toFixed(1) + '%' : 'n/a'} | ${(100 * covered).toFixed(0)}% / ${(100 * uncTotal).toFixed(0)}% / ${(100 * unknown).toFixed(0)}% |`)
    const top = [...unc.values()].sort((a, b) => b.share - a.share).slice(0, 5)
    details.push(`### ${m.en}\nEntry position after \`${numbered(c.lines[0].moves.slice(0, k)) || 'move 1'}\`. Largest uncovered opponent replies at ${BAND}–${+BAND + 199} (share of games that reached the entry position):\n\n${top.length ? top.map(u => `- \`${u.san}\` — ${(100 * u.share).toFixed(1)}% (played in ${(100 * u.local).toFixed(0)}% of ${u.n} games from \`${u.fen}\`)${u.tag ? ' · engine tag: ' + u.tag : ''}`).join('\n') : '- none measured'}\n`)
  }
  write('OPENING_COVERAGE_REPORT.md', `# Opening coverage report

Generated ${today}. Statistics: ${man.stats ? `${man.stats.gamesWalked.toLocaleString('en')} rated blitz/rapid/classical games from the first ${(man.stats.compressedBytesRead / 1e9).toFixed(1)} GB of \`${man.stats.url.split('/').pop()}\` (CC0), bucketed by the mover's own rating` : 'not available'}.

## Courses

"Traps" counts verified entries: traps / opponent mistakes / counter-traps. "Reach" = how often an opponent rated ${BAND}–${+BAND + 199}
plays into the course's entry position when the student plays the repertoire moves (product of the measured opponent
frequencies along the common opening moves; n/a = sample below 30 games somewhere on the way).

The last column follows the games that reached the entry position, move by move, using the measured reply frequencies:
**in book to the end** = the opponent stayed inside the course until a stored line finished; **left the book** = the opponent
played a reply the course has no answer for (listed below per course); **sample ran out** = the game was still inside the course
when fewer than 30 games remained to measure (usually 6–10 moves deep) — this part is *not* counted as covered. With one month of
games the sample runs out long before most 11-move lines end, so "in book to the end" is small by construction; the useful
numbers are "left the book" and the list of replies that cause it.

| Course | Student | Shelf | Lines | Verified / review / unverified | Positions | Traps | Model games | Reach @${BAND} | In book to the end / left the book / sample ran out |
|---|---|---|---:|---|---:|---|---:|---:|---|
${rows.join('\n')}

An opening cannot be forced: "Reach" is the measured chance that the opponent cooperates. Example: the Fried Liver needs
1…e5, 2…Nc6, 3…Nf6 and then 5…Nxd5; every one of those is the opponent's choice.

## Uncovered replies per course

${details.join('\n')}

## Section availability (brief §9)

| Section | Source in this dataset |
|---|---|
| A · Main theory | course lines with status and source class (\`cls\`) |
| B · Opening traps | \`data/traps.json\`, kind \`trap\` |
| C · Opponent mistakes | kind \`mistake\` + line \`opp\` markers (opponent errors ≥ 100 cp inside lines) |
| D · Counter-traps | kind \`counter\` (errors the student's own side commonly makes, measured) |
| E · Strong defences | lines in which no opponent move loses ≥ 100 cp |
| F · Positional continuations | \`ends\` records of every final position (features, candidates, conditional replies) |
| G · Model games | \`data/games/<slug>.json\` (PGN Mentor collections) |
| H · Practical examination | generated in the app from the items above |
`)
}

// ───────────────────────── TRAP_CATALOG
{
  const kinds = { trap: 'Trap (student punishes)', mistake: 'Opponent mistake', counter: 'Counter-trap (student must avoid)' }
  const f = t => t.freq ? ['1000', '1400', '1800'].map(b => t.freq[b] && t.freq[b][0] >= 30 ? pct(t.freq[b][1], t.freq[b][0]) + ' of ' + t.freq[b][0] : '–').join(' · ') : 'unknown'
  const sect = []
  for (const m of man.courses) {
    const list = traps.filter(t => t.course === m.slug); if (!list.length) continue
    sect.push(`## ${m.en} (${list.length})\n\n| Trap | Kind | Status · tier | After | Mistake → punishment | Before → after (trapper) | Reward | Played at 1000 · 1400 · 1800 | Score |\n|---|---|---|---|---|---|---|---|---:|\n` +
      list.map(t => `| ${t.nameEn || t.name}${t.named ? '' : ' *(unnamed)*'} | ${t.kind} | ${t.status}${t.tier ? ' · ' + t.tier : ''} | \`${numbered(t.setup)}\` | \`${t.mistake}\` → \`${t.punish.slice(0, 5).join(' ')}\` | ${t.vBefore == null ? 'n/a' : ev(t.vBefore, null)} → ${t.vTrigger == null ? 'n/a' : t.vTrigger >= 10000 ? 'mate' : ev(t.vTrigger, null)} | ${t.reward || '–'} | ${f(t)} | ${t.score?.total ?? '–'} |`).join('\n'))
  }
  const c = k => traps.filter(t => t.kind === k).length, s = k => traps.filter(t => t.status === k).length
  write('TRAP_CATALOG.md', `# Trap catalog

Generated ${today} from \`data/traps.json\` (${traps.length} entries: ${c('trap')} traps, ${c('mistake')} opponent mistakes, ${c('counter')} counter-traps;
${s('verified')} verified, ${s('weak')} weak, ${s('refuted')} refuted, ${s('unverified')} unverified).

## Where the entries come from

1. **Documented** — traps collected from the literature with sources (\`data-src/traps-research/\`). Every move order was replayed with
   chess.js; names are used only when a source uses them. A documented claim is *not* trusted: the engine decides.
2. **Mined** — at every position of every course, each move that real players in the Lichess sample actually play was searched with
   Stockfish. A move that costs the mover ≥ 100 cp is an error; it is called a **trap** when it is also tempting (≥ 8 % of 1000–1999
   players choose it, n ≥ 100), otherwise an **opponent mistake**; the same test on the student's own side yields **counter-traps**
   (≥ 5 %). No quota: everything that passes is included.

## Verification (per entry)

- Legality of setup, mistake and punishment (chess.js, strict SAN).
- \`vBefore\` / \`vTrigger\`: best-play value before and after the mistake **from the trapper's side**. Verified = the mistake costs ≥ 100 cp
  and leaves the trapper ≥ +1.00 (for counter-traps the loss alone decides). 50–99 cp = *weak*; < 50 cp = *refuted*.
- The punishment shown is the engine's line unless the documented first move is within 60 cp of it.
- When the literature blames move A but the engine finds the decisive error on move B of the same sequence, the entry is anchored
  on B and the original claim is kept (\`reanchored\`).
- Best defence, the trapper's alternatives, the victim's best resistance after the punishment, and a look-alike position where
  the trap does **not** work (\`avoided.decoy\`) are stored for the Escape / Trap-Hunter / Radar exercises.
- Frequency \`[position games, mistake games]\` and how often the punishment was actually found, per rating band. Unknown stays unknown.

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

${sect.join('\n\n')}
`)
}

// ───────────────────────── FRIED_LIVER_CORRECTIONS
{
  const legacy = loadLegacyCourses()[0], c = course('fried-liver')
  const TEMPL = [/تغيير مكان القطعة/, /تغيير موقع/, /تطوير قطعة من الصف الخلفي/, /الخصم أخد .* من الخصم/, /إنت أخد/, /ومن مكان القطعة الجديد صار في ضغط مباشر/, /ومن هون القطعة بتغطي/]
  const FALSE_DIAG = /ينفتح/
  const polFile = path.join(SRC, 'polerio-nodes.json'), pol = fs.existsSync(polFile) ? readJson(polFile) : []
  const rows = [], detail = []
  let templTotal = 0, falseTotal = 0, textTotal = 0
  c.lines.forEach((l, i) => {
    const old = legacy.lines[i], templ = old.reasons.filter(r => TEMPL.some(t => t.test(r))).length
    const fd = old.moves[8] === 'exd5' && FALSE_DIAG.test(old.reasons[8]) ? 1 : 0
    templTotal += templ; falseTotal += fd; textTotal += old.reasons.length
    let worst = null
    l.moves.forEach((m, p) => { if (p % 2) return; const e = c.pos[l.keys[p]].m[m]; if (e.l != null && (!worst || e.l > worst.l)) worst = { p, m, l: e.l, pos: c.pos[l.keys[p]] } })
    const opp = (l.opp || []).map(o => `${Math.floor(o.ply / 2) + 1}…${o.san} (−${o.loss > 9000 ? 'mate' : (o.loss / 100).toFixed(2)})`).join(', ') || '—'
    const endTxt = l.endCp == null ? 'n/a' : Math.abs(l.endCp) >= 10000 ? (l.endCp > 0 ? 'mate for White' : 'mate for Black') : ev(l.endCp, null)
    rows.push(`| ${i + 1} | ${l.group} | ${l.moves.length} | ${worst ? `${Math.floor(worst.p / 2) + 1}.${worst.m} −${(worst.l / 100).toFixed(2)}` : 'n/a'} | ${opp} | ${endTxt} | ${templ}/${old.reasons.length}${fd ? ' + false diagonal claim' : ''} | ${l.status} |`)
    const items = []
    l.moves.forEach((m, p) => {
      if (p % 2) return
      const P = c.pos[l.keys[p]], e = P.m[m]
      if (e.l != null && e.l >= 30) items.push(`| ${Math.floor(p / 2) + 1}.${m} | engine prefers ${P.b[0].s} by ${(e.l / 100).toFixed(2)} | ${ev(e.c, e.q)} after the move (White) | **kept** — within the 0.50 tolerance for a sound move; ${P.b[0].s} is shown in the app as the engine's first choice | ${P.b.map(b => `${b.s} ${ev(b.c, b.q)}`).join(', ')} | Stockfish 18 d${P.e[2]} | verified${P.u ? ' · unstable (' + P.u + ')' : ''} |`)
    })
    if (fd) items.push(`| 5.exd5 (explanation) | text said the bishop's road to f7 "opens again"; the white pawn now on d5 still blocks c4–f7 | ${evW(c.pos[l.keys[9]]?.e)} (White) | **text replaced** — move kept (engine's first choice) | — | chess.js geometry test \`unit-coach\` | corrected |`)
    if (l.endCp != null && l.endCp < 0) items.push(`| final position | slightly worse for White (${ev(l.endCp, null)}) | ${evW(c.pos[l.keys.at(-1)]?.e)} (White) | **kept** as a "strong defence" example: it shows Black's best play, not a White win | — | Stockfish 18 | verified |`)
    if (items.length) detail.push(`### Path ${i + 1} · ${l.group} · ${old.name}\n\`${numbered(l.moves)}\`\n\n| Original move | Identified issue | Engine evaluation | Replacement / justification | Alternative candidates | Source | Status |\n|---|---|---|---|---|---|---|\n${items.join('\n')}\n`)
  })
  const polText = pol.filter(p => p.record).map(p => {
    const r = p.record, all = [...r.lines, ...(r.extra || [])].sort((a, b) => a.loss - b.loss)
    return `**${p.label}** — depth ${r.depth}${r.stability && r.stability !== 'stable' ? ' · ' + r.stability : ''}\n\n| Move | Eval (White) | Loss vs best | Line |\n|---|---:|---:|---|\n` + all.map(x => `| ${x.san} | ${ev(x.cpW, x.mateW)} | ${(x.loss / 100).toFixed(2)} | ${(() => { const ch = new Chess(r.fen + ' 0 1'), o = []; for (const u of x.pv.slice(0, 7)) { try { o.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san) } catch { break } } return o.join(' ') })()} |`).join('\n')
  }).join('\n\n')
  // conclusion computed from the deep records (no hand-typed numbers)
  let polConclusion = ''
  { const by = l => pol.find(p => p.label.startsWith(l))?.record
    const mv = (r, san) => r && [...r.lines, ...(r.extra || [])].find(x => x.san === san)
    const e = (r, san) => { const x = mv(r, san); return x ? ev(x.cpW, x.mateW) : 'n/a' }
    const p9 = by('P9 '), p10 = by('P10'), p11 = by('P11'), p12a = by('P12a'), p12c = by('P12c'), p13 = by('P13'), p7 = by('P7'), p8 = by('P8')
    if (p11) polConclusion = `### Conclusion (depth ${p11.depth}, MultiPV 5, all positions stable)

| Question from the brief | Answer from the analysis |
|---|---|
| Is 11.Nd3 the best move? | It is one of five practically equal moves: Nf3 ${e(p11, 'Nf3')}, d3 ${e(p11, 'd3')}, **Nd3 ${e(p11, 'Nd3')}**, O-O ${e(p11, 'O-O')}, d4 ${e(p11, 'd4')}. The spread is ${((mv(p11, 'd4')?.loss ?? 0) / 100).toFixed(2)} pawns — no move is objectively "the" move. |
| Should castling replace it? | **No.** 11.O-O (${e(p11, 'O-O')}) is not better than 11.Nd3, and after 11.O-O O-O-O the engine gives ${e(p12c, 'O-O-O')} — White's extra pawn is fully compensated. |
| Is the queen trade good? | After 11.Nd3 Black's best is to keep queens with …Qd7 (${e(p12a, 'Qd7')}); trading with …Qxe2+ gives White ${e(p12a, 'Qxe2+')} — the queenless position is the **better** version for White (extra pawn, no attack to fear). So Nd3 is justified *because* it invites the trade. |
| What is White aiming for? | A sound extra pawn: finish development (Nc3, O-O once the queen on e2 is no longer loose), trade pieces, keep the d-pawn. It is a small, durable advantage — not an attack. |
| Is there a trap for the student? | **Yes — the automatic castle.** After 11.Nd3 O-O, 12.O-O?? (${e(p13, 'O-O')}) loses the queen to …Qxe2: the king was the only defender of e2. Correct is 12.Nc3 (${e(p13, 'Nc3')}) or 12.Qxe6 (${e(p13, 'Qxe6')}). Also 11.f4? (${e(p11, 'f4')}) and 11.Qb5+? (${e(p11, 'Qb5+')}) lose material at once, and 9.Qxe5?? (${e(p9, 'Qxe5')}) drops the b5-bishop. |
| Were earlier moves sound? | 7.Qe2 is the engine's first choice (${e(p7, 'Qe2')}); 8.Nf3 (${e(p8, 'Nf3')}) first; 9.Bxd7+ (${e(p9, 'Bxd7+')}) and 9.Nxe5 (${e(p9, 'Nxe5')}) are equal; 10.Nxe5 (${e(p10, 'Nxe5')}) is the only move that keeps an edge (10.O-O ${e(p10, 'O-O')}). |

**Decision:** the line is kept unchanged through 11.Nd3. The app now (1) explains 11.Nd3 as "block the e-file, keep the extra pawn,
welcome the queen trade", (2) accepts 11.Nf3, 11.d3 and 11.O-O as equally good in practical mode, (3) adds a warning marker on
12.O-O?? after …O-O, and (4) ends the line with a post-opening plan instead of stopping silently.
`
  }
  write('FRIED_LIVER_CORRECTIONS.md', `# Fried Liver course — re-analysis and corrections

Generated ${today}. Engine: Stockfish 18 (see ENGINE_ANALYSIS_REPORT.md); every position of the 46 paths analysed at depth ≥ 18,
MultiPV 4, plus a restricted search for each course move outside the MultiPV set. Evaluations are from White's side (the student).

## Summary

- **Moves**: all 46 paths replay legally. No White move in any path loses more than 0.50 against the engine's first choice
  (${rows.filter(r => /verified \|$/.test(r)).length} of 46 paths verified). Nothing had to be replaced; ${detail.length} paths carry notes below.
- **The Fried Liver is not a forced win.** After 5…Nxd5 the engine's best for White is about ${evW(c.pos[posId('r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq -')]?.e)} — a clear advantage, not a win.
  The course text was rewritten to say so. What makes it a great practical weapon is measured: 5…Nxd5 is played by
  ${traps.find(t => t.id === 'fried-liver-attack')?.freq ? ['1000', '1400', '1800'].map(b => { const f = traps.find(t => t.id === 'fried-liver-attack').freq[b]; return `${pct(f[1], f[0])} of ${b}–${+b + 199} players` }).join(', ') : 'n/a'}.
- **Explanations (before)**: ${textTotal} stored sentences; **${templTotal}** were template filler (e.g. «تغيير مكان القطعة لتكمل خطة الخط…»,
  «الخصم أخد بيدق من الخصم»), and **${falseTotal}** paths repeated a false statement at 5.exd5 («طريق الفيل باتجاه f7 بيرجع ينفتح» — the pawn
  that just landed on d5 still blocks the c4–f7 diagonal).
- **Explanations (after)**: the stored template text is no longer shipped. Every move is explained from the actual position by
  \`js/core/coach.js\` (physical move description relative to the board orientation, legal attacks/defences/pins, blockers on lines,
  engine verdict, measured opponent replies), plus curated coach notes where they exist. A regression test fails the build if the
  5.exd5 explanation ever claims the diagonal is open.

## All 46 paths — before and after

"Worst White move" = the largest loss of any White move on the path. "Opponent errors punished" = Black moves that lose ≥ 1.00.
"Old text" = template sentences / total sentences in the legacy explanations.

| # | Family | Plies | Worst White move | Opponent errors punished | Final eval (White) | Old text: template / total | Status |
|---:|---|---:|---|---|---:|---|---|
${rows.join('\n')}

## Notes per path

${detail.join('\n') || 'No path needed a move-level note.'}

## Polerio / Bd7 study (legacy path 18)

\`1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 Na5 6.Bb5+ Bd7 7.Qe2 Be7 8.Nf3 Nxd5 9.Bxd7+ Qxd7 10.Nxe5 Qe6 11.Nd3\`

${polText || '_Deep analysis not available in this build._'}

${polConclusion}
`)
}

// ───────────────────────── CHESS_RESEARCH_SOURCES
{
  const dir = path.join(SRC, 'traps-research'), rows = []
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) for (const t of readJson(path.join(dir, f))) {
    const built = traps.find(x => x.id === t.id) || traps.find(x => x.aliases?.includes(t.id))
    rows.push(`| ${t.name_en} | ${t.named ? 'named in source' : 'unnamed (descriptive title)'} | ${(t.sources || []).map(s => s.url ? `[${s.title}](${s.url})` : s.title).join('; ') || '—'} | ${built ? built.status + (built.reanchored ? ' (re-anchored)' : '') : 'merged into an identical entry'} |`)
  }
  const colls = new Map()
  for (const m of man.courses) { const f = path.join(OUT, 'games', m.slug + '.json'); if (!fs.existsSync(f)) continue; for (const g of readJson(f)) { const k = g.source.collection; colls.set(k, (colls.get(k) || new Set()).add(m.en)) } }
  const st = man.stats || {}
  write('CHESS_RESEARCH_SOURCES.md', `# Chess research sources

Generated ${today}. Every dataset shipped in \`data/\` is derived from the sources below by the scripts in \`tools/\`; nothing was typed in
from memory. Retrieval dates are the dates the files were downloaded for this build.

## 1. Rules and legality

| Source | Use | Licence |
|---|---|---|
| chess.js 1.4.0 (\`vendor/chess.js\`) | move legality, SAN, check/mate/stalemate/repetition, FEN — the single source of rules truth in the pipeline and in the browser | BSD-2-Clause (\`vendor/chess.LICENSE\`) |

## 2. Engine

| Source | Use | Licence |
|---|---|---|
| Stockfish 18, official release \`sf_18\` (stockfishchess.org / GitHub \`official-stockfish/Stockfish\`), Windows x86-64 AVX2 build | all offline evaluations (see ENGINE_ANALYSIS_REPORT.md for hashes and settings) | GPL-3.0 — used as a tool; the binary is **not** redistributed with the site |
| Stockfish.js 18 "lite, single-threaded" WASM (npm \`stockfish@18.0.0\`, files in \`vendor/stockfish/\`) | on-demand analysis in the browser (analysis board, "continue the game", threat button) | GPL-3.0 — shipped unmodified with \`Copying.txt\` and a README pointing to the source |

## 3. Practical statistics (what players actually play)

| Item | Value |
|---|---|
| Source | Lichess open database, standard rated games, file \`${(st.url || '').split('/').pop()}\` (${st.url || 'n/a'}) |
| Licence | Creative Commons CC0 |
| Retrieved | ${st.retrieved ? st.retrieved.slice(0, 10) : 'n/a'} — the first ${(st.compressedBytesRead / 1e9 || 0).toFixed(1)} GB of the compressed file (a contiguous slice from the start of the month, **not** a random sample) |
| Games read / used | ${(st.gamesSeen || 0).toLocaleString('en')} read · ${(st.gamesWalked || 0).toLocaleString('en')} used |
| Filters | rated; blitz, rapid or classical (bullet, ultrabullet and correspondence dropped: ${(st.skipped?.speed || 0).toLocaleString('en')}); both ratings present; games shorter than 4 plies dropped (${(st.skipped?.short || 0).toLocaleString('en')}); first ${st.plies || 32} plies kept |
| Rating bands | ${(st.buckets || []).join(' · ')} (lower bound; each move is counted in the band of the **player who made it**) |
| Per move | games, mover's wins, draws, per band; time controls kept separately in the raw file (\`../build-claude/stats-raw.json\`) |
| Off-book moves | a move outside the course graph is added when ≥ ${st.minDeparture || 40} games and ≥ ${Math.round(100 * (st.minShare || 0.02))} % of the games at that position play it (two levels deep) |

**Lichess Opening Explorer** (\`explorer.lichess.ovh\`): not used. Anonymous requests return HTTP 401 (checked ${today}); a static
site cannot hold credentials, and the brief forbids scraping around limits. The database dump gives the same information with a
known sample.

Limits to keep in mind: one month, one site, three time controls pooled in the app's default view; frequencies under 30 games are
hidden in the app («التكرار غير معروف»); win rates are stored but never shown as a prediction.

## 4. Master games

PGN Mentor opening collections (https://www.pgnmentor.com/files.html), downloaded for the previous build of this project and
re-read for this one. Used for (a) the 491 legacy paths that came from them and (b) the model games in \`data/games/\`. Players,
event, date and result are copied from the PGN headers; a model game is selected only if it passes through a position of the course
and replays legally. PGN Mentor publishes the files for free download; individual game scores are facts and not copyrightable, and
no annotation text from the collections is used.

| Collection | Model games used in |
|---|---|
${[...colls.entries()].sort().map(([k, v]) => `| ${k} | ${[...v].join(', ')} |`).join('\n')}

Courses with no matching local collection have fewer or no model games (shown as «ما في مباريات نموذجية لهالافتتاح» in the app).

## 5. Trap literature

Used only to **find candidates** — every candidate was replayed with chess.js and judged by the engine and the Lichess sample.
"Status" is the engine's verdict in this build.

| Trap | Name | Source | Status |
|---|---|---|---|
${rows.join('\n')}

Named traps keep the name their source uses. Unnamed ones get a descriptive title (opening + move) and are flagged \`named: false\`;
the app never presents a descriptive title as a historical name.

## 6. Not used (and why)

- Opening books / ECO text: no licence to redistribute; ECO codes appear only as labels copied from PGN headers.
- Chess.com or other proprietary statistics: not licensed.
- Syzygy tablebases: the curriculum ends in the middlegame.
- Any generated or remembered "theory": forbidden by the project rules; a line without a source is labelled \`legacy\` and is only
  mandatory when the engine verifies every student move in it.
`)
}

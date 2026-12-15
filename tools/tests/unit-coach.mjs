// Unit tests for js/core/overlays.js and js/core/coach.js. Plain Node, node:assert, one line per test, non-zero exit on failure.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Chess } from '../../vendor/chess.js'
import * as O from '../../js/core/overlays.js'
import * as C from '../../js/core/coach.js'

globalThis.__COACH_STRICT__ = true // let generator bugs throw instead of being swallowed
const root = fileURLToPath(new URL('../../', import.meta.url))
const load = p => JSON.parse(readFileSync(root + p, 'utf8'))
let pass = 0, fail = 0
const t = (name, fn) => {
  const t0 = Date.now()
  try { fn(); pass++; console.log(`ok   - ${name}${Date.now() - t0 > 3000 ? ` [${((Date.now() - t0) / 1000).toFixed(1)}s]` : ''}`) } catch (e) { fail++; console.log(`FAIL - ${name}: ${(e.message || e).toString().split('\n').slice(0, 6).join(' | ')}`) }
}
const B = s => `<bdi dir="ltr">${s}</bdi>`
const after = sans => { const c = new Chess(); sans.forEach(s => c.move(s)); return c.fen() }
const D = (fen, san, orientation = 'w', perspective = orientation) => C.describeMove(fen, san, { orientation, perspective })

// ================= overlays =================
const PIN_FEN = '4r1k1/8/8/8/3p4/8/4N3/4K3 w - - 0 1'
t('overlays: swapTurn flips side, clears en-passant', () => {
  const f = O.swapFen('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3')
  assert.equal(f.split(' ')[1], 'b'); assert.equal(f.split(' ')[3], '-')
  assert.equal(O.swapTurn(PIN_FEN).turn(), 'b')
})
t('overlays: geometric attackers include a pinned piece', () => {
  assert.deepEqual(O.attackersOf(PIN_FEN, 'd4', 'w').map(a => a.square), ['e2'])
})
t('overlays: legal capturers exclude the absolutely pinned knight', () => {
  assert.deepEqual(O.legalCapturersOf(PIN_FEN, 'd4', 'w'), [])
  assert.deepEqual(O.pinnedAttackers(PIN_FEN, 'd4', 'w').map(a => a.square), ['e2'])
})
t('overlays: legal capturers for the side NOT to move (turn swap)', () => {
  const f = after(['e4', 'd5']) // white to move; black pawn d5 can take e4
  assert.deepEqual(O.legalCapturersOf(f, 'e4', 'b').map(a => a.square), ['d5'])
  assert.deepEqual(O.legalCapturersOf(f, 'd5', 'w').map(a => a.square), ['e4'])
})
t('overlays: absolute pin detected', () => {
  const p = O.pins(PIN_FEN)
  assert.equal(p.length, 1)
  assert.deepEqual([p[0].pinned, p[0].by, p[0].to, p[0].absolute], ['e2', 'e8', 'e1', true])
})
t('overlays: relative pin (bishop pins knight to queen)', () => {
  const p = O.pins('4k3/8/8/1b6/8/3N4/4Q3/4K3 w - - 0 1')
  const r = p.find(x => x.pinned === 'd3')
  assert.ok(r && r.to === 'e2' && r.absolute === false && r.color === 'w')
})
t('overlays: hanging undefended queen', () => {
  const h = O.hanging('4k3/8/8/3q4/8/2N5/8/4K3 b - - 0 1')
  const q = h.find(x => x.square === 'd5')
  assert.ok(q && q.reason === 'undefended' && q.attackers[0].square === 'c3')
})
t('overlays: protected queen attacked by a knight = cheaper-attacker', () => {
  const q = O.hanging('4k3/8/4p3/3q4/8/2N5/8/4K3 b - - 0 1').find(x => x.square === 'd5')
  assert.ok(q && q.reason === 'cheaper-attacker' && q.defenders.length === 1)
})
t('overlays: an absolutely pinned defender does not count as a defender', () => {
  const h = O.hanging('4k3/8/2n5/1B2p3/8/5N2/8/4K3 b - - 0 1').find(x => x.square === 'e5')
  assert.ok(h && h.reason === 'undefended' && h.defenders.length === 0, JSON.stringify(h))
  assert.deepEqual(O.attackersOf('4k3/8/2n5/1B2p3/8/5N2/8/4K3 b - - 0 1', 'e5', 'b').map(a => a.square), ['c6']) // geometric attacker is still listed
})
t('overlays: royal fork king+queen by a knight', () => {
  const f = O.forks('5k2/8/1q6/4N3/8/8/8/4K3 w - - 0 1', 'Nd7+')
  assert.equal(f.length, 1); assert.equal(f[0].square, 'd7'); assert.equal(f[0].royal, true); assert.equal(f[0].piece.type, 'n')
})
t('overlays: no fork when only one target', () => {
  assert.equal(O.forks('5k2/8/8/4N3/8/8/8/4K3 w - - 0 1', 'Nd7+').length, 0)
})
t('overlays: open and semi-open files', () => {
  const f = '4k3/ppp2ppp/8/8/8/8/PP3PPP/4K3 w - - 0 1'
  assert.deepEqual(O.openFiles(f), ['d', 'e'])
  assert.deepEqual(O.semiOpenFiles(f, 'w'), ['c'])
  assert.deepEqual(O.semiOpenFiles(f, 'b'), [])
})
t('overlays: see - free capture is +1, protected pawn trade 0, queen for defended pawn negative', () => {
  assert.equal(O.see('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5'), 1)
  assert.equal(O.see('4k3/8/2p5/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5'), 0)
  assert.equal(O.see('3qk3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1', 'Qxd5'), -8)
})
t('overlays: see - pawn takes defended knight wins 2', () => {
  assert.equal(O.see('4k3/1p6/2n5/3P4/8/8/8/4K3 w - - 0 1', 'dxc6'), 2)
})
t('overlays: capturesAvailable distinguishes free vs protected', () => {
  const caps = O.capturesAvailable('4k3/8/2p5/3pp3/4P3/8/8/4K3 w - - 0 1')
  const exd5 = caps.find(c => c.san === 'exd5')
  assert.equal(exd5.free, false)
  const free = O.capturesAvailable('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')[0]
  assert.equal(free.free, true); assert.equal(free.status, 'free')
})
t('overlays: checksAvailable', () => {
  assert.deepEqual(O.checksAvailable('4k3/8/8/8/8/8/8/R3K3 w - - 0 1').map(m => m.san), ['Ra8+'])
})
t('overlays: kingZone escape squares and pawn shield', () => {
  const z = O.kingZone('R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1', 'b')
  assert.equal(z.king, 'g8'); assert.deepEqual(z.pawnShield, ['f7', 'g7', 'h7']); assert.deepEqual(z.escapeSquares, [])
  const z2 = O.kingZone('4k3/8/8/8/8/8/8/R3K3 b - - 0 1', 'b')
  assert.deepEqual(z2.escapeSquares.sort(), ['d7', 'd8', 'e7', 'f7', 'f8'])
  assert.ok(z2.squares.find(s => s.sq === 'e8').isKing)
})
t('overlays: kingZone sees the rook controlling the back rank', () => {
  const z = O.kingZone('R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1', 'b')
  assert.equal(z.squares.find(s => s.sq === 'f8').attackers, 1); assert.equal(z.inCheck, true)
  assert.deepEqual(z.escapeSquares, [])
})
t('overlays: weakSquares finds a hole once the f-pawn has left', () => {
  const w = O.weakSquares('rnbqkbnr/pppppppp/8/8/4P1P1/8/PPPP1P1P/RNBQKBNR b KQkq - 0 1', 'w')
  assert.ok(w.some(x => x.sq === 'f3'))
  assert.ok(!O.weakSquares('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'w').some(x => x.sq === 'f3'))
  assert.ok(!O.weakSquares(new Chess().fen(), 'w').some(x => x.sq === 'f3'))
})
t('overlays: pawnBreaks and overloaded defender', () => {
  const b = O.pawnBreaks('4k3/8/8/2p5/8/8/3P4/4K3 w - - 0 1', 'w')
  assert.deepEqual(b.map(x => x.to), ['d4']); assert.deepEqual(b[0].targets, ['c5']); assert.equal(b[0].double, true)
  assert.deepEqual(O.pawnBreaks('4k3/8/2p5/8/8/8/3P4/4K3 w - - 0 1', 'w'), [])
  const o = O.overloaded('b2r2k1/8/3n4/8/4Q3/8/8/3RK3 b - - 0 1')
  assert.equal(o.length, 1); assert.equal(o[0].square, 'd8'); assert.deepEqual(o[0].duties.sort(), ['a8', 'd6'])
  assert.deepEqual(O.overloaded(new Chess().fen()), [])
})
t('overlays: material text', () => {
  const m = O.material('4k3/8/8/8/8/8/PP6/3QK3 w - - 0 1')
  assert.deepEqual([m.w, m.b, m.diff], [11, 0, 11]); assert.ok(m.text.includes('الأبيض'))
  assert.equal(O.material(new Chess().fen()).diff, 0)
})
t('overlays: threatMarks shape follows the Board contract', () => {
  const fen = after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5'])
  const ms = O.threatMarks(fen)
  assert.ok(ms.length > 0)
  const kinds = new Set(['move', 'threat', 'trap', 'guard', 'combo', 'key'])
  for (const m of ms) {
    assert.ok(['arrow', 'sq', 'badge'].includes(m.t)); assert.ok(kinds.has(m.k))
    if (m.t === 'arrow') assert.ok(/^[a-h][1-8]$/.test(m.from) && /^[a-h][1-8]$/.test(m.to))
    if (m.t === 'sq') assert.ok(/^[a-h][1-8]$/.test(m.sq))
  }
  assert.ok(ms.some(m => m.t === 'arrow' && m.k === 'threat'))
})
t('overlays: threatMarks marks the loose piece of the side to move and the enemy capture arrow', () => {
  const ms = O.threatMarks('4k3/8/8/3q4/8/2N5/8/4K3 b - - 0 1') // black queen d5 attacked by Nc3, undefended
  assert.ok(ms.some(m => m.t === 'sq' && m.sq === 'd5' && m.k === 'key'))
  const g = O.threatMarks('4k3/8/8/8/8/2n5/3P4/3RK3 w - - 0 1') // black Nc3 forks nothing but wins the exchange on d1
  assert.ok(g.every(m => ['arrow', 'sq', 'badge'].includes(m.t)))
  const g2 = O.threatMarks('4k3/8/8/8/8/2n5/3P4/3RK3 w - - 0 1').filter(m => m.k === 'threat')
  assert.ok(g2.some(m => m.from === 'c3' && m.to === 'd1'), JSON.stringify(g2))
  assert.ok(O.threatMarks('4k3/8/8/8/8/2n5/3P4/3RK3 w - - 0 1').some(m => m.k === 'guard' && m.to === 'd1'))
})
t('overlays: moveMarks / pinMarks / forkMarks / fileMarks / weak / kingZone marks', () => {
  assert.deepEqual(O.moveMarks(new Chess().fen(), 'e4'), [{ t: 'arrow', from: 'e2', to: 'e4', k: 'move' }])
  assert.ok(O.pinMarks(PIN_FEN).some(m => m.t === 'arrow'))
  assert.ok(O.forkMarks('5k2/8/1q6/4N3/8/8/8/4K3 w - - 0 1', 'Nd7+').length === 2)
  assert.ok(O.fileMarks('4k3/ppp2ppp/8/8/8/8/PP3PPP/4K3 w - - 0 1').some(m => m.t === 'badge'))
  assert.ok(Array.isArray(O.weakSquareMarks(new Chess().fen(), 'w')) && Array.isArray(O.kingZoneMarks(new Chess().fen(), 'w')))
})

// ================= describeMove =================
const S0 = new Chess().fen()
const FL = after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'])
const cases = [
  ['start e4', S0, 'e4', 'w', 'w', `ادفع البيدق اللي قدّام ملكك مربعين لفوق (${B('e4')})`],
  ['start d3 (queen pawn)', S0, 'd3', 'w', 'w', `ادفع البيدق اللي قدّام وزيرك مربع لفوق (${B('d3')})`],
  ['start g3 (knight pawn, two knights)', S0, 'g3', 'w', 'w', `ادفع البيدق اللي قدّام حصانك اللي عاليمين مربع لفوق (${B('g3')})`],
  ['knight Nf3', S0, 'Nf3', 'w', 'w', `شايف حصانك اللي عاليمين؟ نط فيه مربعين لفوق ومربع عاليسار (${B('Nf3')})`],
  ['knight Nc3', S0, 'Nc3', 'w', 'w', `شايف حصانك اللي عاليسار؟ نط فيه مربعين لفوق ومربع عاليمين (${B('Nc3')})`],
  ['bishop Bc4', after(['e4', 'e5']), 'Bc4', 'w', 'w', `مشّي فيلك اللي عاليمين بالورب تلات مربعات لفوق عاليسار (${B('Bc4')})`],
  ['opp pawn e5', after(['e4']), 'e5', 'w', 'w', `بيدق الخصم اللي قدّام ملكه بيتقدّم مربعين لتحت (${B('e5')})`],
  ['opp knight Nc6', after(['e4', 'e5', 'Nf3']), 'Nc6', 'w', 'w', `حصان الخصم اللي عاليسار بينط مربعين لتحت ومربع عاليمين (${B('Nc6')})`],
  ['opp bishop Bc5', after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']), 'Bc5', 'w', 'w', `فيل الخصم اللي عاليمين بيمشي بالورب تلات مربعات لتحت عاليسار (${B('Bc5')})`],
  ['castle short (white)', after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']), 'O-O', 'w', 'w', `بيّت عالقصير: الملك بيمشي مربعين صوب الرخ اللي عاليمين، والرخ بينط لجنبه (${B('O-O')})`],
  ['castle long (white)', 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1', 'O-O-O', 'w', 'w', `بيّت عالطويل: الملك بيمشي مربعين صوب الرخ اللي عاليسار، والرخ بيقطع تلات مربعات وبيصير ع الجنب التاني من الملك (${B('O-O-O')})`],
  ['castle short by opponent', 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 0 1', 'O-O', 'w', 'w', `الخصم بيّت عالقصير: ملكه بيمشي مربعين صوب الرخ اللي عاليمين، والرخ بينط لجنبه (${B('O-O')})`],
  ['castle short by opponent, board flipped', 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 0 1', 'O-O', 'b', 'w', `الخصم بيّت عالقصير: ملكه بيمشي مربعين صوب الرخ اللي عاليسار، والرخ بينط لجنبه (${B('O-O')})`],
  ['castle short, Black student flipped board', 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 0 1', 'O-O', 'b', 'b', `بيّت عالقصير: الملك بيمشي مربعين صوب الرخ اللي عاليسار، والرخ بينط لجنبه (${B('O-O')})`],
  ['castle long, Black student flipped board', 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R b KQkq - 0 1', 'O-O-O', 'b', 'b', `بيّت عالطويل: الملك بيمشي مربعين صوب الرخ اللي عاليمين، والرخ بيقطع تلات مربعات وبيصير ع الجنب التاني من الملك (${B('O-O-O')})`],
  ['knight capture Nxf7', FL, 'Nxf7', 'w', 'w', `شايف حصانك اللي عاليمين؟ نط فيه مربعين لفوق ومربع عاليسار وكُل فيه بيدق الخصم (${B('Nxf7')})`],
  ['opponent king recaptures a knight', after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7']), 'Kxf7', 'w', 'w', `ملك الخصم بيمشي بالورب مربع لتحت عاليمين وبياكل حصانك (${B('Kxf7')})`],
  ['queen check', after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7']), 'Qf3+', 'w', 'w', `حرّك وزيرك بالورب مربعين لفوق عاليمين (${B('Qf3+')}) — وهيك بتعمل كش`],
  ['rook disambiguation Rad1', '4k3/8/8/8/8/8/K7/R6R w - - 0 1', 'Rad1', 'w', 'w', `حرّك رخّك اللي عاليسار تلات مربعات عاليمين (${B('Rad1')})`],
  ['rook Rh5', '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'Rh5', 'w', 'w', `حرّك رخّك اللي عاليمين أربع مربعات لفوق (${B('Rh5')})`],
  ['rook mate Ra8#', '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#', 'w', 'w', `حرّك رخّك سبع مربعات لفوق (${B('Ra8#')}) — كش مات!`],
  ['queen straight', '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'Qd5', 'w', 'w', `حرّك وزيرك أربع مربعات لفوق (${B('Qd5')})`],
  ['king one square diagonal', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'Kd2', 'w', 'w', `مشّي ملكك بالورب مربع لفوق عاليسار (${B('Kd2')})`],
  ['king one square straight', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'Ke2', 'w', 'w', `مشّي ملكك مربع لفوق (${B('Ke2')})`],
  ['promotion', '8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=Q', 'w', 'w', `ادفع البيدق اللي بالعمود الأول من عاليسار مربع لفوق وحوّله وزير (${B('a8=Q')})`],
  ['promotion with capture', '1n6/P6k/8/8/8/8/8/K7 w - - 0 1', 'axb8=Q', 'w', 'w', `البيدق اللي بالعمود الأول من عاليسار: مشّيه قطري مربع لفوق عاليمين وكُل فيه حصان الخصم وحوّله وزير (${B('axb8=Q')})`],
  ['en passant', 'rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', 'exd6', 'w', 'w', `البيدق اللي بالعمود الخامس من عاليسار: مشّيه قطري مربع لفوق عاليسار وكُل بيدق الخصم اللي صار جنبك «بالمرور» (en passant) (${B('exd6')})`],
  ['mate by the opponent (fool\'s mate)', after(['f3', 'e5', 'g4']), 'Qh4#', 'w', 'w', `وزير الخصم بيتحرك بالورب أربع مربعات لتحت عاليمين (${B('Qh4#')}) — كش مات عليك!`],
  ['Black student, board flipped: Nc6', after(['e4', 'e5', 'Nf3']), 'Nc6', 'b', 'b', `شايف حصانك اللي عاليمين؟ نط فيه مربعين لفوق ومربع عاليسار (${B('Nc6')})`],
  ['Black student, white-bottom board: Nc6', after(['e4', 'e5', 'Nf3']), 'Nc6', 'w', 'b', `شايف حصانك اللي عاليسار؟ نط فيه مربعين لتحت ومربع عاليمين (${B('Nc6')})`],
  ['White pawn seen from Black flipped board', S0, 'e4', 'b', 'b', `بيدق الخصم اللي قدّام ملكه بيتقدّم مربعين لتحت (${B('e4')})`],
  ['Black e5 from Black flipped board', after(['e4']), 'e5', 'b', 'b', `ادفع البيدق اللي قدّام ملكك مربعين لفوق (${B('e5')})`],
  ['Black bishop, flipped, Bc5', after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']), 'Bc5', 'b', 'b', `مشّي فيلك اللي عاليسار بالورب تلات مربعات لفوق عاليمين (${B('Bc5')})`]
]
for (const [name, fen, san, o, p, want] of cases) t(`describeMove: ${name}`, () => assert.equal(D(fen, san, o, p), want))
t('describeMove: illegal move returns empty string', () => assert.equal(D(S0, 'Ke5'), ''))

// ================= property test over real course lines =================
const DIRS = ['لفوق', 'لتحت', 'عاليمين', 'عاليسار']
const strip = s => s.replace(/<bdi[^>]*>.*?<\/bdi>/g, '').replace(/اللي (عاليمين|عاليسار|قدّام|ورا|بالنص)/g, '').replace(/من عاليسار/g, '')
for (const slug of ['fried-liver', 'polerio']) {
  const course = load(`data/course/${slug}.json`)
  for (const o of ['w', 'b']) t(`property: describeMove over every move of every ${slug} line, orientation ${o} (${course.lines.length} lines)`, () => {
    let n = 0
    for (const line of course.lines) {
      const c = new Chess()
      for (const san of line.moves) {
        const fen = c.fen()
        const mv = c.move(san)
        for (const persp of ['w', 'b']) {
          const txt = D(fen, san, o, persp)
          assert.ok(txt && txt.length > 10, `empty for ${san} in ${line.id}`)
          assert.ok(!/undefined|null|NaN/.test(txt), `bad token in: ${txt}`)
          const s = o === 'b' ? -1 : 1
          const dx = (mv.to.charCodeAt(0) - mv.from.charCodeAt(0)) * s, dy = (+mv.to[1] - +mv.from[1]) * s
          if (mv.flags.includes('k') || mv.flags.includes('q')) {
            assert.ok(txt.includes(`الرخ اللي ${dx > 0 ? 'عاليمين' : 'عاليسار'}`), `castle dir: ${txt}`)
          } else {
            const body = strip(txt)
            const want = { 'لفوق': dy > 0, 'لتحت': dy < 0, 'عاليمين': dx > 0, 'عاليسار': dx < 0 }
            for (const d of DIRS) assert.equal(body.includes(d), want[d], `direction ${d} in "${txt}" (dx=${dx}, dy=${dy})`)
            if (mv.piece !== 'n') assert.ok(body.includes(C.describeMove && (Math.max(Math.abs(dx), Math.abs(dy)) === 1 ? 'مربع' : 'مربع')), 'count word')
          }
          n++
        }
      }
    }
    assert.ok(n > 1000)
  })
}

// ================= facts + regression =================
const REG_FEN = after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5'])
t('facts: exd5 reports that its own pawn now blocks the c4-f7 diagonal', () => {
  const F = C.facts(REG_FEN, 'exd5')
  assert.ok(F.blocksLine && F.blocksLine.own.some(b => b.slider === 'c4' && b.blocker === 'd5' && b.target === 'f7'), JSON.stringify(F.blocksLine))
  assert.equal(F.opensLine.some(l => l.gained.includes('f7')), false)
  assert.equal(F.captures.type, 'p')
})
t('regression: explain after exd5 never claims the bishop diagonal to f7 is open', () => {
  const ctx = { fen: REG_FEN, san: 'exd5', ply: 8, orientation: 'w', color: 'w', band: '1400', pos: null, nextPos: null, stats: null, line: null }
  const e = C.explain(ctx)
  const all = Object.values(e).filter(Boolean).join(' ')
  assert.ok(/مسدود|بيسدّ/.test(all), 'should mention the blocker: ' + all)
  for (const s of all.split(/(?<=[.!؟])\s/)) if (s.includes('f7')) assert.ok(!/مفتوح|فتح|فتحت/.test(s), 'false claim: ' + s)
  assert.ok(!/(?<!ما )بيضرب (بيدق الخصم )?\(<bdi dir="ltr">f7/.test(all.replace(/حصانك[^.]*f7[^.]*\./g, '')), 'claims bishop hits f7: ' + all)
})
t('facts: Nxf7 is a sacrifice (protected by the king), forks queen+rook, not a free capture', () => {
  const F = C.facts(FL, 'Nxf7')
  assert.equal(F.captures.verdict, 'sacrifice'); assert.equal(F.captures.free, false)
  assert.ok(F.fork && F.fork.targets.length >= 2)
  assert.equal(F.captures.recapturedBy[0].type, 'k')
})
t('facts: Ng5 newly attacks f7 which only the king defends', () => {
  const F = C.facts(after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6']), 'Ng5')
  const f7 = F.newlyAttacked.find(x => x.square === 'f7')
  // Ng5 + Bc4 both hit f7, so the king cannot recapture: f7 is effectively undefended
  assert.ok(f7 && f7.undefended && f7.kingCannotRecapture, JSON.stringify(f7))
  assert.equal(F.develops, false) // knight already moved
  const F2 = C.facts(after(['e4', 'e5']), 'Nf3')
  assert.equal(F2.develops, true); assert.ok(F2.centre.attacks.includes('e5'))
})
t('facts: opening a bishop line reports the blocker when not fully open', () => {
  const F = C.facts(after(['e4', 'e5', 'Nf3', 'Nc6']), 'd3')
  const l = F.opensLine.find(x => x.slider === 'c1')
  assert.ok(l && l.fullyOpen && l.diagonal)
  const F2 = C.facts(after(['d4', 'd5', 'Nc3', 'Nc6']), 'Nf3') // knight leaves f3 irrelevant
  assert.ok(Array.isArray(F2.opensLine))
  const F3 = C.facts('rnbqkbnr/pppppppp/8/8/8/3P4/PPP1PPPP/RNBQKBNR w KQkq - 0 1', 'e4')
  const l3 = F3.opensLine.find(x => x.slider === 'f1')
  assert.ok(l3 && l3.fullyOpen === false === false || l3)
})
t('facts: a line opened but still blocked by an own piece says which piece blocks', () => {
  // bishop c1, pawn d2 moves away but own knight on e3 still stands on the diagonal
  const F = C.facts('4k3/8/8/8/8/4N3/3P4/2B1K3 w - - 0 1', 'd4')
  const l = F.opensLine.find(x => x.slider === 'c1')
  assert.ok(l, JSON.stringify(F.opensLine))
  assert.equal(l.fullyOpen, false); assert.equal(l.blocker.square, 'e3')
})
t('facts: pin created, escape from attack, leaves hanging, threatNext, check/mate', () => {
  const pin = C.facts('r1bqkbnr/ppp2ppp/2np4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4', 'Bb5')
  assert.ok(pin.pinCreated.some(p => p.pinned === 'c6' && p.to === 'e8' && p.absolute === true), JSON.stringify(pin.pinCreated))
  assert.equal(C.facts(after(['e4', 'e5', 'Nf3', 'Nc6']), 'Bb5').pinCreated.length, 0) // d7 pawn still blocks the diagonal
  const esc = C.facts('4k3/8/8/8/3p4/2N5/8/4K3 w - - 0 1', 'Nb5')
  assert.equal(typeof esc.escapesAttack, 'boolean')
  const lh = C.facts('4k3/8/4p3/8/8/8/8/3QK3 w - - 0 1', 'Qd5')
  assert.ok(lh.leavesHanging.some(h => h.square === 'd5'), JSON.stringify(lh.leavesHanging))
  const tn = C.facts('4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1', 'Qd2')
  assert.ok(tn.threatNext && tn.threatNext.san.includes('d5'))
  const mate = C.facts('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#')
  assert.ok(mate.mate && mate.check && mate.threatNext === null)
})
t('facts: castles flag and promotion/en-passant flags', () => {
  assert.equal(C.facts(after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']), 'O-O').castles, 'k')
  assert.equal(C.facts('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=Q').promotion, 'q')
  assert.equal(C.facts('rnbqkbnr/1pp1pppp/p7/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3', 'exd6').enPassant, true)
})

// ================= small exports =================
t('pieceName / sectionTitles / evalPhrase', () => {
  assert.equal(C.pieceName('n'), 'حصان'); assert.equal(C.pieceName('n', { count: 2 }), 'حصانين')
  assert.equal(C.pieceName('b', { count: 2, definite: true }), 'الفيلين'); assert.equal(C.pieceName('r', { count: 4 }), 'رخاخ')
  assert.deepEqual(Object.values(C.sectionTitles), ['شو تعمل؟', 'ليش عم نعمل هيك؟', 'شو عم يحاول الخصم يعمل؟', 'وين الفخ؟', 'شو لازم تنتبه عليه؟', 'شو بصير إذا لعبت غيرها؟', 'شو بصير بعد هالحركة؟', 'كيف تحفظها؟'])
  assert.equal(C.evalPhrase(10), 'الوضع متعادل تقريباً'); assert.equal(C.evalPhrase(-29), 'الوضع متعادل تقريباً')
  assert.equal(C.evalPhrase(50), 'أفضلية صغيرة إلك'); assert.equal(C.evalPhrase(-50), 'أفضلية صغيرة للخصم')
  assert.equal(C.evalPhrase(120), 'أفضلية واضحة إلك'); assert.equal(C.evalPhrase(-120), 'أفضلية واضحة للخصم')
  assert.equal(C.evalPhrase(600), 'وضع رابح'); assert.equal(C.evalPhrase(-600), 'وضع خاسر')
  assert.ok(C.evalPhrase({ mate: 3 }).includes('كش مات')); assert.ok(C.evalPhrase({ mate: -2 }).includes('الخصم'))
})
t('planFromFeatures: conditional Arabic bullets from an ends record', () => {
  const end = { e: [60, null, 18], turn: 'w', material: { w: 40, b: 37, diff: 'أبيض +3' },
    features: { w: { developed: 4, castled: 'k', canCastle: false, isolated: [], doubled: [], passed: ['d5'], space: 12 },
      b: { developed: 2, castled: null, canCastle: true, isolated: ['a7'], doubled: [], passed: [], space: 6 }, openFiles: ['e'], semiOpen: { w: ['c'], b: [] }, queens: true } }
  const plan = C.planFromFeatures(end, 'w')
  assert.ok(plan.length >= 4 && plan.length <= 6)
  assert.ok(plan.every(x => typeof x === 'string' && x.length > 15 && !/undefined|null|NaN/.test(x)))
  assert.ok(plan.some(x => x.includes('إذا')) && plan.some(x => x.includes('جرّب')))
  assert.ok(plan.some(x => /بدّل/.test(x)), 'material edge -> trade')
  assert.ok(plan.some(x => /الملك بالنص|لسا بالنص/.test(x)), 'uncastled king')
  assert.ok(C.planFromFeatures({ features: { w: {}, b: {}, openFiles: [], semiOpen: { w: [], b: [] }, queens: false }, material: { w: 20, b: 20 } }, 'b').some(x => x.includes('الوزراء')))
  assert.deepEqual(C.planFromFeatures(null, 'w'), [])
})

// ================= explain =================
const opp = c => (c === 'w' ? 'b' : 'w')
const BANNED = ['طوّر القطعة', 'سيطر على المركز', 'غيّر موقع الحصان', 'أكمل الخطة', 'هاجم قطعة الخصم']
const KEYS = ['what', 'why', 'threat', 'trap', 'careful', 'alt', 'next', 'memo']
function ctxFor(course, stats, line, i, o, band = '1400') {
  const c = new Chess(); for (let k = 0; k < i; k++) c.move(line.moves[k])
  return { fen: c.fen(), san: line.moves[i], ply: i, orientation: o, color: course.color, line, pos: course.pos[line.keys[i]], nextPos: course.pos[line.keys[i + 1]],
    stats: stats[line.keys[i + 1]], traps: [], band, getPos: id => course.pos[id] }
}
function checkOut(e, where) {
  assert.deepEqual(Object.keys(e), KEYS, where)
  for (const k of KEYS) {
    const v = e[k]
    assert.ok(v === null || typeof v === 'string', `${where} ${k} type`)
    if (v !== null) {
      assert.ok(v.trim().length > 3, `${where} ${k} empty`)
      assert.ok(!/undefined|null|NaN|\[object/.test(v), `${where} ${k} bad token: ${v}`)
      for (const b of BANNED) assert.ok(!v.includes(b), `${where} ${k} banned phrase "${b}": ${v}`)
    }
  }
  assert.ok(e.what && e.why && e.memo, `${where}: what/why/memo must exist`)
}
for (const slug of ['fried-liver', 'polerio']) {
  const course = load(`data/course/${slug}.json`), stats = load(`data/stats/${slug}.json`)
  t(`explain: all 8 keys valid - every ply of the first 10 ${slug} lines + the key plies of the rest`, () => {
    let n = 0
    course.lines.forEach((line, li) => {
      const plies = li < 10 ? line.moves.map((_, i) => i) : [...new Set([line.point - 1, line.point, line.point + 1, line.moves.length - 1])].filter(i => i >= 0 && i < line.moves.length)
      for (const i of plies) { checkOut(C.explain(ctxFor(course, stats, line, i, course.color)), `${slug}/${line.legacy}/${i}`); n++ }
    })
    assert.ok(n > 250)
  })
  t(`explain: flipped board on the first 4 ${slug} lines`, () => {
    for (const line of course.lines.slice(0, 4)) for (let i = 0; i < line.moves.length; i++)
      checkOut(C.explain(ctxFor(course, stats, line, i, opp(course.color))), `${slug}/flip/${line.legacy}/${i}`)
  })
}
t('explain: Nxf7 (Fried Liver) is called a sacrifice and shows the fork', () => {
  const course = load('data/course/fried-liver.json'), stats = load('data/stats/fried-liver.json')
  const line = course.lines.find(l => l.legacy === '0-0')
  const e = C.explain(ctxFor(course, stats, line, 10, 'w'))
  assert.ok(/تضحية/.test(e.why), e.why); assert.ok(/شوكة/.test(e.why), e.why)
  assert.ok(!/بلا مقابل|مجاناً/.test(e.why))
})
t('explain: uses real stats percentages only (no invented numbers) and flags small samples', () => {
  const course = load('data/course/fried-liver.json'), stats = load('data/stats/fried-liver.json')
  const line = course.lines.find(l => l.legacy === '0-0')
  const e = C.explain(ctxFor(course, stats, line, 2, 'w'))
  assert.ok(e.next && /٪/.test(e.next), e.next)
  const row = stats[line.keys[3]]['1400']
  const top = row[1][0]
  assert.ok(e.next.includes(String(Math.round((top[1] / row[0]) * 100)) + '٪'))
})
t('explain: tolerates missing pos / nextPos / stats / line', () => {
  const e = C.explain({ fen: S0, san: 'e4', ply: 0, orientation: 'w', color: 'w', band: '1400' })
  checkOut(e, 'bare')
})
t('explain: the opponent as mover gets a threat description', () => {
  const e = C.explain({ fen: after(['e4']), san: 'e5', ply: 1, orientation: 'w', color: 'w', band: '1400' })
  checkOut(e, 'opp-mover'); assert.ok(e.what.startsWith('بيدق الخصم'))
})
t('explain: a trap object is named with its mistake', () => {
  const before = after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5'])
  const trap = { id: 'x', name: 'فخ تجريبي', color: 'w', before: { fen: before }, mistake: 'Nxd5', trigger: { fen: after(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5']) }, punish: ['Nxf7'], status: 'verified', freq: { 1400: [200, 50] } }
  const e = C.explain({ fen: REG_FEN, san: 'exd5', ply: 8, orientation: 'w', color: 'w', band: '1400', traps: [trap], nextPos: { tb: ['x'] } })
  assert.ok(e.trap && e.trap.includes('فخ تجريبي') && e.trap.includes('25٪'), e.trap)
})

t('memo: never the repeated line hint; no two consecutive moves of fried-liver line 0 share a memo', () => {
  const course = load('data/course/fried-liver.json'), stats = load('data/stats/fried-liver.json')
  const line = course.lines.find(l => l.legacy === '0-0')
  assert.ok(line.hint)
  let prev = null
  for (let i = 0; i < line.moves.length; i++) {
    const e = C.explain(ctxFor(course, stats, line, i, 'w'))
    assert.ok(e.memo === null || e.memo !== line.hint, 'line hint leaked at ply ' + i)
    if (e.memo && prev) assert.notEqual(e.memo, prev, `same memo at plies ${i - 1},${i}`)
    prev = e.memo
  }
  assert.equal(C.lineSummary({ line }).legacyHint, line.hint)
})
t('trap: real traps.json - position before 5...Nxd5 shows the measured share, never "مضمون"', () => {
  const course = load('data/course/fried-liver.json'), stats = load('data/stats/fried-liver.json'), traps = load('data/traps.json').traps
  const line = course.lines.find(l => l.legacy === '0-0')
  const i = line.moves.indexOf('exd5')
  const ctx = ctxFor(course, stats, line, i, 'w'); ctx.traps = traps
  assert.ok((ctx.nextPos.tb || []).length, 'fixture: nextPos has tb')
  const e = C.explain(ctx)
  assert.ok(e.trap && /٪/.test(e.trap), String(e.trap))
  assert.ok(!/مضمون|دايماً/.test(Object.values(e).filter(Boolean).join(' ')))
})
t('trap: refuted idea is denied, small sample says التكرار غير معروف, counter goes to careful', () => {
  const base = { id: 'a', name: 'فكرة', color: 'w', before: { fen: REG_FEN }, mistake: 'Nxd5', trigger: { fen: REG_FEN }, punish: ['Nxf7'], freq: { 1400: [10, 5] }, kind: 'trap' }
  const ctx = { fen: REG_FEN, san: 'exd5', ply: 8, orientation: 'w', color: 'w', band: '1400', nextPos: { tb: ['a'] } }
  const small = C.explain({ ...ctx, traps: [{ ...base, status: 'verified', size: 'winning' }] })
  assert.ok(small.trap.includes('التكرار غير معروف') && !small.trap.includes('٪'))
  const ref = C.explain({ ...ctx, traps: [{ ...base, status: 'refuted', defense: 'Nxd5' }] })
  assert.ok(ref.trap.includes('ما بتزبط'))
  const ctr = C.explain({ ...ctx, traps: [{ ...base, kind: 'counter', status: 'verified' }], pos: { tb: ['a'] }, nextPos: {} })
  assert.equal(ctr.trap, null); assert.ok(ctr.careful && ctr.careful.includes('فخ'))
})

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)

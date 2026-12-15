// Independent re-check of the shipped data/tactics.json («ضربة بنقلة») with the public chess.js API only.
// Different code path from tools/build-tactics.mjs: no shared helper, no attackers(), no tools/lib. Run: node tools/tests/data-tactics.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'))
const T = read('data/tactics.json'), manifest = read('data/manifest.json'), report = read('data-src/tactics-report.json')
let failed = 0, checks = 0
const fail = []
const check = (name, ok, extra = '') => { checks++; if (!ok) { failed++; if (fail.length < 40) fail.push(name + (extra ? ' — ' + extra : '')) } }
const key4 = fen => fen.split(' ').slice(0, 4).join(' ')
const other = c => (c === 'w' ? 'b' : 'w')
const PTS = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const FILES = 'abcdefgh'
const sqCoords = s => [FILES.indexOf(s[0]), +s[1]]
const jump = (a, b) => { const [x, y] = sqCoords(a), [u, v] = sqCoords(b); return Math.abs(x - u) * Math.abs(y - v) === 2 }
const find = (c, type, color) => c.board().flat().filter(p => p && p.type === type && p.color === color).map(p => p.square)
const grab = m => (m.captured ? PTS[m.captured] : 0) + (m.promotion ? PTS[m.promotion] - 1 : 0)
const at = (fen, san) => { const c = new Chess(fen); const m = c.move(san); return { c, m } }

// ---- file level -------------------------------------------------------------------------------------------------------
const slugs = new Set(manifest.courses.map(c => c.slug))
const ids = new Set()
const ALLOWED = new Set(['id', 'kind', 'slug', 'color', 'setup', 'mistake', 'answers', 'sq', 'fenBefore', 'fen', 'gain', 'piece', 'l', 'e'])
check('file: cards array, n matches', Array.isArray(T.cards) && T.n === T.cards.length && T.cards.length > 0)
check('file: engine label and depth', T.engine === 'Stockfish 18' && T.depth >= 18 && T.minValue === 200 && T.maxLoss === 50)
check('file: size well under 300 kB', fs.statSync(path.join(ROOT, 'data/tactics.json')).size < 300 * 1024, String(fs.statSync(path.join(ROOT, 'data/tactics.json')).size))
const nKind = { fork: 0, mate: 0 }
let totalMissing = 0

for (const card of T.cards) {
  const id = card.id
  const w = (name, ok, extra) => check(`${id}: ${name}`, ok, extra)
  w('unique id', !ids.has(id)); ids.add(id)
  w('only known fields (no copied story/why/recovery/proof/frequency)', Object.keys(card).every(k => ALLOWED.has(k)), Object.keys(card).filter(k => !ALLOWED.has(k)).join(','))
  w('kind', card.kind === 'fork' || card.kind === 'mate'); nKind[card.kind]++
  w('slug exists in manifest', slugs.has(card.slug), card.slug)
  w('color', card.color === 'w' || card.color === 'b')
  // replay from the initial position
  const c = new Chess()
  let legal = true
  for (const s of card.setup) { try { c.move(s) } catch { legal = false; break } }
  w('setup replays legally', legal)
  if (!legal) continue
  w('fenBefore = position after setup', key4(c.fen()) === card.fenBefore, card.fenBefore)
  w('opponent plays the mistake (student is the other colour)', c.turn() === other(card.color))
  let mm = null
  try { mm = c.move(card.mistake) } catch { /* reported below */ }
  w('mistake is legal', !!mm)
  if (!mm) continue
  w('mistake stored in canonical SAN', mm.san === card.mistake)
  w('fen = position after the mistake', key4(c.fen()) === card.fen, card.fen)
  w('student to move, game not over', c.turn() === card.color && !c.isGameOver())
  w('answers / sq are parallel and non-empty', card.answers.length > 0 && card.sq.length === card.answers.length && new Set(card.answers).size === card.answers.length)
  const enemy = other(card.color)
  const all = c.moves({ verbose: true })

  // every shipped answer is legal and proven
  const proven = []
  for (let i = 0; i < card.answers.length; i++) {
    const san = card.answers[i], sq = card.sq[i]
    const { c: d, m } = (() => { try { return at(card.fen, san) } catch { return {} } })()
    w(`answer ${san} legal`, !!m)
    if (!m) continue
    w(`answer ${san}: squares match the move`, m.from === sq.f && m.to === sq.t)
    const eKing = find(d, 'k', enemy)[0]
    w(`answer ${san}: king square`, eKing === sq.k, eKing + ' vs ' + sq.k)
    if (card.kind === 'mate') {
      w(`answer ${san} is checkmate`, d.isCheckmate())
      w(`answer ${san}: piece letter`, m.piece === sq.p)
    } else {
      w(`answer ${san} is a knight move`, m.piece === 'n')
      w(`answer ${san} gives check by the knight`, d.inCheck() && jump(m.to, eKing))
      w(`answer ${san}: queen square holds an enemy queen the knight attacks`, d.get(sq.q)?.type === 'q' && d.get(sq.q)?.color === enemy && jump(m.to, sq.q), sq.q)
      // every legal reply: knight not captured, knight can still legally take the queen; recompute the material floor
      const replies = d.moves({ verbose: true })
      w(`answer ${san}: has replies (not mate)`, replies.length > 0)
      let floor = Infinity, holds = replies.length > 0
      for (const r of replies) {
        if (r.to === m.to) { holds = false; break }
        const e = new Chess(d.fen()); e.move(r.san)
        const grabQ = e.moves({ verbose: true }).find(x => x.from === m.to && x.to === sq.q && x.captured === 'q')
        if (!grabQ) { holds = false; break }
        e.move(grabQ.san)
        const back = e.moves({ verbose: true }).reduce((mx, x) => Math.max(mx, grab(x)), 0)
        floor = Math.min(floor, PTS.q - grab(r) - back)
      }
      w(`answer ${san}: knight survives every reply and wins the queen`, holds)
      w(`answer ${san}: gain recomputed = ${floor}`, holds && sq.g === floor, 'stored ' + sq.g)
      w(`answer ${san}: gain positive`, sq.g > 0)
    }
    proven.push(m.lan)
  }
  // accepted answers = EVERY move of that kind in the position (completeness)
  const should = []
  for (const m of all) {
    const d = new Chess(card.fen); d.move(m.san)
    if (card.kind === 'mate') { if (d.isCheckmate()) should.push(m.lan) } else if (m.piece === 'n' && d.inCheck()) {
      const ek = find(d, 'k', enemy)[0]
      const qs = find(d, 'q', enemy).filter(q => jump(m.to, q))
      if (!jump(m.to, ek) || !qs.length) continue
      const rs = d.moves({ verbose: true })
      if (!rs.length) continue
      const ok = qs.some(q => rs.every(r => {
        if (r.to === m.to) return false
        const e = new Chess(d.fen()); e.move(r.san)
        return e.moves({ verbose: true }).some(x => x.from === m.to && x.to === q && x.captured === 'q')
      }))
      if (ok) should.push(m.lan)
    }
  }
  // answers removed by the engine bar (loss > 50) are the only allowed difference, and gain <= 0 forks are not shipped
  const missing = should.filter(x => !proven.includes(x))
  totalMissing += missing.length
  w('every shipped answer is in the complete set', proven.every(x => should.includes(x)))
  if (card.kind === 'mate') {
    w('mate: answers list ALL mating moves', should.length === proven.length, `${should.length} vs ${proven.length}`)
    w('mate: piece field', card.piece === card.sq[0].p)
  } else w('fork: gain field = primary answer gain', card.gain === card.sq[0].g)

  // engine fields
  const e = card.e
  w('engine record present', !!e && typeof e.depth === 'number' && e.depth >= 18 && ((e.cpW == null) !== (e.mateW == null)), JSON.stringify(e))
  if (e) {
    const sign = card.color === 'w' ? 1 : -1
    const value = e.mateW != null ? (Math.sign(e.mateW) === sign ? Infinity : -Infinity) : sign * e.cpW
    w('engine: value for the student >= +200 cp or a mate', value >= 200, JSON.stringify(e))
  }
  w('engine: answer loss recorded and <= 50 cp', typeof card.l === 'number' && card.l >= 0 && card.l <= 50, String(card.l))
}

// the only legal reasons a proven move is not shipped: the engine bar (loss > 50 cp) or a non-positive material floor
check('answers: moves proven but not shipped are exactly the ones the builder filtered out', totalMissing === report.extraAnswersRemovedByEngine + report.extraAnswersRemovedByGain, totalMissing + ' vs ' + report.extraAnswersRemovedByEngine + '+' + report.extraAnswersRemovedByGain)

// ---- report consistency -------------------------------------------------------------------------------------------------
check('report: published counts equal the file', report.published.fork === nKind.fork && report.published.mate === nKind.mate, JSON.stringify(report.published))
check('report: input = published + dropped (per kind)', report.input.fork === nKind.fork + report.dropped.fork && report.input.mate === nKind.mate + report.dropped.mate)
check('report: every dropped card has a reason', report.droppedList.length === report.dropped.fork + report.dropped.mate && report.droppedList.every(d => d.id && d.reason))
check('report: no dropped id is shipped', report.droppedList.every(d => !ids.has(d.id)))

if (failed) { console.log(fail.map(f => 'FAIL ' + f).join('\n')); console.log(`\n${failed}/${checks} checks FAILED`); process.exit(1) }
console.log(`ok   ${T.cards.length} cards (${nKind.fork} forks, ${nKind.mate} mates): replay, mate/fork proof for every answer, completeness, slugs, engine fields`)
console.log(`${checks}/${checks} checks passed`)

// One-move tactic cards («ضربة بنقلة»): re-verify the raw cards mined by the parallel build and publish only what holds.
//   input   data-src/tactics-other/forks.json   royal knight forks (knight checks the king and attacks the queen)
//           data-src/tactics-other/mates.json   mate-in-one cards
//   output  data/tactics.json  +  data-src/tactics-report.json
// Nothing from the input is trusted except: id, c (course index), side, setup, mistake, answer / answers. Its proof, minGain,
// texts and labels are ignored. Every card is re-checked with chess.js (rules) and Stockfish 18 depth 18 (cache shared with
// analyze-extra.mjs). Publishing needs: engine value for the student >= +200 cp (or a mate for the student) AND the card's own
// answer loses <= 50 cp against the engine's best move. Texts are generated in the browser from the verified squares.
// Usage: node tools/build-tactics.mjs [--workers 6] [--depth 18]
import fs from 'node:fs'
import path from 'node:path'
import { Chess, readJson, writeJson, fenKey, SRC, OUT, HEAVY } from './lib/common.mjs'
import { Cache, runPool, scoreFor } from './lib/engine.mjs'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const DEPTH = +arg('depth', 18), WORKERS = +arg('workers', 6), MULTIPV = 4
const MIN_VALUE = 200, MAX_LOSS = 50
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const uciOf = m => m.from + m.to + (m.promotion || '')
const knightHits = (a, b) => { const dx = Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), dy = Math.abs(+a[1] - +b[1]); return dx * dy === 2 }
const capVal = m => (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] - 1 : 0)
const squaresOf = (c, type, color) => { const o = []; for (const row of c.board()) for (const s of row) if (s && s.type === type && s.color === color) o.push(s.square); return o }

const manifest = readJson(path.join(OUT, 'manifest.json'))
const slugOf = new Map(manifest.courses.map(c => [c.legacy, c.slug]))
const forks = readJson(path.join(SRC, 'tactics-other', 'forks.json'))
const mates = readJson(path.join(SRC, 'tactics-other', 'mates.json'))

let gainRemoved = 0
const drops = [] // {id, kind, reason, detail}
const drop = (card, kind, reason, detail = '') => drops.push({ id: card.id, kind, reason, detail })

// ---- chess verification --------------------------------------------------------------------------------------------------
// Mate: the move gives checkmate. Returns the facts the UI needs or null.
function mateFacts (fen, m) {
  const c = new Chess(fen)
  let mv
  try { mv = c.move({ from: m.from, to: m.to, promotion: m.promotion }) } catch { return null }
  if (!c.isCheckmate()) return null
  const us = mv.color, them = us === 'w' ? 'b' : 'w'
  const k = squaresOf(c, 'k', them)[0]
  const d = c.attackers(k, us).length > 1
  return { san: mv.san, uci: uciOf(mv), f: mv.from, t: mv.to, k, p: mv.piece, ...(d ? { d: 1 } : {}) }
}

// Fork: knight move that gives check with the knight itself, lands attacking an enemy queen; for EVERY legal reply the knight
// survives and can legally take that queen. gain = 9 - (worst reply capture + best enemy capture right after NxQ).
function forkFacts (fen, m) {
  const c = new Chess(fen)
  let mv
  try { mv = c.move({ from: m.from, to: m.to, promotion: m.promotion }) } catch { return { why: 'answer-illegal' } }
  if (mv.piece !== 'n') return { why: 'not-knight-move' }
  if (!c.inCheck()) return { why: 'no-check' }
  const us = mv.color, them = us === 'w' ? 'b' : 'w'
  const k = squaresOf(c, 'k', them)[0]
  if (!knightHits(mv.to, k)) return { why: 'check-not-by-knight' }
  const queens = squaresOf(c, 'q', them).filter(q => knightHits(mv.to, q))
  if (!queens.length) return { why: 'no-queen-attacked' }
  const after = c.fen()
  const replies = c.moves({ verbose: true })
  if (!replies.length) return { why: 'is-mate-not-fork' }
  let firstWhy = null
  for (const q of queens) {
    let floor = Infinity, why = null
    for (const r of replies) {
      if (r.to === mv.to) { why = 'knight-capturable'; break }
      const c2 = new Chess(after); c2.move(r)
      const take = c2.moves({ verbose: true }).find(x => x.from === mv.to && x.to === q && x.captured === 'q')
      if (!take) { why = 'queen-not-capturable'; break }
      const c3 = new Chess(c2.fen()); c3.move(take)
      const best = Math.max(0, ...c3.moves({ verbose: true }).map(capVal))
      floor = Math.min(floor, 9 - capVal(r) - best)
    }
    if (!why) return { san: mv.san, uci: uciOf(mv), f: mv.from, t: mv.to, k, q, g: floor }
    firstWhy ||= why
  }
  return { why: firstWhy }
}

const cands = []
for (const [kind, list] of [['fork', forks], ['mate', mates]]) {
  for (const card of list) {
    const slug = slugOf.get(card.c)
    if (!slug) { drop(card, kind, 'course-missing', 'c=' + card.c); continue }
    if (card.side !== 'w' && card.side !== 'b') { drop(card, kind, 'bad-side'); continue }
    const c = new Chess()
    let bad = null
    for (const s of card.setup) { try { c.move(s, { strict: true }) } catch { bad = s; break } }
    if (bad) { drop(card, kind, 'setup-illegal', bad); continue }
    const fenBefore = fenKey(c), mover = c.turn()
    if (mover === card.side) { drop(card, kind, 'mistake-by-student-colour'); continue }
    let mm
    try { mm = c.move(card.mistake, { strict: true }) } catch { drop(card, kind, 'mistake-illegal', card.mistake); continue }
    if (c.isGameOver()) { drop(card, kind, 'game-over-after-mistake'); continue }
    const fen = fenKey(c)
    let prim
    try { prim = new Chess(fen).move(card.answer) } catch { drop(card, kind, 'answer-illegal', card.answer); continue }
    const legal = c.moves({ verbose: true })
    const accepted = []
    let why = null
    if (kind === 'mate') {
      for (const m of legal) { const f = mateFacts(fen, m); if (f) accepted.push(f) }
      if (!accepted.some(a => a.uci === uciOf(prim))) why = 'not-mate'
    } else {
      const whys = {}
      for (const m of legal.filter(x => x.piece === 'n')) { const f = forkFacts(fen, m); if (f.why) whys[f.uci || uciOf(m)] = f.why; else accepted.push(f) }
      if (!accepted.some(a => a.uci === uciOf(prim))) why = whys[uciOf(prim)] || 'not-fork'
      else if (accepted.find(a => a.uci === uciOf(prim)).g <= 0) why = 'gain-not-positive'
      else for (let i = accepted.length - 1; i >= 0; i--) if (accepted[i].g <= 0) { accepted.splice(i, 1); gainRemoved++ }   // a non-positive floor is no tactic
    }
    if (why) { drop(card, kind, why, card.answer); continue }
    // primary answer first, the rest in a stable order
    accepted.sort((a, b) => (b.uci === uciOf(prim)) - (a.uci === uciOf(prim)) || a.uci.localeCompare(b.uci))
    cands.push({ card, kind, slug, fenBefore, fen, student: card.side, accepted, prim: uciOf(prim), mistakeSan: mm.san })
  }
}
const seen = new Set()
for (const x of cands) { const k = x.card.id; if (seen.has(k)) { drop(x.card, x.kind, 'duplicate-id'); x.dead = true } seen.add(k) }

// ---- engine -------------------------------------------------------------------------------------------------------------
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const jobs = new Map()
for (const x of cands.filter(x => !x.dead)) {
  const j = jobs.get(x.fen) || jobs.set(x.fen, { fen: x.fen, moves: [] }).get(x.fen)
  for (const a of x.accepted) if (!j.moves.includes(a.uci)) j.moves.push(a.uci)
}
await runPool([...jobs.values()], { depth: DEPTH, multipv: MULTIPV, workers: WORKERS, cache, label: 'tactics' })

const lossOf = (rec, uci) => { const l = rec.lines.find(x => x.uci === uci) || rec.extra?.find(x => x.uci === uci); return l ? l.loss : null }
const cards = []
let answersRemoved = 0
for (const x of cands) {
  if (x.dead) continue
  const rec = cache.get(x.fen)
  if (!rec || rec.terminal || !rec.lines.length || rec.depth < DEPTH) { drop(x.card, x.kind, 'engine-missing'); continue }
  const white = x.student === 'w'
  const top = rec.lines[0]
  const v = scoreFor(top, white)
  if (v < MIN_VALUE) { drop(x.card, x.kind, 'engine-value-low', (top.mateW != null ? 'M' + top.mateW : (white ? top.cpW : -top.cpW)) + ' cp for the student'); continue }
  const pl = lossOf(rec, x.prim)
  if (pl == null) { drop(x.card, x.kind, 'engine-answer-missing'); continue }
  if (pl > MAX_LOSS) { drop(x.card, x.kind, 'engine-answer-loss', pl + ' cp'); continue }
  // every other accepted answer must meet the same bar, otherwise it is not accepted
  const acc = x.accepted.filter(a => { const l = lossOf(rec, a.uci); const keep = l != null && l <= MAX_LOSS; if (!keep) answersRemoved++; return keep })
  const sq = acc.map(a => (x.kind === 'fork' ? { f: a.f, t: a.t, k: a.k, q: a.q, g: a.g } : { f: a.f, t: a.t, k: a.k, p: a.p, ...(a.d ? { d: 1 } : {}) }))
  const e = { ...(top.mateW != null ? { mateW: top.mateW } : { cpW: top.cpW }), depth: rec.depth }
  cards.push({
    id: x.card.id, kind: x.kind, slug: x.slug, color: x.student, setup: x.card.setup, mistake: x.mistakeSan,
    answers: acc.map(a => a.san), sq, fenBefore: x.fenBefore, fen: x.fen,
    ...(x.kind === 'fork' ? { gain: sq[0].g } : { piece: sq[0].p }), l: pl, e
  })
}
const order = { fork: 0, mate: 1 }
cards.sort((a, b) => order[a.kind] - order[b.kind] || a.slug.localeCompare(b.slug) || a.id.localeCompare(b.id))

// ---- write --------------------------------------------------------------------------------------------------------------
const out = { v: 1, engine: 'Stockfish 18', depth: DEPTH, minValue: MIN_VALUE, maxLoss: MAX_LOSS, n: cards.length, cards }
writeJson(path.join(OUT, 'tactics.json'), out)
const bytes = fs.statSync(path.join(OUT, 'tactics.json')).size
const by = (list, f) => list.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o }, {})
const reasons = {}
for (const d of drops) { const r = reasons[d.reason] ||= { fork: 0, mate: 0 }; r[d.kind]++ }
const posCount = by(cards, c => c.fen)
const report = {
  rule: `published only if verified with chess.js and Stockfish 18 depth ${DEPTH}: student value >= +${MIN_VALUE} cp (or mate), card answer loses <= ${MAX_LOSS} cp`,
  input: { fork: forks.length, mate: mates.length },
  published: by(cards, c => c.kind),
  dropped: { fork: drops.filter(d => d.kind === 'fork').length, mate: drops.filter(d => d.kind === 'mate').length },
  reasons, extraAnswersRemovedByEngine: answersRemoved, extraAnswersRemovedByGain: gainRemoved,
  extraAcceptedAnswers: cards.reduce((n, c) => n + c.answers.length - 1, 0),
  duplicatePositions: Object.values(posCount).filter(n => n > 1).length,
  bySlug: by(cards, c => c.slug), bytes,
  droppedList: drops
}
writeJson(path.join(SRC, 'tactics-report.json'), report, true)
console.log(JSON.stringify({ input: report.input, published: report.published, dropped: report.dropped, reasons, bytes, duplicatePositions: report.duplicatePositions, extraAccepted: report.extraAcceptedAnswers, answersRemoved }, null, 1))

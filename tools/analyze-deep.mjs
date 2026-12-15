// Deeper second pass over the positions where a wrong evaluation would hurt most (brief §6: 20–22 standard, 24+ critical).
// Selection, read from the built datasets (so run build-courses / build-traps first):
//   --what course:<slug>   every position on the lines of one course (with every stored move)
//   --what traps           before + trigger positions of every trap, and the position after the first punishing move
//   --what missing         every stored move without a loss value (run after other deep passes)
//   --what flagged         positions on main-curriculum lines whose student move loses ≥ 60 cp, whose evaluation is flagged
//                          unstable, or that are the final position of a line
// Usage: node tools/analyze-deep.mjs --what course:fried-liver --depth 22 [--multipv 4] [--workers 8]
import path from 'node:path'
import { Chess, readJson, fenKey, OUT, HEAVY } from './lib/common.mjs'
import { Cache, runPool } from './lib/engine.mjs'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const depth = +arg('depth', 22), multipv = +arg('multipv', 4), workers = +arg('workers', 8), what = arg('what', 'flagged')
const jobs = new Map()
const want = (fen, ucis = []) => { const j = jobs.get(fen) || jobs.set(fen, { fen, moves: [] }).get(fen); for (const u of ucis) if (u && !j.moves.includes(u)) j.moves.push(u) }
const uciOf = m => m.from + m.to + (m.promotion || '')
const man = readJson(path.join(OUT, 'manifest.json'))
const course = slug => readJson(path.join(OUT, 'course', slug + '.json'))

if (what.startsWith('course:')) {
  const c = course(what.slice(7))
  for (const l of c.lines) for (const k of l.keys) { const p = c.pos[k]; want(p.f, Object.values(p.m).filter(e => !e.x).map(e => e.u)) }
} else if (what === 'traps') {
  for (const t of readJson(path.join(OUT, 'traps.json')).traps) {
    const ch = new Chess(t.before.fen + ' 0 1'); const m = ch.move(t.mistake); want(t.before.fen, [uciOf(m)])
    if (t.punish[0]) { try { const p = ch.move(t.punish[0]); want(t.trigger.fen, [uciOf(p)]); want(fenKey(ch)) } catch { want(t.trigger.fen) } } else want(t.trigger.fen)
  }
} else if (what === 'missing') {
  // stored moves (book or popular off-book) that have no loss value: their position was deepened by another pass that did
  // not ask for this move, so the move has to be searched at the position's new depth
  for (const m of man.courses) {
    const c = course(m.slug)
    for (const p of Object.values(c.pos)) { const miss = Object.values(p.m || {}).filter(e => e.l == null && e.u).map(e => e.u); if (miss.length) want(p.f, miss) }
  }
} else {
  for (const m of man.courses.filter(m => m.core)) {
    const c = course(m.slug)
    for (const l of c.lines) {
      l.moves.forEach((san, i) => {
        const p = c.pos[l.keys[i]], e = p.m[san]
        const student = (i % 2 === 0) === (c.color === 'w')
        if ((student && e.l != null && e.l >= 60) || p.u) want(p.f, Object.values(p.m).filter(x => !x.x).map(x => x.u))
      })
      const end = c.pos[l.keys.at(-1)]; if (end && !end.over) want(end.f)
    }
  }
}
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
await runPool([...jobs.values()], { depth, multipv, workers, cache, label: 'deep:' + what })

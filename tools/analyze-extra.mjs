// Engine analysis beyond the course lines:
//   traps  - every position of the researched trap sequences (setup, mistake, punishment, best defence)
//   mined  - positions reached by frequent real-world moves that leave the course lines
//   moves  - restricted searches for frequent off-book moves at positions that are already analysed
// Usage: node tools/analyze-extra.mjs --phase traps|mined|moves [--depth 18] [--workers 8] [--min 40]
import fs from 'node:fs'
import path from 'node:path'
import { Chess, readJson, fenKey, SRC, HEAVY } from './lib/common.mjs'
import { Cache, runPool } from './lib/engine.mjs'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const phase = arg('phase', 'traps'), depth = +arg('depth', 18), multipv = +arg('multipv', 4), workers = +arg('workers', 8), min = +arg('min', 40)
const graph = readJson(path.join(SRC, 'graph.json'))
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const jobs = new Map()
const want = (fen, uci) => { const j = jobs.get(fen) || jobs.set(fen, { fen, moves: [] }).get(fen); if (uci && !j.moves.includes(uci)) j.moves.push(uci) }
const uciOf = m => m.from + m.to + (m.promotion || '')

if (phase === 'traps') {
  const dir = path.join(SRC, 'traps-research')
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) for (const t of readJson(path.join(dir, f))) {
    const ch = new Chess()
    const seq = [...t.setup, t.mistake, ...t.punishment]
    seq.forEach((san, i) => { const fen = fenKey(ch); const m = ch.move(san, { strict: true }); want(fen, uciOf(m)) })
    want(fenKey(ch))
    if (t.best_defense) { const c2 = new Chess(); t.setup.forEach(s => c2.move(s)); const fen = fenKey(c2); try { const m = c2.move(t.best_defense, { strict: true }); want(fen, uciOf(m)); want(fenKey(c2)) } catch { console.log('bad best_defense', t.id) } }
  }
} else if (phase === 'traps2') {
  // for every trap already built: the position after the victim's best defence (with the trap's punishing move
  // searched there too, so we can show why the idea fails), the position after the first punishing move,
  // and before/trigger themselves (so a deeper --depth run refreshes the verdicts)
  for (const t of readJson(path.join(SRC, '../data/traps.json')).traps) {
    want(t.before.fen); want(t.trigger.fen)
    const tu = t.punish[0] && (() => { try { return uciOf(new Chess(t.trigger.fen + ' 0 1').move(t.punish[0])) } catch { return null } })()
    if (tu) { const c = new Chess(t.trigger.fen + ' 0 1'); c.move(t.punish[0]); want(fenKey(c)) }
    if (t.defense) { const c = new Chess(t.before.fen + ' 0 1'); try { c.move(t.defense); const fen = fenKey(c); want(fen); if (t.punish[0]) { try { const m = new Chess(fen + ' 0 1').move(t.punish[0]); want(fen, uciOf(m)) } catch {} } } catch {} }
  }
} else {
  const stats = readJson(path.join(HEAVY, 'stats-raw.json')).nodes
  const club = (n, san) => { let k = 0; for (const sp of Object.values(n.g)) for (const [b, g] of Object.entries(sp)) if (+b >= 1000 && +b < 2000) k += g.moves[san]?.[0] || 0; return k }
  const entries = Object.entries(stats).sort((a, b) => b[1].total - a[1].total)
  for (const [fen, n] of entries) {
    if (n.total < min) continue
    const inGraph = !!graph.positions[fen]
    if (phase === 'mined' && !inGraph) want(fen)          // full analysis of off-book positions
    if (phase === 'moves' || (phase === 'mined' && !inGraph)) {
      const ch = new Chess(fen + ' 0 1')
      for (const san of Object.keys(n.edges)) {
        if (club(n, san) < 20) continue
        try { const m = new Chess(fen + ' 0 1').move(san); if (phase === 'moves' ? cache.get(fen) : true) want(fen, uciOf(m)) } catch {}
      }
    }
  }
}
await runPool([...jobs.values()], { depth, multipv, workers, cache, label: phase })

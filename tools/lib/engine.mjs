// Minimal UCI driver + worker pool + append-only cache for offline Stockfish analysis.
// All scores are stored WHITE-relative (cpW / mateW); never side-to-move relative.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { Chess, HEAVY } from './common.mjs'

export const SF_PATH = process.env.SF || path.join(HEAVY, 'sf18.exe')

export class Engine {
  constructor(file = SF_PATH, { hash = 64 } = {}) {
    this.p = spawn(file, [], { stdio: ['pipe', 'pipe', 'ignore'] })
    this.rl = readline.createInterface({ input: this.p.stdout })
    this.waiters = []
    this.rl.on('line', l => { for (const w of this.waiters) w(l) })
    this.hash = hash
  }
  send(s) { this.p.stdin.write(s + '\n') }
  until(pred, onLine) {
    return new Promise(res => {
      const w = l => { onLine?.(l); if (pred(l)) { this.waiters.splice(this.waiters.indexOf(w), 1); res(l) } }
      this.waiters.push(w)
    })
  }
  async init() {
    let name = ''
    this.send('uci')
    await this.until(l => l === 'uciok', l => { if (l.startsWith('id name ')) name = l.slice(8) })
    this.name = name
    this.send('setoption name Threads value 1')
    this.send('setoption name Hash value ' + this.hash)
    this.send('isready'); await this.until(l => l === 'readyok')
    return this
  }
  // fen: full or 4-field. opts: {depth, multipv, searchmoves:[uci], nodes}
  async analyse(fen, { depth = 20, multipv = 4, searchmoves, nodes } = {}) {
    const full = fen.split(' ').length === 4 ? fen + ' 0 1' : fen
    const white = full.split(' ')[1] === 'w'
    this.send('ucinewgame')
    this.send('setoption name MultiPV value ' + multipv)
    this.send('isready'); await this.until(l => l === 'readyok')
    this.send('position fen ' + full)
    const rows = new Map(), trail = []
    let total = { nodes: 0, time: 0 }
    const t0 = Date.now()
    this.send('go ' + (nodes ? 'nodes ' + nodes : 'depth ' + depth) + (searchmoves?.length ? ' searchmoves ' + searchmoves.join(' ') : ''))
    await this.until(l => l.startsWith('bestmove'), l => {
      if (!l.startsWith('info ') || !l.includes(' pv ') || / (upper|lower)bound /.test(l)) return
      const g = k => { const m = new RegExp(' ' + k + ' (-?\\d+)').exec(l); return m ? +m[1] : null }
      const d = g('depth'), i = g('multipv') || 1
      const cp = / score cp (-?\d+)/.exec(l), mate = / score mate (-?\d+)/.exec(l)
      const pv = l.slice(l.indexOf(' pv ') + 4).trim().split(' ')
      const sign = white ? 1 : -1
      const row = { uci: pv[0], cpW: cp ? sign * +cp[1] : null, mateW: mate ? sign * +mate[1] : null, depth: d, seldepth: g('seldepth'), pv }
      rows.set(i, row)
      total = { nodes: g('nodes') || total.nodes, time: g('time') || total.time }
      if (i === 1) trail.push([d, row.cpW, row.mateW, row.uci])
    })
    const lines = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(x => x[1])
    const minDepth = lines.length ? Math.min(...lines.map(r => r.depth)) : 0
    return { lines, depth: minDepth, nodes: total.nodes, ms: Date.now() - t0, trail: trail.slice(-5) }
  }
  quit() { try { this.send('quit') } catch {} }
}

// mover-relative score in centipawns with mates mapped to a large bounded value (for loss comparisons only)
export const scoreFor = (row, whiteToMove) => {
  const s = row.mateW != null ? Math.sign(row.mateW) * (100000 - Math.abs(row.mateW) * 100) : row.cpW
  return whiteToMove ? s : -s
}
// stable = same first move over the last 3 completed iterations and <=30cp drift (or same mate sign)
export function stability(trail) {
  const t = trail.slice(-3)
  if (t.length < 3) return 'unknown'
  if (new Set(t.map(x => x[3])).size > 1) return 'move-changed'
  if (t.every(x => x[2] != null)) return new Set(t.map(x => Math.sign(x[2]))).size === 1 ? 'stable' : 'eval-swing'
  if (t.some(x => x[2] != null)) return 'eval-swing'
  return Math.max(...t.map(x => x[1])) - Math.min(...t.map(x => x[1])) <= 30 ? 'stable' : 'eval-swing'
}

// Append-only JSONL cache. Key = 4-field FEN. A record is reused when it is at least as deep,
// at least as wide, and covers every requested move.
export class Cache {
  constructor(file) {
    this.file = file; this.map = new Map()
    if (fs.existsSync(file)) for (const l of fs.readFileSync(file, 'utf8').split('\n')) if (l) { const r = JSON.parse(l); this.put(r, false) }
  }
  put(r, write = true) {
    const old = this.map.get(r.fen)
    if (!old || old.terminal || r.terminal) { if (!old || r.depth >= old.depth) this.map.set(r.fen, r) }
    else {
      // several processes may append records for the same position: keep the deeper MultiPV set and
      // carry over any move only the other record searched (loss re-based on the kept best line)
      const [keep, other] = r.depth >= old.depth ? [r, old] : [old, r]
      const white = keep.fen.split(' ')[1] === 'w', best = scoreFor(keep.lines[0], white)
      const have = new Set([...keep.lines, ...(keep.extra || [])].map(x => x.uci))
      const add = [...other.lines, ...(other.extra || [])].filter(x => !have.has(x.uci) && x.depth >= keep.depth - 2)
      this.map.set(r.fen, add.length ? { ...keep, extra: [...(keep.extra || []), ...add.map(x => ({ ...x, loss: Math.max(0, best - scoreFor(x, white)) }))] } : keep)
    }
    if (write) fs.appendFileSync(this.file, JSON.stringify(r) + '\n')
  }
  get(fen) { return this.map.get(fen) }
  covers(fen, depth, multipv, moves = []) {
    const r = this.map.get(fen)
    if (!r) return false
    if (r.terminal) return true
    return r.depth >= depth && r.multipv >= Math.min(multipv, r.legal) && moves.every(u => r.lines.some(x => x.uci === u) || r.extra?.some(x => x.uci === u))
  }
}

// Full analysis record for one position: MultiPV + restricted search for each required move outside MultiPV.
// Add restricted searches for moves missing from an existing (deep enough) record.
export async function augmentPosition(engine, prior, { depth, moves = [] }) {
  const chess = new Chess(prior.fen + ' 0 1'), white = chess.turn() === 'w'
  const legal = chess.moves({ verbose: true }), san = u => legal.find(m => m.from + m.to + (m.promotion || '') === u)?.san
  const best = scoreFor(prior.lines[0], white)
  const rec = { ...prior, extra: [...(prior.extra || [])], date: new Date().toISOString().slice(0, 10) }
  for (const u of moves) {
    if (!san(u) || rec.lines.some(x => x.uci === u) || rec.extra.some(x => x.uci === u)) continue
    const r = await engine.analyse(prior.fen, { depth, multipv: 1, searchmoves: [u] })
    if (!r.lines.length) continue
    const x = r.lines[0]
    if (scoreFor(x, white) > best + 15) rec.stability = 'restricted-search-disagrees'
    rec.extra.push({ uci: x.uci, san: san(x.uci), cpW: x.cpW, mateW: x.mateW, depth: x.depth, loss: Math.max(0, best - scoreFor(x, white)), pv: x.pv.slice(0, 10) })
    rec.nodes += r.nodes; rec.ms += r.ms; rec.depth = Math.min(rec.depth, x.depth)
  }
  return rec
}

export async function analysePosition(engine, fen, { depth, multipv, moves = [] }) {
  const chess = new Chess(fen + ' 0 1')
  const legal = chess.moves({ verbose: true })
  const base = { fen, sf: engine.name, date: new Date().toISOString().slice(0, 10), multipv, legal: legal.length }
  if (!legal.length) return { ...base, terminal: chess.isCheckmate() ? 'checkmate' : 'stalemate', depth: 999, lines: [] }
  const white = chess.turn() === 'w'
  const san = u => legal.find(m => m.from + m.to + (m.promotion || '') === u)?.san
  const main = await engine.analyse(fen, { depth, multipv })
  const best = scoreFor(main.lines[0], white)
  const fmt = r => ({ uci: r.uci, san: san(r.uci), cpW: r.cpW, mateW: r.mateW, depth: r.depth, loss: Math.max(0, best - scoreFor(r, white)), pv: r.pv.slice(0, 10) })
  const rec = { ...base, depth: main.depth, nodes: main.nodes, ms: main.ms, stability: stability(main.trail), trail: main.trail, lines: main.lines.map(fmt) }
  const missing = moves.filter(u => !rec.lines.some(x => x.uci === u) && san(u))
  if (missing.length) {
    rec.extra = []
    for (const u of missing) {
      const r = await engine.analyse(fen, { depth, multipv: 1, searchmoves: [u] })
      if (!r.lines.length) continue
      const f = fmt(r.lines[0])
      // a restricted search may overshoot the unrestricted leader; flag instead of hiding it
      if (scoreFor(r.lines[0], white) > best + 15) rec.stability = 'restricted-search-disagrees'
      rec.extra.push(f); rec.nodes += r.nodes; rec.ms += r.ms
      rec.depth = Math.min(rec.depth, r.depth)
    }
  }
  return rec
}

// Run jobs [{fen, moves}] over a pool of engines, appending to the cache.
export async function runPool(jobs, { depth, multipv, workers, cache, label = '' }) {
  const todo = jobs.filter(j => !cache.covers(j.fen, depth, multipv, j.moves))
  console.log(`${label} ${jobs.length} positions, ${jobs.length - todo.length} cached, ${todo.length} to analyse at depth ${depth} multipv ${multipv} on ${workers} workers`)
  let next = 0, done = 0
  const t0 = Date.now()
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, async () => {
    const e = await new Engine().init()
    while (next < todo.length) {
      const j = todo[next++]
      const prior = cache.get(j.fen)
      const reusable = prior && !prior.terminal && prior.lines.length && prior.lines.every(l => l.depth >= depth) && prior.multipv >= Math.min(multipv, prior.legal)
      cache.put(reusable ? await augmentPosition(e, prior, { depth, moves: j.moves }) : await analysePosition(e, j.fen, { depth, multipv, moves: j.moves }))
      if (++done % 100 === 0) console.log(`${label} ${done}/${todo.length} ${(Date.now() - t0) / 1000 | 0}s`)
    }
    e.quit()
  }))
  console.log(`${label} done ${todo.length} in ${(Date.now() - t0) / 1000 | 0}s`)
}

// Stockfish 18 (lite, single-threaded WASM) in a Web Worker. Lazy, optional, fails soft.
// - Nothing is fetched until engine.load() is called (importing this module is free).
// - All scores returned are WHITE-relative (see scoreToWhite — the one and only place where the sign flips).
// - One search at a time; a new analyse() cancels the running analyse (stop -> bestmove); the cancelled
//   promise resolves with the partial result {cancelled:true}.
// - If the worker cannot start / crashes / WASM is unsupported: status='failed' and every call resolves null.
import { Chess } from '../../vendor/chess.js'

const WORKER_URL = new URL('../../vendor/stockfish/stockfish-18-lite-single.js', import.meta.url).href
const LOAD_TIMEOUT_MS = 20000

/** UCI score is side-to-move relative. Convert to White-relative. turn = 'w' | 'b'. */
export function scoreToWhite(turn, kind, value) {
  const k = turn === 'w' ? 1 : -1
  return kind === 'mate' ? { cpW: null, mateW: value * k } : { cpW: value * k, mateW: null }
}

const fullFen = fen => {
  const p = String(fen).trim().split(/\s+/)
  if (p.length === 4) p.push('0', '1')
  else if (p.length === 5) p.push('1')
  return p.join(' ')
}

/** UCI pv -> SAN list (stops at the first illegal move). */
function pvToSan(fen, ucis) {
  const out = []
  let c
  try { c = new Chess(fen) } catch { return out }
  for (const u of ucis) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
      out.push(m.san)
    } catch { break }
  }
  return out
}

function parseInfo(line) {
  if (!line.startsWith('info ') || / (lowerbound|upperbound)( |$)/.test(line)) return null
  const t = line.split(/\s+/)
  const o = { multipv: 1 }
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case 'depth': o.depth = +t[++i]; break
      case 'multipv': o.multipv = +t[++i]; break
      case 'nodes': o.nodes = +t[++i]; break
      case 'nps': o.nps = +t[++i]; break
      case 'score': o.kind = t[++i]; o.value = +t[++i]; break
      case 'pv': o.pv = t.slice(i + 1); i = t.length; break
    }
  }
  return o.kind && o.pv && o.depth != null ? o : null
}

let worker = null, loadPromise = null, queue = [], cur = null
let opts = {}   // option name -> {min,max} parsed from the uci handshake

function setStatus(s, err) {
  engine.status = s
  engine.available = s === 'ready'
  if (err !== undefined) engine.error = err
  try { engine.onStatus && engine.onStatus(s) } catch { /* UI callback must not break the engine */ }
}

function failAll(why) {
  const jobs = [cur, ...queue].filter(Boolean)
  cur = null; queue = []
  for (const j of jobs) { clearTimeout(j.timer); j.resolve(null) }
  if (worker) { try { worker.terminate() } catch {} worker = null }
  setStatus('failed', String(why))
}

function post(cmd) { try { worker.postMessage(cmd) } catch (e) { failAll(e) } }

function startJob(job) {
  cur = job
  const g = job.go
  job.timer = setTimeout(() => post('stop'), (job.ms || 0) + (g.depth && !job.ms ? 60000 : 15000))
  post(`setoption name MultiPV value ${job.multipv}`)
  for (const s of job.setup || []) post(s)
  post(`position fen ${job.fen}`)
  post(g.cmd)
}

function pump() {
  if (cur || engine.status !== 'ready') return
  while (queue.length) {
    const j = queue.shift()
    if (j.cancelled) { j.finish(); continue }
    startJob(j); return
  }
}

function onLine(line) {
  if (typeof line !== 'string') return
  if (line.startsWith('info ')) {
    const j = cur
    if (!j || j.kind !== 'analyse') return
    const i = parseInfo(line)
    if (!i) return
    if (i.nps) j.nps = i.nps
    if (i.nodes) j.nodes = i.nodes
    j.rows.set(i.multipv, i)
    j.depth = Math.max(j.depth, i.depth)
    if (j.onInfo) { try { j.onInfo(j.snapshot()) } catch {} }
  } else if (line.startsWith('bestmove')) {
    const j = cur
    if (!j) return
    clearTimeout(j.timer)
    cur = null
    j.best = line.split(/\s+/)[1]
    j.finish()
    pump()
  }
}

function makeJob(kind, fen, extra) {
  const f = fullFen(fen)
  const job = { kind, fen: f, turn: f.split(' ')[1], rows: new Map(), depth: 0, nps: 0, nodes: 0, cancelled: false, ...extra }
  job.snapshot = () => {
    const lines = [...job.rows.values()].sort((a, b) => a.multipv - b.multipv).map(r => {
      const s = scoreToWhite(job.turn, r.kind, r.value)
      const pv = pvToSan(job.fen, r.pv)
      return { san: pv[0] ?? null, uci: r.pv[0], cpW: s.cpW, mateW: s.mateW, pv }
    }).filter(l => l.san)
    return { depth: job.depth, nps: job.nps, nodes: job.nodes, lines }
  }
  const p = new Promise(res => { job.resolve = res })
  job.finish = () => {
    if (job.kind === 'analyse') {
      const r = job.snapshot(); if (job.cancelled) r.cancelled = true
      job.resolve(r)
    } else {
      const u = job.best
      if (!u || u === '(none)' || job.cancelled) return job.resolve(null)
      const san = pvToSan(job.fen, [u])[0]
      job.resolve(san ? { san, uci: u } : null)
    }
  }
  return { job, p }
}

async function submit(job, p) {
  if (!(await engine.load())) return null
  if (job.kind === 'analyse') {
    // a new analysis supersedes the running and the waiting ones
    for (const q of queue) if (q.kind === 'analyse') q.cancelled = true
    if (cur && cur.kind === 'analyse' && !cur.cancelled) { cur.cancelled = true; post('stop') }
  }
  queue.push(job)
  pump()
  return p
}

export const engine = {
  available: false,
  status: 'idle',
  error: null,
  onStatus: null,
  workerUrl: WORKER_URL,   // test hook: point to a missing file to simulate a failure
  elo: null,               // {min,max} when this build supports UCI_LimitStrength/UCI_Elo
  nps: 0,

  load() {
    if (loadPromise) return loadPromise
    setStatus('loading', null)
    loadPromise = new Promise(resolve => {
      let done = false
      const end = ok => { if (done) return; done = true; clearTimeout(t); resolve(ok) }
      const t = setTimeout(() => { failAll('timeout: engine did not become ready in 20 s'); end(false) }, LOAD_TIMEOUT_MS)
      try {
        if (typeof Worker === 'undefined' || typeof WebAssembly !== 'object') throw new Error('Worker/WebAssembly unsupported')
        worker = new Worker(engine.workerUrl)
      } catch (e) { failAll(e.message || e); return end(false) }
      let stage = 'uci'
      worker.onerror = e => { e.preventDefault?.(); failAll(e.message || 'worker error'); end(false) }
      worker.onmessageerror = () => { failAll('worker message error'); end(false) }
      worker.onmessage = ev => {
        const line = typeof ev.data === 'string' ? ev.data : ev.data?.data ?? ''
        if (stage === 'uci') {
          const m = /^option name (.+?) type (\w+)(?: default \S+)?(?: min (-?\d+) max (-?\d+))?/.exec(line)
          if (m) opts[m[1]] = { type: m[2], min: m[3] != null ? +m[3] : null, max: m[4] != null ? +m[4] : null }
          if (line === 'uciok') { stage = 'ready'; post('isready') }
        } else if (stage === 'ready') {
          if (line === 'readyok') {
            stage = 'run'
            engine.elo = opts.UCI_Elo && opts.UCI_LimitStrength ? { min: opts.UCI_Elo.min, max: opts.UCI_Elo.max } : null
            worker.onmessage = e2 => onLine(typeof e2.data === 'string' ? e2.data : '')
            setStatus('ready', null)
            end(true); pump()
          }
        }
      }
      worker.onerror = e => { e.preventDefault?.(); failAll(e.message || 'worker error'); end(false) }
      post('uci')
    }).catch(() => false)
    return loadPromise
  },

  /** -> {depth, nps, nodes, lines:[{san,uci,cpW,mateW,pv}], cancelled?} | null. Optional {onInfo(partial)} streams per depth. */
  async analyse(fen, { depth = 14, multipv = 3, ms, onInfo } = {}) {
    if (engine.status === 'failed') return null
    const go = { cmd: ms ? `go movetime ${ms}` : `go depth ${depth}`, depth }
    const { job, p } = makeJob('analyse', fen, { multipv, ms, go, onInfo })
    const r = await submit(job, p)
    if (r && r.nps) engine.nps = r.nps
    return r
  },

  /** skill 0-20 (Skill Level). Optional elo -> UCI_LimitStrength/UCI_Elo when supported. -> {san, uci} | null */
  async play(fen, { skill = 20, ms = 600, depth, elo } = {}) {
    if (engine.status === 'failed') return null
    const setup = [`setoption name Skill Level value ${Math.max(0, Math.min(20, Math.round(skill)))}`]
    if (opts.UCI_LimitStrength) {
      if (elo && opts.UCI_Elo) {
        const e = Math.max(opts.UCI_Elo.min ?? 1320, Math.min(opts.UCI_Elo.max ?? 3190, Math.round(elo)))
        setup.push('setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${e}`)
      } else setup.push('setoption name UCI_LimitStrength value false')
    }
    const go = { cmd: depth ? `go depth ${depth}` : `go movetime ${ms}` }
    const { job, p } = makeJob('play', fen, { multipv: 1, ms: depth ? 0 : ms, go, setup })
    return submit(job, p)
  },

  /** Cancel the running search and drop everything waiting. */
  stop() {
    for (const q of queue) q.cancelled = true
    if (cur && !cur.cancelled) { cur.cancelled = true; post('stop') }
  },

  quit() {
    const jobs = [cur, ...queue].filter(Boolean); cur = null; queue = []
    for (const j of jobs) { clearTimeout(j.timer); j.resolve(null) }
    if (worker) { try { worker.postMessage('quit') } catch {} try { worker.terminate() } catch {} worker = null }
    loadPromise = null; opts = {}
    setStatus('idle', null)
  },
}

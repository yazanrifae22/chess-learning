// Independent engine-data QA.  Run: node tools/tests/data-engine.mjs [--sample 40] [--seed 1] [--no-sf]
// Re-analyses a seeded sample of stored positions with native Stockfish 18 and compares (White-relative).
import { Chess, Reporter, loadAll, full, num, pseudo, rng, shuffle } from './_qa.mjs'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const SAMPLE = +arg('sample', 40), SEED = +arg('seed', 1), NO_SF = process.argv.includes('--no-sf')
const SF = process.env.SF || path.resolve(import.meta.dirname, '..', '..', '..', 'build-claude', 'sf18.exe')
const MAX_DEPTH = +arg('maxdepth', 22)

const R = new Reporter('data-engine')
const { manifest, courses, traps } = loadAll()
const slugs = Object.keys(courses)

// ------------------------------------------------------------ metadata
const eng = manifest.engine
R.check('engine metadata', !!eng && /stockfish/i.test(eng.name || '') && eng.perspective === 'white' && eng.depthHistogram && typeof eng.depthHistogram === 'object', `manifest.engine invalid: ${JSON.stringify(eng)}`)
R.check('engine metadata', !eng || (eng.threads >= 1 && eng.hashMb > 0 && eng.multipv >= 1), 'engine threads/hashMb/multipv missing')

const hist = {}, allPos = new Map() // id -> {slug,p}
let badDepth = 0, noEval = 0
for (const s of slugs) for (const [id, p] of Object.entries(courses[s].pos)) {
  if (!allPos.has(id)) allPos.set(id, { slug: s, p })
  if (p.e) {
    const ok = Array.isArray(p.e) && p.e.length === 3 && Number.isInteger(p.e[2]) && p.e[2] > 0
    R.check('every pos.e has an integer depth', ok, `${s}/${id}: e=${JSON.stringify(p.e)}`)
    if (ok) hist[p.e[2]] = (hist[p.e[2]] || 0) + 1
  } else if (!p.over) noEval++
}
// histogram over UNIQUE positions
const uniq = {}; for (const { p } of allPos.values()) if (p.e && Number.isInteger(p.e[2])) uniq[p.e[2]] = (uniq[p.e[2]] || 0) + 1
R.note(`depth histogram (unique analysed positions): ${JSON.stringify(uniq)}  | manifest.engine.depthHistogram: ${JSON.stringify(eng?.depthHistogram)}`)
const mh = Object.values(eng?.depthHistogram || {}).reduce((a, b) => a + b, 0), uh = Object.values(uniq).reduce((a, b) => a + b, 0)
if (mh !== uh) R.warn('histogram-vs-files', `manifest depthHistogram total ${mh} != unique positions with e in course files ${uh} (manifest may predate the latest analysis)`)

// ------------------------------------------------------------ mandatory / verified lines
const mandPos = new Map(), lowDepth = [], unanalysedStudent = [], lossRows = [], unstable = new Map()
let mandLines = 0, verLines = 0
for (const s of slugs) {
  const c = courses[s]
  for (const l of c.lines) {
    if (l.status === 'verified') verLines++
    if (l.mandatory) mandLines++
    for (let i = 0; i <= l.moves.length; i++) {
      const p = c.pos[l.keys[i]]; if (!p) continue
      if (l.mandatory) {
        mandPos.set(l.keys[i], { slug: s, p })
        if (!p.over && !(p.e && p.e[2] >= 18)) lowDepth.push(`${s}/${l.id} ply ${i}: e=${JSON.stringify(p.e)}`)
        if (p.u) unstable.set(l.keys[i], { slug: s, id: l.keys[i], u: p.u, e: p.e, f: p.f })
      }
      if (i < l.moves.length && (i % 2 === 0) === (c.color === 'w')) {
        const m = p.m?.[l.moves[i]]
        if (l.status === 'verified') { if (!m || m.l == null) unanalysedStudent.push(`${s}/${l.id} ply ${i} ${l.moves[i]}`) }
        if (l.mandatory && m && m.l != null && m.l > 50) lossRows.push({ s, line: l.id, ply: i, san: l.moves[i], l: m.l, g: m.g })
      }
    }
  }
}
R.check('MANDATORY-line positions all have depth >= 18', lowDepth.length === 0, `${lowDepth.length} positions: ${lowDepth.slice(0, 5).join(' | ')}`)
R.check('verified lines: every student move was analysed (l != null)', unanalysedStudent.length === 0, `${unanalysedStudent.length}: ${unanalysedStudent.slice(0, 5).join(' | ')}`)
const dedup = new Map(); for (const r of lossRows) { const k = r.s + r.san + r.ply + r.l; if (!dedup.has(k)) dedup.set(k, r) }
const rows = [...dedup.values()].sort((a, b) => b.l - a.l)
R.check('mandatory student moves lose <= 100 cp', !rows.some(r => r.l > 100), `${rows.filter(r => r.l > 100).length} moves, e.g. ` + rows.filter(r => r.l > 100).slice(0, 5).map(r => `${r.s}/${r.line} ply ${r.ply} ${r.san} -${r.l}`).join(' | '))
for (const r of rows.slice(0, 30)) R.warn('mandatory-move-loss>50', `${r.s}/${r.line} ply ${r.ply} ${r.san}: -${r.l} cp (${r.g})`)
R.note(`mandatory lines=${mandLines}, verified lines=${verLines}, mandatory positions=${mandPos.size}; student moves with loss>50: ${rows.length} (top 30 in warnings)`)
const unst = [...unstable.values()].sort((a, b) => Math.abs(pseudo(b.e?.[0], b.e?.[1]) ?? 0) - Math.abs(pseudo(a.e?.[0], a.e?.[1]) ?? 0))
R.note(`unstable (u flag) positions on mandatory lines: ${unst.length}; 20 most critical (re-analyse deeper):`)
for (const u of unst.slice(0, 20)) R.note(`   ${u.slug} ${u.id} u=${u.u} e=${JSON.stringify(u.e)} ${u.f}`)
R.info.unstable = unst.slice(0, 20)
R.note(`positions not analysed yet (no e, not terminal): ${noEval}`)
R.note('stale analysis: per-record engine name/build is not in the served data; only manifest.engine.name is available -> not checkable per record')

// ------------------------------------------------------------ Stockfish spot-check
class UCI {
  constructor() {
    this.p = spawn(SF, [], { stdio: ['pipe', 'pipe', 'ignore'] })
    this.rl = readline.createInterface({ input: this.p.stdout }); this.ws = []
    this.rl.on('line', l => { for (const w of [...this.ws]) w(l) })
  }
  send(s) { this.p.stdin.write(s + '\n') }
  until(pred, ms = 180000, on) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('timeout')), ms)
      const w = l => { on?.(l); if (pred(l)) { clearTimeout(t); this.ws.splice(this.ws.indexOf(w), 1); res(l) } }
      this.ws.push(w)
    })
  }
  async init() {
    this.send('uci'); await this.until(l => l === 'uciok', 20000, l => { if (l.startsWith('id name ')) this.name = l.slice(8) })
    this.send('setoption name Threads value 1'); this.send('setoption name Hash value 64'); this.send('setoption name MultiPV value 1')
    this.send('isready'); await this.until(l => l === 'readyok', 20000); return this
  }
  async go(fen, depth) {
    this.send('ucinewgame'); this.send('isready'); await this.until(l => l === 'readyok', 20000)
    this.send('position fen ' + full(fen)); let last = null
    this.send('go depth ' + depth)
    await this.until(l => l.startsWith('bestmove'), 300000, l => {
      if (!l.startsWith('info ') || !l.includes(' score ') || / (upper|lower)bound/.test(l)) return
      const d = /depth (\d+)/.exec(l), cp = / score cp (-?\d+)/.exec(l), mt = / score mate (-?\d+)/.exec(l)
      if (d) last = { depth: +d[1], cp: cp ? +cp[1] : null, mate: mt ? +mt[1] : null }
    })
    if (!last) return null
    const sign = full(fen).split(' ')[1] === 'w' ? 1 : -1
    return { depth: last.depth, cpW: last.cp != null ? sign * last.cp : null, mateW: last.mate != null ? sign * last.mate : null }
  }
  quit() { try { this.send('quit') } catch { } }
}

function compare(st, fr) {
  const [sc, sm] = st
  if (sm != null) { // stored mate
    if (fr.mateW != null) return Math.sign(fr.mateW) === Math.sign(sm) ? [true, 'same mate sign'] : [false, 'mate sign differs']
    return fr.cpW != null && Math.sign(fr.cpW) === Math.sign(sm) && Math.abs(fr.cpW) >= 400 ? [true, 'fresh cp >=400 same side'] : [false, 'stored mate, fresh not mate']
  }
  if (fr.mateW != null) return Math.sign(fr.mateW) === Math.sign(sc) && Math.abs(sc) >= 400 ? [true, 'fresh mate, stored >=400 same side'] : [false, 'fresh mate, stored cp small/opposite']
  const d = Math.abs(sc - fr.cpW)
  if (d <= 60) return [true, `diff ${d}`]
  if (Math.abs(sc) >= 400 && Math.abs(fr.cpW) >= 400 && Math.sign(sc) === Math.sign(fr.cpW)) return [true, 'both >=400 same sign']
  return [false, `diff ${d}`]
}

let spot = null
if (!NO_SF && fs.existsSync(SF)) {
  const rand = rng(SEED)
  const nM = Math.round(SAMPLE * 0.5), nT = Math.round(SAMPLE * 0.25), nO = SAMPLE - nM - nT
  const ok = x => x.e && !x.over && (x.e[0] != null || x.e[1] != null) && Number.isInteger(x.e[2])
  const pick = (arr, n) => shuffle(arr, rand).slice(0, n)
  const seen = new Set(), items = []
  const add = (src, f, e, tag, id) => { const k = f; if (seen.has(k)) return false; seen.add(k); items.push({ src, f, e, tag, id }); return true }
  const mandArr = [...mandPos.entries()].filter(([, v]) => ok(v.p)).map(([id, v]) => ({ id, f: v.p.f, e: v.p.e, tag: v.slug }))
  const trapArr = []
  for (const t of traps?.traps || []) { if (t.ev?.before && t.ev.before[2]) trapArr.push({ id: t.id + ':before', f: t.before.fen, e: t.ev.before, tag: t.id }); if (t.ev?.mistake && t.ev.mistake[2]) trapArr.push({ id: t.id + ':trigger', f: t.trigger.fen, e: t.ev.mistake, tag: t.id }) }
  const offArr = [...allPos.entries()].filter(([, v]) => v.p.x && ok(v.p)).map(([id, v]) => ({ id, f: v.p.f, e: v.p.e, tag: v.slug }))
  const anyArr = [...allPos.entries()].filter(([, v]) => ok(v.p)).map(([id, v]) => ({ id, f: v.p.f, e: v.p.e, tag: v.slug }))
  let cnt = { mandatory: 0, trap: 0, offbook: 0, other: 0 }
  for (const x of pick(mandArr, nM)) if (add('mandatory', x.f, x.e, x.tag, x.id)) cnt.mandatory++
  for (const x of pick(trapArr, nT)) if (add('trap', x.f, x.e, x.tag, x.id)) cnt.trap++
  for (const x of pick(offArr, nO)) if (add('offbook', x.f, x.e, x.tag, x.id)) cnt.offbook++
  for (const x of shuffle(anyArr, rand)) { if (items.length >= SAMPLE) break; if (add('other', x.f, x.e, x.tag, x.id)) cnt.other++ }
  R.note(`spot-check sample: ${items.length} positions ${JSON.stringify(cnt)} seed=${SEED}`)
  const eng2 = await Promise.all([new UCI().init(), new UCI().init()])
  const sfName = eng2[0].name
  R.check('local Stockfish is the pinned engine', !eng || sfName.toLowerCase().includes((eng.name || '').toLowerCase().replace(/^stockfish\s*/, 'stockfish ')) || /stockfish 18/i.test(sfName) === /18/.test(eng.name), `local "${sfName}" vs manifest "${eng?.name}"`)
  const results = []
  let idx = 0
  await Promise.all(eng2.map(async u => {
    while (idx < items.length) {
      const it = items[idx++]
      const depth = Math.min(it.e[2], MAX_DEPTH)
      try {
        const fr = await u.go(it.f, depth)
        const [pass, why] = fr ? compare([it.e[0], it.e[1]], fr) : [false, 'no score']
        results.push({ ...it, depth, fresh: fr, pass, why })
      } catch (e) { results.push({ ...it, depth, fresh: null, pass: false, why: String(e), err: true }) }
    }
  }))
  eng2.forEach(u => u.quit())
  const bad = results.filter(r => !r.pass)
  const fmt = r => `${r.src} ${r.tag}/${r.id} d${r.depth} stored=${r.e[1] != null ? '#' + r.e[1] : r.e[0]} fresh=${r.fresh ? (r.fresh.mateW != null ? '#' + r.fresh.mateW : r.fresh.cpW) : 'n/a'} (${r.why}) ${r.f}`
  for (const r of results) R.check('stockfish spot-check: same score (<=60cp / mate sign / both>=400)', r.pass, fmt(r))
  const rate = bad.length / Math.max(1, results.length)
  R.check('stockfish spot-check: mismatch rate <= 10%', rate <= 0.10, `${bad.length}/${results.length} mismatches (${(rate * 100).toFixed(0)}%)`)
  for (const r of bad) R.warn('spot-check-mismatch', fmt(r))
  const diffs = results.filter(r => r.fresh && r.fresh.cpW != null && r.e[0] != null).map(r => Math.abs(r.e[0] - r.fresh.cpW)).sort((a, b) => a - b)
  R.note(`spot-check: ${results.length - bad.length}/${results.length} agree; median |diff| ${diffs[Math.floor(diffs.length / 2)] ?? 'n/a'} cp, max ${diffs[diffs.length - 1] ?? 'n/a'} cp (cp-vs-cp pairs: ${diffs.length})`)
  spot = results.map(r => ({ src: r.src, id: r.id, f: r.f, depth: r.depth, stored: r.e, fresh: r.fresh, pass: r.pass, why: r.why }))
} else R.note(NO_SF ? 'spot-check skipped (--no-sf)' : `Stockfish not found at ${SF}: spot-check skipped`)

R.print()
R.write('data-engine.json', { depthHistogram: uniq, spot })
process.exit(R.failed ? 1 : 0)

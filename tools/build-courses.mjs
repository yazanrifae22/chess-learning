// Assemble the served datasets: data/manifest.json, data/course/<slug>.json, data/stats/<slug>.json
// from the legacy lessons, the position graph, the Stockfish cache and the Lichess statistics.
// Missing evidence is written as null — never estimated.
import fs from 'node:fs'
import path from 'node:path'
import { Chess, loadLegacyCourses, readJson, writeJson, fenKey, posId, lineId, SYLLABUS, EXTRAS, SLUGS, SRC, OUT, HEAVY } from './lib/common.mjs'
import { scoreFor, Cache } from './lib/engine.mjs'

export const TAG = { BEST: 'best', OK: 'ok', INACC: 'inacc', MISTAKE: 'mistake', BLUNDER: 'blunder' }
export const tagOf = (loss, isFirst) => loss == null ? null : isFirst || loss <= 10 ? TAG.BEST : loss <= 50 ? TAG.OK : loss <= 100 ? TAG.INACC : loss <= 250 ? TAG.MISTAKE : TAG.BLUNDER
const BANDS = [1000, 1200, 1400, 1600, 1800, 2000]
const MIN_STD_DEPTH = 18

const courses = loadLegacyCourses()
const graph = readJson(path.join(SRC, 'graph.json'))
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const statsFile = path.join(HEAVY, 'stats-raw.json')
const stats = fs.existsSync(statsFile) ? readJson(statsFile) : { meta: null, nodes: {} }
const curatedDir = path.join(SRC, 'curated')
const curated = slug => { const f = path.join(curatedDir, slug + '.json'); return fs.existsSync(f) ? readJson(f) : {} }
const trapsFile = path.join(OUT, 'traps.json')
const traps = fs.existsSync(trapsFile) ? readJson(trapsFile).traps : []

const pvSan = (fen, pv, n = 6) => { const ch = new Chess(fen + ' 0 1'), out = []; for (const u of pv.slice(0, n)) { try { out.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san) } catch { break } } return out }
const engineOf = (fen, uci) => { const r = cache.get(fen); if (!r || r.terminal) return null; return r.lines.find(x => x.uci === uci) || r.extra?.find(x => x.uci === uci) || null }
// combined (all speeds) per-band move counts at a position; null when the sample is too small
function bandStats(fen) {
  const n = stats.nodes[fen]; if (!n) return null
  const out = {}
  for (const sp of Object.keys(n.g)) for (const [b, g] of Object.entries(n.g[sp])) {
    if (!BANDS.includes(+b)) continue
    const o = out[b] ??= { n: 0, m: {} }
    o.n += g.n
    for (const [san, r] of Object.entries(g.moves)) { const x = o.m[san] ??= [0, 0, 0, 0]; for (let i = 0; i < 4; i++) x[i] += r[i] }
  }
  return out
}
const clubShare = (bs, san) => { // 1000-1999 pooled share of a move; null if < 30 games
  if (!bs) return null
  let n = 0, k = 0
  for (const b of [1000, 1200, 1400, 1600, 1800]) if (bs[b]) { n += bs[b].n; k += bs[b].m[san]?.[0] || 0 }
  return n >= 30 ? [k, n] : null
}

const manifest = { version: null, built: new Date().toISOString().slice(0, 10), engine: null, stats: stats.meta, bands: BANDS, courses: [] }
const depthHist = {}
let totalIssues = 0
fs.mkdirSync(path.join(OUT, 'course'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'stats'), { recursive: true })

courses.forEach((c, ci) => {
  const slug = SLUGS[ci], cur = curated(slug), student = c.black ? 'b' : 'w'
  const pos = {}, statOut = {}
  const addPos = (fen, mined) => {
    const id = posId(fen); if (pos[id]) return pos[id]
    const rec = cache.get(fen), p = pos[id] = { f: fen, e: null, m: {} }
    if (mined) p.x = 1
    if (rec?.terminal) p.over = rec.terminal
    else if (rec) {
      const l0 = rec.lines[0]
      p.e = [l0.cpW, l0.mateW, rec.depth]
      if (rec.stability && rec.stability !== 'stable') p.u = rec.stability
      p.b = rec.lines.slice(0, 3).map(l => ({ s: l.san, c: l.cpW, q: l.mateW, pv: pvSan(fen, l.pv) }))
      depthHist[rec.depth] = (depthHist[rec.depth] || 0) + 1
    }
    return p
  }
  const edge = (fen, san, e, role, extra = {}) => {
    const p = addPos(fen), first = cache.get(fen)?.lines?.[0]?.uci === e.uci
    // Value after the move: the resulting position's own search when it exists (one ply deeper than the parent's line for
    // that move, and the same number the trap verifier uses); the parent's line otherwise. The engine's first move keeps
    // the parent's value so that "best move" always has loss 0.
    let en = engineOf(fen, e.uci)
    if (!first) {
      const par = cache.get(fen), kid = e.to ? cache.get(e.to) : null
      if (par && !par.terminal && kid && !kid.terminal && kid.depth >= par.depth - 1) {
        const white = fen.split(' ')[1] === 'w', k0 = kid.lines[0]
        const best = scoreFor(par.lines[0], white), val = scoreFor(k0, white)
        en = { loss: Math.max(0, best - val), cpW: k0.cpW, mateW: k0.mateW }
      }
    }
    p.m[san] ??= { u: e.uci, t: e.to ? posId(e.to) : null, r: role, l: en ? Math.round(en.loss) : null, c: en?.cpW ?? null, q: en?.mateW ?? null, g: en ? tagOf(en.loss, first) : null, ...extra }
    return p.m[san]
  }
  // 1) course lines
  const lines = c.lines.map((l, li) => {
    const ch = new Chess(), keys = [], issues = [], opp = []
    let unverified = false
    l.moves.forEach((san, p) => {
      const fen = fenKey(ch), g = graph.positions[fen], isStudent = (ch.turn() === student)
      keys.push(posId(fen))
      const e = edge(fen, san, g.moves[san], isStudent ? 's' : 'o')
      e.n = (e.n || 0) + 1
      const rec = cache.get(fen)
      if (!rec || (!rec.terminal && rec.depth < MIN_STD_DEPTH) || e.l == null) unverified = true
      else if (isStudent && e.l > 100) issues.push({ ply: p, san, loss: e.l, better: rec.lines[0].san, betterCp: rec.lines[0].cpW, betterMate: rec.lines[0].mateW, cp: e.c, mate: e.q })
      else if (!isStudent && e.l >= 100) opp.push({ ply: p, san, loss: e.l })
      ch.move(san)
    })
    const endFen = fenKey(ch), end = addPos(endFen)
    keys.push(posId(endFen))
    let endForStudent = null
    if (end.e) { const [cp, mate] = end.e; endForStudent = (mate != null ? Math.sign(mate) * 10000 : cp) * (student === 'w' ? 1 : -1) }
    else if (end.over === 'checkmate') endForStudent = ch.turn() === student ? -10000 : 10000
    else unverified = true
    if (endForStudent != null && endForStudent <= -150) issues.push({ ply: l.moves.length, san: null, endCp: endForStudent, note: 'final position is clearly worse for the student' })
    let point = l.point ?? (ci ? l.fork : ['Traxler', 'Ponziani-Steinitz'].includes(l.group) ? 8 : 10)
    if (point % 2 !== (c.black ? 1 : 0)) point++
    if (point >= l.moves.length) point -= 2
    const id = lineId(l.moves), fix = cur.lines?.[id] || {}
    const status = unverified ? 'unverified' : issues.length ? 'review' : 'verified'
    totalIssues += issues.length
    return {
      id, legacy: ci + '-' + li, name: fix.name || l.name, group: l.group || null, moves: l.moves, keys, point,
      hint: fix.hint ?? l.hint ?? null, story: fix.story ?? l.story ?? null, plan: fix.plan ?? l.plan ?? null, notes: l.notes || null, warning: l.warning || null,
      reasons: fix.reasons || null, // curated, position-specific explanations only; legacy templated text is NOT carried over
      src: l.sample ? { k: 'pgn', label: l.source, n: l.sample, prefix: l.depth, eco: l.eco } : l.source ? { k: 'ref', label: l.source, prefix: l.refLength, eco: l.eco } : { k: 'legacy' },
      cls: opp.length ? 'mistake-example' : l.sample ? 'real-game' : l.source && l.refLength >= l.moves.length ? 'theory' : l.source ? 'theory+continuation' : 'legacy',
      status, mandatory: SYLLABUS.includes(ci) && status === 'verified', issues: issues.length ? issues : undefined, opp: opp.length ? opp : undefined,
      endCp: endForStudent,
    }
  })
  // 2) frequent real-world moves that are not in the course (both sides) + the position after an opponent's one
  const coursePositions = Object.values(pos).map(p => p.f)
  for (const fen of coursePositions) {
    const sn = stats.nodes[fen]; if (!sn) continue
    const bs = bandStats(fen), p = pos[posId(fen)], ch = new Chess(fen + ' 0 1'), isStudent = ch.turn() === student
    for (const [san, to] of Object.entries(sn.edges)) {
      if (p.m[san]) continue
      const share = clubShare(bs, san); if (!share || share[0] < 20) continue
      let mv; try { mv = new Chess(fen + ' 0 1').move(san) } catch { continue }
      const uci = mv.from + mv.to + (mv.promotion || '')
      const hasChild = !isStudent && cache.get(to) // opponent's off-book move: keep the resulting position so the student can answer it
      const e = edge(fen, san, { uci, to: hasChild ? to : null }, isStudent ? 's' : 'o', { x: 1 })
      if (hasChild) addPos(to, true)
    }
  }
  // 2b) link every move whose resulting position happens to be stored (transpositions of off-book moves)
  for (const p of Object.values(pos)) for (const [san, e] of Object.entries(p.m)) {
    if (e.t) continue
    try { const ch = new Chess(p.f + ' 0 1'); ch.move(san); const id = posId(fenKey(ch)); if (pos[id]) e.t = id } catch {}
  }
  // 3) statistics for every stored position with a usable sample
  for (const p of Object.values(pos)) {
    const bs = bandStats(p.f); if (!bs) continue
    const o = {}
    for (const b of BANDS) if (bs[b] && bs[b].n >= 20) o[b] = [bs[b].n, Object.entries(bs[b].m).sort((x, y) => y[1][0] - x[1][0]).slice(0, 8).map(([san, r]) => [san, ...r])]
    if (Object.keys(o).length) statOut[posId(p.f)] = o
  }
  // 3b) traps whose sequence passes through a line's final position ("what can happen right after the line ends")
  for (const t of traps) {
    if (t.course !== slug) continue
    const ch = new Chess(), path_ = new Set()
    try { for (const san of t.setup) { ch.move(san); path_.add(posId(fenKey(ch))) } } catch { continue }
    for (const l of lines) if (path_.has(l.keys[l.keys.length - 1]) && !pos[t.before.id]?.tb?.includes(t.id)) (l.after ??= []).push(t.id)
  }
  // 4) trap links
  for (const t of traps) { const id = t.trigger?.id; if (id && pos[id]) (pos[id].tr ??= []).push(t.id); const b = t.before?.id; if (b && pos[b]) (pos[b].tb ??= []).push(t.id) }
  const notes = cur.positions || {}
  for (const [id, n] of Object.entries(notes)) if (pos[id]) pos[id].note = n
  const course = { slug, name: c.name, en: c.en, color: student, core: SYLLABUS.includes(ci), cue: c.cue, warning: c.warning || null,
    rating: [+String(c.rating)[0], +String(c.rating)[1]], lines, pos, ends: cur.ends || {} }
  const endsFile = path.join(SRC, 'ends', slug + '.json'); if (fs.existsSync(endsFile)) course.ends = readJson(endsFile)
  const file = path.join(OUT, 'course', slug + '.json')
  writeJson(file, course); writeJson(path.join(OUT, 'stats', slug + '.json'), statOut)
  const st = k => lines.filter(l => l.status === k).length
  manifest.courses.push({ slug, name: c.name, en: c.en, color: student, core: SYLLABUS.includes(ci), order: (SYLLABUS.includes(ci) ? SYLLABUS.indexOf(ci) : 10 + EXTRAS.indexOf(ci)),
    legacy: ci, cue: c.cue, rating: course.rating, lines: lines.length, verified: st('verified'), review: st('review'), unverified: st('unverified'),
    positions: Object.keys(pos).length, groups: [...new Set(lines.map(l => l.group).filter(Boolean))], first: [...new Set(lines.map(l => l.moves[0]))],
    traps: traps.filter(t => t.course === slug).length, bytes: fs.statSync(file).size, statBytes: fs.statSync(path.join(OUT, 'stats', slug + '.json')).size })
})
manifest.courses.sort((a, b) => a.order - b.order)
manifest.engine = { name: 'Stockfish 18', build: 'official sf_18 windows-x86-64-avx2', threads: 1, hashMb: 64, multipv: 4, depthHistogram: depthHist, perspective: 'white' }
manifest.traps = { count: traps.length }
manifest.version = manifest.built.replace(/-/g, '.') + '-' + (process.env.DATA_REV || '1')
writeJson(path.join(OUT, 'manifest.json'), manifest, true)
console.table(manifest.courses.map(c => ({ slug: c.slug, lines: c.lines, verified: c.verified, review: c.review, unverified: c.unverified, positions: c.positions, kB: c.bytes / 1024 | 0, statKB: c.statBytes / 1024 | 0 })))
console.log('student-move issues flagged:', totalIssues, '| depth histogram', JSON.stringify(depthHist))

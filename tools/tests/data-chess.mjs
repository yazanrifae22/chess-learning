// Independent chess-correctness QA for data/*.json.  Run: node tools/tests/data-chess.mjs
// Trusts nothing from tools/: only chess.js, Node built-ins and js/core/ids.js (which is itself verified here).
import { Chess, Reporter, loadAll, fen4, full, loadFen, uciOf, num, pseudo, sgn, START_FEN, DATA } from './_qa.mjs'
import { posId, lineId, fenKeyOf } from '../../js/core/ids.js'
import fs from 'node:fs'
import path from 'node:path'

const T0 = Date.now()
const R = new Reporter('data-chess')
const { manifest, courses, stats, traps } = loadAll()
const slugs = Object.keys(courses)
const sum = a => a.reduce((x, y) => x + y, 0)

// ---------------------------------------------------------------- 0. ids.js itself
{
  const G = 'ids.js: deterministic, well-formed'
  const f = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
  R.check(G, posId(f) === posId(f), 'posId not deterministic')
  R.check(G, posId(f) === posId(fen4(f)), '6-field and 4-field FEN give different ids')
  R.check(G, posId(f) === posId(f.replace(' 0 1', ' 17 42')), 'move counters leak into the id')
  R.check(G, posId(f) !== posId(f.replace(' b ', ' w ')), 'side to move not in id')
  R.check(G, posId(f) !== posId(f.replace('KQkq', 'Kkq')), 'castling rights not in id')
  R.check(G, /^p[0-9a-z]{11}$/.test(posId(f)) && /^l[0-9a-z]{11}$/.test(lineId(['e4', 'e5'])), 'id format')
  R.check(G, lineId(['e4', 'e5']) !== lineId(['e4', 'e6']) && lineId(['e4', 'e5']) !== lineId(['e4e5']), 'lineId collisions on trivial inputs')
  R.check(G, fenKeyOf(f) === 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3', 'fenKeyOf')
}

// ---------------------------------------------------------------- 1. manifest
{
  const G = 'manifest: counts / slugs / order'
  const mc = manifest.courses
  R.check(G, mc.length === 19, `expected 19 courses, manifest has ${mc.length}`)
  R.check(G, new Set(mc.map(c => c.slug)).size === mc.length, 'duplicate slugs')
  R.check(G, new Set(mc.map(c => c.order)).size === mc.length, 'duplicate order values')
  R.check(G, new Set(mc.map(c => c.legacy)).size === mc.length, 'duplicate legacy index')
  R.check(G, JSON.stringify(Object.keys(courses).sort()) === JSON.stringify(mc.map(c => c.slug).sort()), 'course files differ from manifest slugs')
  R.check(G, JSON.stringify(Object.keys(stats).sort()) === JSON.stringify(mc.map(c => c.slug).sort()), 'stats files differ from manifest slugs')
  R.check(G, JSON.stringify(manifest.bands) === JSON.stringify([1000, 1200, 1400, 1600, 1800, 2000]), 'bands unexpected: ' + manifest.bands)
  for (const c of mc) {
    const f = courses[c.slug]; if (!f) continue
    const L = f.lines
    R.check(G, c.lines === L.length, `${c.slug}: lines ${c.lines} != file ${L.length}`)
    for (const s of ['verified', 'review', 'unverified']) R.check(G, c[s] === L.filter(l => l.status === s).length, `${c.slug}: ${s} ${c[s]} != file ${L.filter(l => l.status === s).length}`)
    R.check(G, c.positions === Object.keys(f.pos).length, `${c.slug}: positions ${c.positions} != file ${Object.keys(f.pos).length}`)
    R.check(G, c.color === f.color && c.core === f.core && c.name === f.name && c.en === f.en, `${c.slug}: color/core/name mismatch with course file`)
    R.check(G, c.verified + c.review + c.unverified === c.lines, `${c.slug}: status counts do not add up`)
    const bytes = fs.statSync(path.join(DATA, 'course', c.slug + '.json')).size, sb = fs.statSync(path.join(DATA, 'stats', c.slug + '.json')).size
    if (c.bytes !== bytes) R.warn('manifest-bytes', `${c.slug}: bytes ${c.bytes} vs file ${bytes}`)
    if (c.statBytes !== sb) R.warn('manifest-bytes', `${c.slug}: statBytes ${c.statBytes} vs file ${sb}`)
    const grp = [...new Set(L.map(l => l.group).filter(Boolean))]
    if (JSON.stringify(grp.sort()) !== JSON.stringify([...(c.groups || [])].sort())) R.warn('manifest-groups', `${c.slug}: groups differ from lines`)
    if (traps) R.check(G, c.traps === traps.traps.filter(t => t.course === c.slug).length, `${c.slug}: manifest.traps ${c.traps} != traps.json ${traps.traps.filter(t => t.course === c.slug).length}`)
    // order semantics
    if (c.order <= 4) R.check(G, c.color === 'w' && c.core, `${c.slug}: order ${c.order} must be white core`)
    else if (c.order <= 9) R.check(G, c.color === 'b' && c.core, `${c.slug}: order ${c.order} must be black core`)
    else R.check(G, c.core === false, `${c.slug}: order ${c.order} (>=10) must not be core`)
    R.check(G, c.core === (c.order <= 9), `${c.slug}: core flag vs order`)
  }
  if (traps) R.check(G, manifest.traps?.count === traps.traps.length, `manifest.traps.count ${manifest.traps?.count} != traps.json ${traps.traps.length}`)
  R.check(G, manifest.engine && manifest.engine.perspective === 'white', 'manifest.engine.perspective')
}

// ---------------------------------------------------------------- 2. id collisions across ALL courses
{
  const G = 'ids: no collisions across all courses'
  const lineMoves = new Map(), posFen = new Map(), fenId = new Map()
  for (const s of slugs) {
    const c = courses[s], seen = new Set()
    for (const l of c.lines) {
      R.check(G, !seen.has(l.id), `${s}: duplicate line id ${l.id} inside course`); seen.add(l.id)
      R.check(G, l.id === lineId(l.moves), `${s}: line id ${l.id} != lineId(moves)`)
      const mv = l.moves.join(' ')
      if (lineMoves.has(l.id)) R.check(G, lineMoves.get(l.id) === mv, `line id ${l.id} used for two different move lists`)
      lineMoves.set(l.id, mv)
    }
    for (const [id, p] of Object.entries(c.pos)) {
      const k = fenKeyOf(p.f)
      R.check(G, id === posId(p.f), `${s}: pos key ${id} != posId(f)`)
      if (posFen.has(id)) R.check(G, posFen.get(id) === k, `pos id ${id} shared by different FENs: "${posFen.get(id)}" vs "${k}"`)
      posFen.set(id, k)
      if (fenId.has(k)) R.check(G, fenId.get(k) === id, `FEN ${k} has two ids`)
      fenId.set(k, id)
    }
  }
  // same move list in two courses => identical (distinct moves => distinct ids already shown above)
  const byMoves = new Map()
  for (const [id, mv] of lineMoves) { if (byMoves.has(mv)) R.check(G, byMoves.get(mv) === id, 'same moves, two ids'); byMoves.set(mv, id) }
  R.info.totalLineIds = lineMoves.size; R.info.totalPosIds = posFen.size
  // any two lines in ONE course with identical moves are duplicates
  for (const s of slugs) { const m = new Map(); for (const l of courses[s].lines) { const k = l.moves.join(' '); R.check('lines: no duplicate move lists in a course', !m.has(k), `${s}: lines ${m.get(k)} and ${l.id} have identical moves`); m.set(k, l.id) } }
}

// ---------------------------------------------------------------- helpers for position checks
// chess.js verbose move generation is slow (~5ms), so the ep check only runs when an ep square is printed or the last move was a double push.
function epConsistent(ch, force = false) {
  const ep = ch.fen().split(' ')[3]
  if (ep === '-' && !force) return null
  const eps = ch.moves({ verbose: true }).filter(m => m.flags.includes('e'))
  if (ep === '-') return eps.length === 0 ? null : `FEN says no ep square but ${eps[0].san} is en passant`
  return eps.length && eps.every(m => m.to === ep) ? null : `ep square ${ep} listed but no legal en-passant capture`
}
function tryMove(ch, san) { let m = null; try { m = ch.move(san, { strict: true }) } catch { return null } ch.undo(); return m && m.san === san ? m : null }
function afterMove(fen, san) {
  const ch = loadFen(fen); if (!ch) return null
  let mv; try { mv = ch.move(san, { strict: true }) } catch { return null }
  return { mv, ch }
}
const materialVal = { p: 1, n: 3, b: 3, r: 5, q: 9 }
function materialDiff(fen) { let d = 0; for (const c of fen.split(' ')[0]) { const lo = c.toLowerCase(); if (materialVal[lo]) d += c === lo ? -materialVal[lo] : materialVal[lo] } return d }

const stat = { unverifiedLines: 0, reviewLines: 0, verifiedLines: 0, mandatoryLines: 0, positions: 0, posNoEval: 0, movesUnanalysed: 0, movesAnalysed: 0, offBookPos: 0 }
const pairs = { w: { n: 0, bad: 0, ex: [] }, b: { n: 0, bad: 0, ex: [] }, mv: { n: 0, bad: 0, ex: [] } }
const matSus = { n: 0, bad: 0, ex: [] }

R.note('time to reach course checks: ' + ((Date.now() - T0) / 1000).toFixed(1) + 's')
// ---------------------------------------------------------------- 3. per-course: lines, pos, evaluation
for (const slug of slugs) {
  const c = courses[slug], P = c.pos
  const lineUse = new Map() // posId -> Map(san -> count)
  const onLine = new Set()

  // ---- lines
  for (const l of c.lines) {
    stat[l.status + 'Lines'] = (stat[l.status + 'Lines'] || 0) + 1
    if (l.mandatory) stat.mandatoryLines++
    const G = 'lines: SAN legality, keys, pos/m linkage'
    const ch = new Chess(); let lastB = false
    R.check(G, Array.isArray(l.keys) && l.keys.length === l.moves.length + 1, `${slug}/${l.id}: keys ${l.keys?.length} vs moves ${l.moves.length}`)
    R.check(G, l.point >= 0 && l.point < l.moves.length, `${slug}/${l.id}: point ${l.point} out of range`)
    if (l.point >= 0 && l.point < l.moves.length) R.check(G, (l.point % 2 === 0) === (c.color === 'w'), `${slug}/${l.id}: point ${l.point} is not a student ply`)
    R.check(G, ['theory', 'theory+continuation', 'real-game', 'mistake-example', 'legacy'].includes(l.cls), `${slug}/${l.id}: bad cls ${l.cls}`)
    R.check(G, ['verified', 'review', 'unverified'].includes(l.status), `${slug}/${l.id}: bad status ${l.status}`)
    if (l.src?.prefix != null) R.check(G, l.src.prefix <= l.moves.length, `${slug}/${l.id}: src.prefix ${l.src.prefix} > moves ${l.moves.length}`)
    if (l.reasons) R.check(G, l.reasons.length === l.moves.length || l.reasons.length <= l.moves.length, `${slug}/${l.id}: reasons longer than moves`)
    let ok = true
    for (let i = 0; i <= l.moves.length; i++) {
      const fen = ch.fen(), id = posId(fen)
      const e = epConsistent(ch, lastB); if (e) R.check(G, false, `${slug}/${l.id} ply ${i}: ${e}`)
      R.check(G, l.keys[i] === id, `${slug}/${l.id}: keys[${i}] ${l.keys[i]} != reconstructed ${id}`)
      const p = P[l.keys[i]]
      R.check(G, !!p, `${slug}/${l.id}: pos[${l.keys[i]}] (ply ${i}) missing`)
      if (p) {
        onLine.add(l.keys[i])
        R.check(G, p.f === fen4(fen), `${slug}/${l.id} ply ${i}: pos.f "${p.f}" != reconstructed "${fen4(fen)}"`)
      }
      if (i === l.moves.length) break
      const san = l.moves[i], turn = ch.turn()
      let mv; try { mv = ch.move(san, { strict: true }) } catch { mv = null }
      if (!R.check(G, !!mv && mv.san === san, `${slug}/${l.id}: ply ${i} "${san}" illegal/non-canonical${mv ? ` (canonical ${mv.san})` : ''}`)) { ok = false; break }
      lastB = mv.flags.includes('b')
      const m = p?.m?.[san]
      R.check(G, !!m, `${slug}/${l.id}: pos ${l.keys[i]} has no m["${san}"]`)
      if (m) {
        R.check(G, m.u === uciOf(mv), `${slug}/${l.id}: m[${san}].u ${m.u} != ${uciOf(mv)}`)
        R.check(G, m.t === posId(ch.fen()), `${slug}/${l.id}: m[${san}].t ${m.t} != id of resulting position`)
        R.check(G, m.r === (turn === c.color ? 's' : 'o'), `${slug}/${l.id} ply ${i}: m[${san}].r=${m.r} but mover=${turn}, course=${c.color}`)
        R.check(G, !m.x, `${slug}/${l.id}: m[${san}] on a course line carries x:1`)
      }
      const u = lineUse.get(l.keys[i]) || new Map(); u.set(san, (u.get(san) || 0) + 1); lineUse.set(l.keys[i], u)
    }
    // status rules
    const G2 = 'line status rules'
    const student = c.color
    R.check(G2, l.mandatory === (!!c.core && l.status === 'verified'), `${slug}/${l.id}: mandatory=${l.mandatory} but core=${c.core}, status=${l.status}`)
    if (l.status === 'review') R.check(G2, Array.isArray(l.issues) && l.issues.length > 0, `${slug}/${l.id}: review without issues`)
    if (l.status === 'verified') R.check(G2, !l.issues || l.issues.length === 0, `${slug}/${l.id}: verified but has issues`)
    if (l.status === 'unverified') continue
    if (!ok) continue
    let analysedAll = true, worst = 0
    for (let i = 0; i <= l.moves.length; i++) {
      const p = P[l.keys[i]]; if (!p) continue
      const over = !!p.over
      if (l.status === 'verified') {
        R.check(G2, over || (p.e && num(p.e[2]) && p.e[2] >= 18), `${slug}/${l.id} ply ${i}: verified line but e=${JSON.stringify(p.e)} (need depth>=18)`)
        if (i < l.moves.length) {
          const isStudent = (i % 2 === 0) === (student === 'w'), m = p.m?.[l.moves[i]]
          if (isStudent && m) R.check(G2, m.l == null || m.l <= 100, `${slug}/${l.id} ply ${i}: student move ${l.moves[i]} loses ${m.l} cp on a VERIFIED line`)
        }
      }
      if (!over && !(p.e && num(p.e[2]))) analysedAll = false
    }
    const last = P[l.keys[l.moves.length]]
    if (last) {
      let exp = null
      if (last.over === 'checkmate') exp = (new Chess(full(last.f)).turn() === student) ? -10000 : 10000
      else if (last.over === 'stalemate') exp = 0
      else if (last.e) exp = pseudo(last.e[0], last.e[1]) * sgn(student)
      if (exp == null) R.check(G2, l.endCp == null || l.status === 'verified' && false, `${slug}/${l.id}: endCp ${l.endCp} but final position unanalysed`)
      else if (l.endCp == null) { if (l.status === 'verified') R.check(G2, false, `${slug}/${l.id}: verified but endCp null`) }
      else {
        const isMate = Math.abs(exp) === 10000
        R.check(G2, isMate ? l.endCp === exp : Math.abs(l.endCp - exp) <= 1, `${slug}/${l.id}: endCp ${l.endCp} vs expected ${exp} from final position e=${JSON.stringify(last.e)} (student ${student})`)
      }
      if (l.status === 'verified') R.check(G2, l.endCp != null && l.endCp > -150, `${slug}/${l.id}: verified but endCp=${l.endCp}`)
    }
    // opp / issues point at real moves
    for (const o of l.opp || []) {
      const p = P[l.keys[o.ply]], m = p?.m?.[o.san]
      R.check('line.opp entries are real opponent errors >=100cp', l.moves[o.ply] === o.san && (o.ply % 2 === 0) !== (student === 'w') && !!m && m.l === o.loss && o.loss >= 100, `${slug}/${l.id}: opp ${JSON.stringify(o)} vs move=${l.moves[o.ply]} l=${m?.l}`)
    }
    for (const o of l.issues || []) {
      if (o.san == null) { // variant (undocumented in DATA_SCHEMA): "final position is clearly worse" issue carrying endCp
        R.check('line.issues entries are real student errors', o.endCp != null && o.endCp === l.endCp && l.endCp <= -150, `${slug}/${l.id}: end-position issue ${JSON.stringify(o)} vs line.endCp=${l.endCp}`)
        R.check('issues: end-position entry has endCp <= -150 and a note', o.endCp <= -150 && typeof o.note === 'string', `${slug}/${l.id}: ${JSON.stringify(o)}`)
        continue
      }
      const p = P[l.keys[o.ply]], m = p?.m?.[o.san]
      R.check('line.issues entries are real student errors', l.moves[o.ply] === o.san && (o.ply % 2 === 0) === (student === 'w') && !!m && m.l === o.loss && o.loss > 100, `${slug}/${l.id}: issue ${JSON.stringify(o)} vs move=${l.moves[o.ply]} l=${m?.l}`)
      if (o.better && p) R.check('line.issues entries are real student errors', !!afterMove(p.f, o.better), `${slug}/${l.id}: issue.better ${o.better} illegal`)
    }
  }

  // ---- positions
  const G = 'pos: FEN/moves/t/over/b/pv legality'
  const targeted = new Set()
  for (const [id, p] of Object.entries(P)) for (const m of Object.values(p.m || {})) if (m.t) targeted.add(m.t)
  for (const [id, p] of Object.entries(P)) {
    stat.positions++
    const ch = loadFen(p.f)
    if (!R.check(G, !!ch, `${slug}/${id}: FEN does not load: ${p.f}`)) continue
    R.check(G, fen4(ch.fen()) === p.f, `${slug}/${id}: stored FEN "${p.f}" is not canonical "${fen4(ch.fen())}"`)
    const eerr = epConsistent(ch); if (eerr) R.check(G, false, `${slug}/${id}: ${eerr}`)
    const turn = ch.turn()
    const onL = onLine.has(id)
    R.check('pos: x flag == not on any course line', onL === !p.x, `${slug}/${id}: onLine=${onL} but x=${p.x}`)
    if (p.x) { stat.offBookPos++; if (!targeted.has(id)) R.warn('orphan-offbook-pos', `${slug}/${id} never targeted by any m.t`) }
    // over
    const mate = ch.isCheckmate(), stale = ch.isStalemate()
    if (p.over) R.check(G, (p.over === 'checkmate' && mate) || (p.over === 'stalemate' && stale), `${slug}/${id}: over="${p.over}" but checkmate=${mate} stalemate=${stale}`)
    else R.check(G, !mate && !stale, `${slug}/${id}: terminal (${mate ? 'checkmate' : 'stalemate'}) but no over flag`)
    if (p.over) R.check(G, !Object.keys(p.m || {}).length, `${slug}/${id}: over position has moves`)
    // e shape
    if (p.e) R.check('pos.e shape', Array.isArray(p.e) && p.e.length === 3 && (p.e[0] == null) !== (p.e[1] == null) && Number.isInteger(p.e[2]), `${slug}/${id}: bad e ${JSON.stringify(p.e)}`)
    if (!p.e && !p.over) stat.posNoEval++
    // moves
    const legal = { get: san => tryMove(ch, san) }
    const best = p.e && !p.over ? p.e : null
    const bestV = best ? pseudo(best[0], best[1]) : null
    const b0 = p.b?.[0]
    for (const [san, m] of Object.entries(p.m || {})) {
      const lm = legal.get(san)
      if (!R.check(G, !!lm, `${slug}/${id}: m["${san}"] not legal in ${p.f}`)) continue
      R.check(G, m.u === uciOf(lm), `${slug}/${id}: m[${san}].u=${m.u} vs ${uciOf(lm)}`)
      R.check(G, m.r === (turn === c.color ? 's' : 'o'), `${slug}/${id}: m[${san}].r=${m.r} but mover=${turn} course=${c.color}`)
      const used = lineUse.get(id)?.get(san) || 0
      R.check('m.n counts == number of course lines using the move', (m.n || 0) === used, `${slug}/${id}: m[${san}].n=${m.n} but ${used} lines use it`)
      R.check('m.x flag == not used by course lines', !!m.x === (used === 0), `${slug}/${id}: m[${san}] x=${m.x} used=${used}`)
      if (m.t != null) {
        const tp = P[m.t]
        const aft = afterMove(p.f, san)
        if (!R.check(G, !!tp, `${slug}/${id}: m[${san}].t=${m.t} not in pos`)) { /* skip */ }
        else R.check(G, aft && tp.f === fen4(aft.ch.fen()) && m.t === posId(aft.ch.fen()), `${slug}/${id}: m[${san}].t ${m.t} FEN "${tp.f}" != "${aft && fen4(aft.ch.fen())}"`)
      } else {
        const aft = afterMove(p.f, san)
        if (aft && P[posId(aft.ch.fen())]) R.warn('t-null-but-stored', `${slug}/${id}: m[${san}].t null although target is stored`)
      }
      // ----- evaluation consistency
      if (m.l == null) { stat.movesUnanalysed++; R.check('m: l/g/c/q null together', m.g == null, `${slug}/${id}: m[${san}] l null but g=${m.g}`); continue }
      stat.movesAnalysed++
      R.check('m: l/g/c/q null together', m.c != null || m.q != null, `${slug}/${id}: m[${san}] l=${m.l} but c and q both null`)
      R.check('m: loss is non-negative', m.l >= 0, `${slug}/${id}: m[${san}].l=${m.l} negative`)
      // tag
      const isFirst = b0 && b0.s === san
      const expG = isFirst || m.l <= 10 ? 'best' : m.l <= 50 ? 'ok' : m.l <= 100 ? 'inacc' : m.l <= 250 ? 'mistake' : 'blunder'
      R.check('m.g matches documented thresholds', m.g === expG, `${slug}/${id}: m[${san}] l=${m.l} g=${m.g} expected ${expG}`)
      if (isFirst) R.check('engine first move b[0] has l=0', m.l === 0, `${slug}/${id}: m[${san}] is b[0] but l=${m.l}`)
      // recompute loss from the mover's side
      if (best && m.c != null && best[0] != null) {
        const mine = turn === 'w' ? best[0] - m.c : m.c - best[0]
        R.check('loss recomputed from mover side == l (+-2cp)', Math.abs(m.l - Math.max(0, mine)) <= 2, `${slug}/${id}: ${turn} to move, e=${best[0]}, m[${san}].c=${m.c} => loss ${mine}, stored l=${m.l}`)
      } else if (best && (m.q != null || best[1] != null)) {
        // MATE MAPPING (documented): mate-vs-cp comparisons are skipped, only sign sanity is checked:
        // a move that newly walks into a mate against the mover while best is not a mate against the mover must have l>100.
        const moverSign = turn === 'w' ? 1 : -1
        const againstMover = m.q != null && Math.sign(m.q) === -moverSign
        const bestAgainst = best[1] != null && Math.sign(best[1]) === -moverSign
        if (againstMover && !bestAgainst) R.check('mate sign sanity: walking into mate has l>100', m.l > 100, `${slug}/${id}: m[${san}] q=${m.q} (mate vs mover) l=${m.l}`)
        else R.check('mate sign sanity: walking into mate has l>100', true)
      }
    }
    // b
    if (p.b) {
      R.check('b: best-first ordering (mover view, 5cp slack)', p.b.every((x, i) => i === 0 || (() => { const a = pseudo(p.b[i - 1].c, p.b[i - 1].q), v = pseudo(x.c, x.q); return turn === 'w' ? a >= v - 5 : a <= v + 5 })()), `${slug}/${id}: b not ordered: ${JSON.stringify(p.b.map(x => x.s + ':' + (x.q ?? x.c)))}`)
      for (const bi of p.b) {
        const lm = legal.get(bi.s)
        R.check(G, !!lm, `${slug}/${id}: b.s "${bi.s}" illegal in ${p.f}`)
        const rp = loadFen(p.f); let okpv = !!lm
        if (okpv) for (const s of bi.pv || []) { try { rp.move(s, { strict: true }) } catch { okpv = false; R.check(G, false, `${slug}/${id}: pv of ${bi.s} illegal at "${s}" (${bi.pv.join(' ')})`); break } }
        if (okpv) R.check(G, !bi.pv?.length || bi.pv[0] === bi.s, `${slug}/${id}: pv[0] != s`)
      }
      if (b0 && p.e && !p.over) {
        R.check('b[0] score equals e', (b0.c ?? null) === (p.e[0] ?? null) && (b0.q ?? null) === (p.e[1] ?? null), `${slug}/${id}: b[0]=${b0.c}/${b0.q} e=${p.e[0]}/${p.e[1]}`)
        // perspective: parent b[0] vs child e
        const tgt = b0.s && p.m?.[b0.s]?.t, ce = tgt && P[tgt]?.e
        if (ce && b0.c != null && ce[0] != null) {
          const k = pairs[turn]; k.n++
          const d = Math.abs(b0.c - ce[0])
          if (d > 150 && Math.sign(b0.c) !== Math.sign(ce[0])) { k.bad++; if (k.ex.length < 6) k.ex.push(`${slug}/${id} ${turn}: b0 ${b0.s} c=${b0.c} child e=${ce[0]}`) }
        }
      }
    }
    // child-vs-m.c perspective
    for (const [san, m] of Object.entries(p.m || {})) {
      const ce = m.t && P[m.t]?.e
      if (ce && m.c != null && ce[0] != null) {
        pairs.mv.n++
        if (Math.abs(m.c - ce[0]) > 150 && Math.sign(m.c) !== Math.sign(ce[0])) { pairs.mv.bad++; if (pairs.mv.ex.length < 6) pairs.mv.ex.push(`${slug}/${id} m[${san}].c=${m.c} child e=${ce[0]}`) }
      }
    }
    if (p.e && p.e[0] != null && !p.over) {
      const md = materialDiff(p.f)
      if (Math.abs(md) >= 8) { matSus.n++; if ((md > 0 && p.e[0] <= -300) || (md < 0 && p.e[0] >= 300)) { matSus.bad++; if (matSus.ex.length < 6) matSus.ex.push(`${slug}/${id} material ${md} e=${p.e[0]} ${p.f}`) } }
    }
  }
}
// perspective gates
for (const [k, label] of [['w', 'White-to-move b[0] vs child e'], ['b', 'Black-to-move b[0] vs child e'], ['mv', 'm[san].c vs child e']]) {
  const q = pairs[k]
  const rate = q.n ? q.bad / q.n : 0
  R.check(`perspective: ${label} sign disagreement <= 2%`, rate <= 0.02, `${q.bad}/${q.n} (${(rate * 100).toFixed(1)}%) pairs disagree in sign by >150cp; e.g. ${q.ex.join(' | ')}`)
  if (q.bad) for (const x of q.ex) R.warn('perspective-sign-disagree', `${label}: ${x}`)
  R.note(`perspective ${label}: ${q.bad}/${q.n} suspicious`)
}
R.warn(...(matSus.bad ? ['material-vs-eval', `${matSus.bad}/${matSus.n} positions with >=8 pawn material edge but opposite eval <= -300/>=300, e.g. ${matSus.ex.join(' | ')}`] : ['material-vs-eval', `0/${matSus.n} suspicious (ok)`]))
if (!matSus.bad) R.warnings.pop()

R.note('course checks done at ' + ((Date.now() - T0) / 1000).toFixed(1) + 's')
// ---------------------------------------------------------------- 4. stats
for (const slug of slugs) {
  const S = stats[slug], P = courses[slug].pos, G = 'stats: bands/legality/sums'
  for (const [id, bands] of Object.entries(S)) {
    const p = P[id]
    if (!p) { R.warn('stats-position-not-in-course', `${slug}/${id}`); continue }
    const ch = loadFen(p.f)
    const legal = { has: san => !!tryMove(ch, san) }
    for (const [band, v] of Object.entries(bands)) {
      R.check(G, manifest.bands.includes(+band), `${slug}/${id}: band ${band} not in manifest.bands`)
      const [games, mv] = v
      R.check(G, games >= 20, `${slug}/${id}/${band}: band with only ${games} games`)
      R.check(G, sum(mv.map(x => x[1])) <= games, `${slug}/${id}/${band}: move games ${sum(mv.map(x => x[1]))} > total ${games}`)
      R.check(G, mv.length <= 8, `${slug}/${id}/${band}: ${mv.length} moves`)
      let sorted = true
      for (let i = 0; i < mv.length; i++) {
        const [san, g, w, d, l] = mv[i]
        R.check(G, legal.has(san), `${slug}/${id}/${band}: "${san}" illegal in ${p.f}`)
        R.check(G, w + d + l === g, `${slug}/${id}/${band}: ${san} W+D+L=${w + d + l} != games ${g}`)
        R.check(G, [g, w, d, l].every(x => Number.isInteger(x) && x >= 0), `${slug}/${id}/${band}: ${san} non-integer/negative`)
        if (i && g > mv[i - 1][1]) sorted = false
      }
      if (!sorted) R.warn('stats-not-sorted', `${slug}/${id}/${band}`)
      R.check(G, new Set(mv.map(x => x[0])).size === mv.length, `${slug}/${id}/${band}: duplicate SAN`)
    }
  }
}

// ---------------------------------------------------------------- 5. traps
const trapSummary = { total: 0, byStatus: {}, mateProven: 0, mateDisproven: 0, mateInconclusive: 0, lineOnly: 0, ex: [] }
const mateNodes = { n: 0 }
class Budget extends Error { }
function order(ms) { return ms.sort((a, b) => ((b.san.includes('+') || b.san.includes('#')) - (a.san.includes('+') || a.san.includes('#'))) || ((b.captured ? 1 : 0) - (a.captured ? 1 : 0))) }
// attacker (side to move) mates in <= n of its own moves against every defence?
function mates(ch, n, lim) {
  const ms = order(ch.moves({ verbose: true }))
  for (const m of ms) {
    if (n === 1 && !/[+#]/.test(m.san)) continue
    if (++mateNodes.n > lim) throw new Budget()
    ch.move(m)
    if (ch.isCheckmate()) { ch.undo(); return true }
    if (n > 1) {
      const defs = ch.moves({ verbose: true })
      if (defs.length) {
        let all = true
        for (const d of defs) { ch.move(d); const r = mates(ch, n - 1, lim); ch.undo(); if (!r) { all = false; break } }
        if (all) { ch.undo(); return true }
      }
    }
    ch.undo()
  }
  return false
}
function escapeOf(fen, firstSan, n, lim) {
  const ch = new Chess(full(fen))
  try { ch.move(firstSan, { strict: true }) } catch { return `first move ${firstSan} illegal` }
  if (ch.isCheckmate()) return null
  if (n === 1) return 'not mate in 1'
  const defs = ch.moves({ verbose: true })
  if (!defs.length) return 'stalemate after ' + firstSan
  for (const d of defs) { ch.move(d); const r = mates(ch, n - 1, lim); ch.undo(); if (!r) return `${firstSan} ${d.san}: no forced mate in ${n - 1} more` }
  return null
}

if (traps) {
  const T = traps.traps, ids = new Set()
  const w = traps.weights, mech = traps.mechanisms
  R.check('traps: file structure', Array.isArray(T) && w && mech, 'traps.json missing weights/mechanisms')
  for (const t of T) {
    trapSummary.total++; trapSummary.byStatus[t.status] = (trapSummary.byStatus[t.status] || 0) + 1
    const tag = t.id
    const G = 'traps: sequence/position reconstruction'
    R.check(G, /^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id) && !ids.has(t.id), `${tag}: id not kebab-case or duplicate`); ids.add(t.id)
    const C = courses[t.course]
    R.check(G, !!C && C.color === t.color, `${tag}: course ${t.course} missing or colour ${t.color} != course colour ${C?.color}`)
     R.check(G, ['trap', 'counter', 'mistake'].includes(t.kind), `${tag}: bad kind ${t.kind}`)
    R.check('traps: origin enum (DATA_SCHEMA: documented|mined|documented+mined)', ['documented', 'mined', 'documented+mined'].includes(t.origin), `${tag}: origin "${t.origin}" not in schema`)
    R.check('traps: status enum (verified|weak|refuted|unverified)', ['verified', 'weak', 'unverified', 'refuted'].includes(t.status), `${tag}: status "${t.status}" not in schema`)
    const ch = new Chess(); let okSetup = true
    for (const [i, s] of t.setup.entries()) { try { const mv = ch.move(s, { strict: true }); if (mv.san !== s) throw 0 } catch { R.check(G, false, `${tag}: setup[${i}] "${s}" illegal`); okSetup = false; break } }
    if (!okSetup) continue
    R.check(G, t.before.fen === fen4(ch.fen()) && t.before.id === posId(ch.fen()) && posId(t.before.fen) === t.before.id, `${tag}: before ${t.before.id}/${t.before.fen} != reconstruction ${posId(ch.fen())}/${fen4(ch.fen())}`)
    const victim = ch.turn()
    let mv; try { mv = ch.move(t.mistake, { strict: true }); if (mv.san !== t.mistake) mv = null } catch { mv = null }
    if (!R.check(G, !!mv, `${tag}: mistake "${t.mistake}" illegal after setup`)) continue
    R.check(G, t.trigger.fen === fen4(ch.fen()) && t.trigger.id === posId(ch.fen()), `${tag}: trigger ${t.trigger.id} != reconstruction ${posId(ch.fen())}`)
    const trapper = ch.turn()
    R.check('traps: victim/colour rules', t.kind === 'counter' ? victim === t.color : victim !== t.color, `${tag}: kind=${t.kind}, course colour ${t.color}, victim ${victim}`)
    // defence legality at 'before'
    for (const d of [t.defense, t.claimedDefense].filter(Boolean)) { const b = new Chess(full(t.before.fen)); let ok = true; try { b.move(d, { strict: true }) } catch { ok = false } R.check(G, ok, `${tag}: defense "${d}" illegal at before-position`); if (d === t.mistake) { if (t.status === 'refuted') R.warn('defense-equals-mistake', `${tag}: defense "${d}" == mistake (refuted trap)`); else R.check(G, false, `${tag}: defense equals the mistake "${d}" on a ${t.status} trap`) } }
    for (const x of t.defenses || []) { const b = new Chess(full(t.before.fen)); let ok = true; try { b.move(x.s, { strict: true }) } catch { ok = false } R.check(G, ok, `${tag}: defenses entry ${x.s} illegal`) }
    for (const x of t.replies || []) { const b = new Chess(full(t.trigger.fen)); let ok = true; try { b.move(x.s, { strict: true }) } catch { ok = false } R.check(G, ok, `${tag}: replies entry ${x.s} illegal at trigger`) }
    // punish replay
    const pch = new Chess(full(t.trigger.fen)); let pOk = true
    for (const [i, s] of t.punish.entries()) { try { const m2 = pch.move(s, { strict: true }); if (m2.san !== s) throw 0 } catch { R.check(G, false, `${tag}: punish[${i}] "${s}" illegal from trigger`); pOk = false; break } }
    if (t.replies?.length && t.punish[0]) { if (t.replies[0].s !== t.punish[0]) R.warn('punish-vs-replies', `${tag}: punish[0]=${t.punish[0]} but replies[0]=${t.replies[0].s}`) }
    const endsMate = pOk && pch.isCheckmate()
    // pos tags in the course file
    if (C) {
      const bp = C.pos[t.before.id], tp = C.pos[t.trigger.id]
      if (bp) R.check('traps: tb/tr tags in course pos', (bp.tb || []).includes(t.id), `${tag}: pos ${t.before.id} lacks tb tag`); else R.warn('trap-position-not-in-course', `${tag}: before position not stored in course file`)
      if (tp) R.check('traps: tb/tr tags in course pos', (tp.tr || []).includes(t.id), `${tag}: pos ${t.trigger.id} lacks tr tag`)
    }
    // mechanisms / score / ranges
    for (const m of t.mech || []) R.check('traps: mech keys exist', m in mech, `${tag}: mech "${m}" not in mechanisms`)
    for (const k of ['freq', 'found']) {
      if (!t[k]) continue
      for (const [b, v] of Object.entries(t[k])) {
        R.check('traps: freq/found counts', manifest.bands.includes(+b) && Array.isArray(v) && v[1] <= v[0] && v[0] >= 0 && v[1] >= 0, `${tag}: ${k}[${b}]=${JSON.stringify(v)}`)
      }
    }
    if (t.freq && t.found) for (const b of Object.keys(t.found)) { if (!t.freq[b]) R.warn('found-without-freq', `${tag}: band ${b}`); else if (t.found[b][0] > t.freq[b][1]) R.warn('found>mistakes', `${tag} band ${b}: trigger seen ${t.found[b][0]} > mistake played ${t.freq[b][1]}`) }
    if (t.score) {
      let num_ = 0, den = 0; const sc = t.score
      for (const k of Object.keys(w)) if (sc[k] != null) { R.check('traps: score components in [0,1]', sc[k] >= 0 && sc[k] <= 1, `${tag}: score.${k}=${sc[k]}`); num_ += w[k] * sc[k]; den += w[k] }
      const exp = den ? num_ / den * 100 : null
      R.check('traps: score.total = weighted mean of non-null components', sc.total >= 0 && sc.total <= 100 && exp != null && Math.abs(sc.total - exp) <= 1, `${tag}: total ${sc.total} vs expected ${exp?.toFixed(1)} from ${JSON.stringify(sc)}`)
    }
    if (t.stars) for (const [k, v] of Object.entries(t.stars)) R.check('traps: stars in 1..5 or null', v == null || (Number.isInteger(v) && v >= 1 && v <= 5), `${tag}: stars.${k}=${v}`)
    // tier
    R.check('traps: tier rule', t.tier == null || ['S', 'A', 'B', 'C', 'R'].includes(t.tier), `${tag}: tier ${t.tier}`)
    if (t.tier === 'R') R.check('traps: tier rule', t.status === 'refuted' || (t.vBefore != null && t.vBefore <= -150), `${tag}: tier R but status=${t.status}, vBefore=${t.vBefore}`)
    if (t.tier === 'S') R.check('traps: tier rule', t.vBefore != null && t.vBefore >= -30 && t.vTrigger >= 300, `${tag}: tier S but vBefore=${t.vBefore}, vTrigger=${t.vTrigger}`)
    // ev vs v* (trapper perspective)
    const tv = e => e ? pseudo(e[0], e[1]) * sgn(trapper) : null
    if (t.ev?.before && t.vBefore != null) R.check('traps: vBefore/vTrigger/gain consistent with ev (trapper side)', Math.abs(tv(t.ev.before) - t.vBefore) <= 2, `${tag}: vBefore ${t.vBefore} vs ev.before from trapper(${trapper}) ${tv(t.ev.before)}`)
    if (t.ev?.mistake && t.vTrigger != null) R.check('traps: vBefore/vTrigger/gain consistent with ev (trapper side)', Math.abs(tv(t.ev.mistake) - t.vTrigger) <= 2, `${tag}: vTrigger ${t.vTrigger} vs ev.mistake from trapper ${tv(t.ev.mistake)}`)
    if (t.gain != null && t.vBefore != null && t.vTrigger != null && Math.abs(t.vTrigger) < 9000) R.check('traps: vBefore/vTrigger/gain consistent with ev (trapper side)', Math.abs(t.gain - (t.vTrigger - t.vBefore)) <= 2, `${tag}: gain ${t.gain} != vTrigger-vBefore ${t.vTrigger - t.vBefore}`)
    // verified rule
    {
      const G3 = 'traps: status thresholds (verified/weak) and evidence'
      const isMate = t.reward === 'mate' || t.mateIn != null || (t.vTrigger != null && Math.abs(t.vTrigger) >= 9000)
      const gainOk = isMate || (t.gain != null && t.gain >= 100)
      const trigOk = t.vTrigger != null && t.vTrigger >= 100
      if (t.status === 'verified') {
        R.check(G3, t.kind === 'counter' ? gainOk : gainOk && trigOk, `${tag}: verified ${t.kind} but gain=${t.gain}, vTrigger=${t.vTrigger}`)
        R.check(G3, !!t.ev?.before && !!t.ev?.mistake, `${tag}: verified but ev.before/ev.mistake missing`)
        for (const k of ['before', 'mistake']) if (t.ev?.[k]) R.check(G3, num(t.ev[k][2]) && t.ev[k][2] >= 18, `${tag}: ev.${k} depth ${t.ev[k][2]}`)
      }
      if (t.status === 'weak') R.check(G3, !(t.kind === 'counter' ? gainOk : gainOk && trigOk) || (t.gain != null && t.gain < 100), `${tag}: weak but meets the verified thresholds (gain=${t.gain}, vTrigger=${t.vTrigger})`)
      if (t.status === 'weak') R.check(G3, isMate || (t.gain != null && t.gain >= 50) || (t.vTrigger != null && t.vTrigger < 100), `${tag}: weak but gain=${t.gain} < 50 and vTrigger=${t.vTrigger}`)
      // size from vTrigger
      if (t.size != null && t.vTrigger != null) {
        const v = t.vTrigger, exp = v >= 300 ? 'mate|winning' : v >= 150 ? 'clear' : v >= 100 ? 'edge' : 'none'
        R.check('traps: size consistent with vTrigger', exp.split('|').includes(t.size) && (t.size !== 'mate' || isMate), `${tag}: size=${t.size} but vTrigger=${v}`)
      }
      if (t.forced === true) R.check('traps: forced only when verified and vTrigger>=150', t.status === 'verified' && t.vTrigger >= 150, `${tag}: forced=true but status=${t.status}, vTrigger=${t.vTrigger}`)
      if (t.reanchored) R.check('traps: reanchored shape', t.reanchored.declared != null && num(t.reanchored.ply) && t.reanchored.declared !== t.mistake, `${tag}: reanchored ${JSON.stringify(t.reanchored)} vs mistake ${t.mistake}`)
      if (t.tier != null) R.check('traps: tier null for counters / weak / unverified', t.kind !== 'counter' && ['verified', 'refuted'].includes(t.status), `${tag}: tier ${t.tier} on ${t.kind}/${t.status}`)
    }
    // ---- forced-mate proof
    let N = null, why = ''
    if (num(t.mateIn) && t.mateIn <= 3) { N = t.mateIn; why = `mateIn=${t.mateIn}` }
    else if (endsMate && Math.ceil(t.punish.length / 2) <= 3) { N = Math.ceil(t.punish.length / 2); why = 'punish line ends in mate' }
    if (num(t.mateIn) && endsMate && Math.ceil(t.punish.length / 2) !== t.mateIn) R.warn('mateIn-vs-punish-length', `${tag}: mateIn=${t.mateIn} but punish line mates in ${Math.ceil(t.punish.length / 2)}`)
    if (N != null) {
      const G4 = 'traps: forced mate proven exhaustively (<=3)'
      mateNodes.n = 0
      const t0 = Date.now()
      let res
      try { const ok = mates(new Chess(full(t.trigger.fen)), N, 6e6); res = ok ? 'proven' : 'disproven' } catch (e) { if (e instanceof Budget) res = 'inconclusive'; else throw e }
      if (Date.now() - t0 > 5000) R.note(`slow mate proof: ${tag} ${((Date.now() - t0) / 1000).toFixed(1)}s (${mateNodes.n} nodes)`)
      if (res === 'proven') { trapSummary.mateProven++; R.check(G4, true) }
      else if (res === 'inconclusive') { trapSummary.mateInconclusive++; R.warn('mate-inconclusive', `${tag}: node budget exceeded proving mate in ${N}`) }
      else {
        trapSummary.mateDisproven++
        const esc = t.punish.length ? escapeOf(t.trigger.fen, t.punish[0], N, 6e6) : 'no punish line'
        const msg = `${tag} [${t.status}, ${why}]: mate in ${N} NOT forced from ${t.trigger.fen}; escape: ${esc}`
        const claimsMate = num(t.mateIn) || t.reward === 'mate' || t.size === 'mate'
        if (t.status === 'verified' && claimsMate) R.check(G4, false, msg)
        else if (t.status === 'verified') R.warn('mate-line-not-forced (reward is not mate; line is a conditional illustration, forced=' + t.forced + ')', msg)
        else { R.warn('mate-not-forced-nonverified', msg); trapSummary.ex.push(msg) }
      }
    } else if (endsMate) { trapSummary.lineOnly++; R.warn('mate-line-only', `${tag}: punish line ends in mate (${Math.ceil(t.punish.length / 2)} moves) - legal but not exhaustively proven`) }
  }
  R.note(`traps: ${JSON.stringify(trapSummary.byStatus)}  mate proofs: proven=${trapSummary.mateProven} disproven=${trapSummary.mateDisproven} inconclusive=${trapSummary.mateInconclusive} line-only=${trapSummary.lineOnly}`)
} else R.note('traps.json absent: trap checks skipped')

// ---------------------------------------------------------------- summary
const tot = Object.values(manifest.courses).reduce((a, c) => ({ lines: a.lines + c.lines, verified: a.verified + c.verified, review: a.review + c.review, unverified: a.unverified + c.unverified }), { lines: 0, verified: 0, review: 0, unverified: 0 })
R.note(`courses=${slugs.length} lines=${tot.lines} (verified ${tot.verified}, review ${tot.review}, UNVERIFIED/not analysed yet ${tot.unverified}) mandatory=${stat.mandatoryLines}`)
R.note(`positions=${stat.positions} (off-book ${stat.offBookPos}); positions without eval (not analysed yet): ${stat.posNoEval}; moves analysed ${stat.movesAnalysed}, not analysed yet ${stat.movesUnanalysed}`)
R.info.stat = stat; R.info.lineTotals = tot; R.info.traps = trapSummary
R.print()
R.write('data-chess.json')
process.exit(R.failed ? 1 : 0)

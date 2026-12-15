// Trap dataset: documented traps (data-src/traps-research) + mistakes mined from the Lichess sample,
// every one verified against the Stockfish cache, measured against real games and ranked.
// Output: data/traps.json  (+ data-src/traps-report.json for the catalog/report writers)
// Nothing here is estimated: a missing measurement stays null and lowers the evidence score.
import fs from 'node:fs'
import path from 'node:path'
import { Chess, loadLegacyCourses, readJson, writeJson, fenKey, posId, SLUGS, SYLLABUS, SRC, OUT, HEAVY } from './lib/common.mjs'
import { Cache, scoreFor } from './lib/engine.mjs'

const CLUB = [1000, 1200, 1400, 1600, 1800], BANDS = [1000, 1200, 1400, 1600, 1800, 2000]
const MISTAKE = 100        // mover's loss (cp) that the engine must confirm before anything is called a mistake
const CLEAR = 100          // trapper's resulting advantage (cp) required for a verified trap ("clear advantage", not yet "winning")
const WINNING = 300        // decisive advantage
const BIG = 150            // a blunder-sized loss; used to pick the decisive error in a documented sequence
const courses = loadLegacyCourses()
const graph = readJson(path.join(SRC, 'graph.json'))
const cache = new Cache(path.join(HEAVY, 'engine-cache.jsonl'))
const statsFile = path.join(HEAVY, 'stats-raw.json')
const stats = fs.existsSync(statsFile) ? readJson(statsFile).nodes : {}
const textDir = path.join(SRC, 'traps-text')
const SAN_RE = /(?<![A-Za-z0-9])(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)(?![A-Za-z0-9])/g
const normSan = s => s.replace(/[+#!?]/g, '')
/** true when every SAN token of a curated text is a move of this record and every step index is inside [0, punish.length] */
export function textFits (t, txt) {
  const allowed = new Set(); const add = s => { if (s) allowed.add(normSan(s)) }
  ;[...t.setup, t.mistake, ...(t.punish || []), ...(t.punishBest || []), t.defense, t.claimedDefense, t.avoided?.san, t.avoided?.decoy?.san, t.reanchored?.declared].forEach(add)
  for (const k of ['defenses', 'replies', 'resist']) (t[k] || []).forEach(x => add(x.s))
  ;(t.avoided?.best || []).forEach(x => add(x.s)); (t.avoided?.decoy?.refute || []).forEach(add); (t.coop || []).forEach(c => { add(c.san); add(c.better) })
  if (txt.steps && (!Array.isArray(txt.steps) || txt.steps.some(x => !Number.isInteger(x.i) || x.i < 0 || x.i > t.punish.length))) return false
  for (const text of [txt.name, txt.why, txt.story, txt.recover, txt.pattern, ...(txt.steps || []).map(x => x.text)]) {
    if (typeof text !== 'string') continue
    for (const m of text.matchAll(SAN_RE)) { if (/^[a-h][1-8]$/.test(m[1])) continue; if (!allowed.has(normSan(m[1]))) return false }
  }
  return true
}
const textOf = id => { const f = path.join(textDir, id + '.json'); return fs.existsSync(f) ? readJson(f) : null }
const uciOf = m => m.from + m.to + (m.promotion || '')
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const AR_PIECE = { p: 'البيدق', n: 'الحصان', b: 'الفيل', r: 'الرخ', q: 'الوزير', k: 'الملك' }
export const MECH = {
  'knight-fork': 'شوكة حصان', 'bishop-fork': 'شوكة فيل', 'queen-fork': 'شوكة وزير', 'royal-fork': 'شوكة ملكية (ملك ووزير)', 'pawn-fork': 'شوكة بيدق',
  pin: 'تسمير', skewer: 'سيخ', 'discovered-attack': 'هجوم مكشوف', 'double-attack': 'هجوم مزدوج', deflection: 'إبعاد المدافع', decoy: 'استدراج',
  'overloaded-defender': 'مدافع محمَّل فوق طاقته', 'removing-the-defender': 'إزالة المدافع', zwischenzug: 'نقلة بينيّة',
  'back-rank-mate': 'مات الصف الأخير', 'smothered-mate': 'المات المخنوق', 'queen-trap': 'حبس الوزير', 'rook-trap': 'حبس الرخ',
  'knight-trap': 'حبس الحصان', 'bishop-trap': 'حبس الفيل', 'king-hunt': 'مطاردة الملك', 'poisoned-pawn': 'البيدق المسموم',
  'f7-f2-sacrifice': 'تضحية على f7 / f2', 'greek-gift': 'الهدية اليونانية (Bxh7+)', 'opening-checkmate': 'مات بالافتتاح',
  'development-trap': 'عقاب التأخّر بالتطوير', 'castling-trap': 'فخ التبييت', 'material-win': 'ربح مادّة', 'queen-sacrifice': 'تضحية وزير',
  'premature-queen-attack': 'عقاب خروج الوزير بكّير', 'counter-trap': 'فخ مضاد', check: 'كشّ مع ربح'
}

// ---------- helpers on the cache (all values White-relative in records; converted with `side`)
const rec = fen => { const r = cache.get(fen); return r && !r.terminal ? r : null }
const valueFor = (fen, side) => { // best-play value of a position from `side`'s view, in cp (mates mapped)
  const r = cache.get(fen); if (!r) return null
  if (r.terminal) { const loser = fen.split(' ')[1]; return r.terminal === 'checkmate' ? (loser === side ? -100000 : 100000) : 0 }
  return scoreFor(r.lines[0], side === 'w')
}
const ev3 = fen => { const r = cache.get(fen); if (!r) return null; if (r.terminal) return [null, r.terminal === 'checkmate' ? (fen.split(' ')[1] === 'w' ? -0 : 0) : null, 999, r.terminal]; return [r.lines[0].cpW, r.lines[0].mateW, r.depth] }
const moveRec = (fen, uci) => { const r = rec(fen); return r ? (r.lines.find(x => x.uci === uci) || r.extra?.find(x => x.uci === uci) || null) : null }
const sanLine = (fen, ucis, n = 9) => { const ch = new Chess(fen + ' 0 1'), out = []; for (const u of ucis.slice(0, n)) { try { out.push(ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san) } catch { break } } return out }
const topSan = (fen, k = 3) => { const r = rec(fen); return r ? r.lines.slice(0, k).map(l => ({ s: l.san, c: l.cpW, q: l.mateW })) : [] }
const material = ch => { let w = 0, b = 0; for (const row of ch.board()) for (const p of row) if (p) p.color === 'w' ? w += VAL[p.type] : b += VAL[p.type]; return w - b }
const bandCounts = (fen, san) => { // {band:[positionGames, moveGames]} pooled over speeds; null when the position was never sampled
  const n = stats[fen]; if (!n) return null
  const out = {}
  for (const sp of Object.values(n.g)) for (const [b, g] of Object.entries(sp)) { if (!BANDS.includes(+b)) continue; const o = out[b] ??= [0, 0]; o[0] += g.n; o[1] += g.moves[san]?.[0] || 0 }
  return Object.keys(out).length ? out : null
}
const pooled = (fc, bands = CLUB) => { if (!fc) return null; let n = 0, k = 0; for (const b of bands) if (fc[b]) { n += fc[b][0]; k += fc[b][1] } return n ? [n, k] : null }

// ---------- mechanism detection from the actual punishment (used for mined entries and to cross-check documented ones)
function detectMechanisms(triggerFen, punishSans, victim) {
  const mech = new Set(), ch = new Chess(triggerFen + ' 0 1')
  if (!punishSans.length) return []
  const first = ch.move(punishSans[0])
  const trapper = first.color
  // fork: after the first punishing move, the moved piece attacks >= 2 enemy pieces that are worth more or undefended (king counts)
  const attacked = []
  const probe = new Chess(ch.fen().replace(/ [wb] /, ` ${trapper} `).replace(/ (\S+) (\d+) (\d+)$/, ' - $2 $3'))
  try {
    for (const m of probe.moves({ square: first.to, verbose: true })) if (m.captured) attacked.push(m.captured)
  } catch {}
  const kingHit = ch.isCheck()
  const big = attacked.filter(t => VAL[t] > VAL[first.piece] || t === 'q' || t === 'r')
  if ((kingHit ? 1 : 0) + big.length >= 2) {
    mech.add(first.piece === 'n' ? 'knight-fork' : first.piece === 'b' ? 'bishop-fork' : first.piece === 'q' ? 'queen-fork' : first.piece === 'p' ? 'pawn-fork' : 'double-attack')
    if (kingHit && attacked.includes('q')) mech.add('royal-fork')
  }
  if (first.captured && first.piece !== 'p' && VAL[first.piece] > VAL[first.captured] && ['f7', 'f2'].includes(first.to)) mech.add('f7-f2-sacrifice')
  if (first.piece === 'b' && first.captured === 'p' && ['h7', 'h2'].includes(first.to) && first.san.includes('+')) mech.add('greek-gift')
  // walk the line for mate / king hunt / queen win
  let kingMoves = 0, mated = false, queenWon = false
  const line = new Chess(triggerFen + ' 0 1')
  punishSans.forEach((s, i) => { try { const m = line.move(s); if (m.color === victim && m.piece === 'k') kingMoves++; if (m.color === trapper && m.captured === 'q') queenWon = true; if (line.isCheckmate()) mated = true } catch {} })
  if (mated) {
    mech.add('opening-checkmate')
    const last = line.history({ verbose: true }).at(-1), k = line.board().flat().find(p => p && p.type === 'k' && p.color === victim)
    if (last.piece === 'n') { // smothered: every neighbour of the king is its own piece or the board edge
      const f = 'abcdefgh'.indexOf(k.square[0]), r = +k.square[1]; let free = 0
      for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) { if (!df && !dr) continue; const ff = f + df, rr = r + dr; if (ff < 0 || ff > 7 || rr < 1 || rr > 8) continue; const p = line.get('abcdefgh'[ff] + rr); if (!p || p.color !== victim) free++ }
      if (!free) mech.add('smothered-mate')
    }
    if ((last.piece === 'r' || last.piece === 'q') && (k.square[1] === '1' || k.square[1] === '8') && last.to[1] === k.square[1]) mech.add('back-rank-mate')
  }
  if (kingMoves >= 2) mech.add('king-hunt')
  if (queenWon && !mech.has('royal-fork')) mech.add('queen-trap')
  if (first.san.includes('+') && !mech.size) mech.add('check')
  if (!mech.size) mech.add('material-win')
  return [...mech]
}
function rewardOf(beforeFen, seqSans, trapper, vTrigger) {
  if (vTrigger >= 90000) return { reward: 'mate', mat: null }
  const ch = new Chess(beforeFen + ' 0 1'), base = material(ch), sign = trapper === 'w' ? 1 : -1
  const deltas = []
  for (const s of seqSans) { try { ch.move(s) } catch { break } deltas.push((material(ch) - base) * sign) }
  // conservative: the worse of the last two plies, so an unfinished exchange is not counted as a win
  const mat = deltas.length >= 2 ? Math.min(deltas.at(-1), deltas.at(-2)) : (deltas[0] ?? 0)
  const reward = mat >= 8 ? 'queen' : mat >= 5 ? 'rook' : mat >= 3 ? 'piece' : mat >= 2 ? 'exchange' : mat >= 1 ? 'pawn' : 'attack'
  return { reward, mat }
}

// ---------- candidate collection
const cands = new Map() // key: beforeFen|mistakeSan
const courseOfSlug = Object.fromEntries(SLUGS.map((s, i) => [s, i]))
const ALIAS = { vienna: 'vienna-gambit' }
function add(c) { const k = c.color + '|' + c.beforeFen + '|' + c.mistake; const old = cands.get(k); if (!old) cands.set(k, c); else if (c.origin === 'documented' && old.origin !== 'documented') cands.set(k, { ...old, ...c, mined: old }); else if (old.origin === 'documented' && c.origin !== 'documented') old.mined = c }

// (1) documented
const resDir = path.join(SRC, 'traps-research')
if (fs.existsSync(resDir)) for (const f of fs.readdirSync(resDir).filter(f => f.endsWith('.json'))) for (const t of readJson(path.join(resDir, f))) {
  // The literature names one move as "the mistake"; the engine decides which of the victim's moves in the
  // sequence is the decisive one. If the named move is not a confirmed error but a later (or slightly earlier)
  // victim move is blunder-sized, the trap is anchored there and the original claim is kept in `declared`.
  const seq = [...t.setup, t.mistake, ...t.punishment], d0 = t.setup.length
  const walk = new Chess(), info = []
  for (const san of seq) { const fen = fenKey(walk), turn = walk.turn(); const m = walk.move(san, { strict: true }); info.push({ fen, turn, san: m.san, loss: moveRec(fen, uciOf(m))?.loss ?? null }) }
  const victim = info[d0].turn, student = t.student === 'white' ? 'w' : 'b'
  let a = d0, reanchored
  if (!(info[d0].loss >= MISTAKE)) {
    let later = -1; for (let i = d0 + 2; i < info.length; i += 2) if (info[i].loss >= BIG) { later = i; break }
    let earlier = -1; for (let i = d0 - 2; i >= Math.max(0, d0 - 6); i -= 2) if (info[i].loss >= BIG) { earlier = i; break }
    const pick = later >= 0 ? later : earlier
    if (pick >= 0) { a = pick; reanchored = { declared: info[d0].san, declaredLoss: info[d0].loss == null ? null : Math.round(info[d0].loss), ply: d0 } }
  }
  const setup = info.slice(0, a).map(x => x.san), beforeFen = info[a].fen
  const slug = ALIAS[t.opening] || t.opening
  add({ id: t.id, origin: 'documented', named: !!t.named, name: t.name_ar, nameEn: t.name_en, course: slug, color: student,
    kind: t.kind === 'counter-trap' ? 'counter' : 'trap', setup, mistake: info[a].san, beforeFen, victim, reanchored,
    claimedPunish: info.slice(a + 1).map(x => x.san), claimedDefense: a === d0 ? (t.best_defense || null) : null, claimedMech: t.mechanism || [], whyEn: t.why_tempting || null,
    sources: t.sources || [], sourceChecked: !!t.source_checked, researchNotes: t.notes || null })
}
// (2) mined from the course graph + real games
courses.forEach((c, ci) => {
  const slug = SLUGS[ci], student = c.black ? 'b' : 'w'
  const firstPath = new Map() // fen -> shortest move list reaching it inside this course
  c.lines.forEach(l => { const ch = new Chess(); l.moves.forEach((san, p) => { const fen = fenKey(ch); if (!firstPath.has(fen)) firstPath.set(fen, l.moves.slice(0, p)); ch.move(san) }) })
  for (const [fen, setup] of firstPath) {
    const r = rec(fen); if (!r) continue
    const turn = fen.split(' ')[1], victimIsOpp = turn !== student
    const sn = stats[fen], gnode = graph.positions[fen]
    const moves = new Map() // san -> uci
    for (const [san, e] of Object.entries(gnode.moves)) if (e.courses.includes(ci)) moves.set(san, e.uci)
    if (sn) for (const san of Object.keys(sn.edges)) if (!moves.has(san)) { try { moves.set(san, uciOf(new Chess(fen + ' 0 1').move(san))) } catch {} }
    for (const [san, uci] of moves) {
      // loss measured the same way as for documented traps: value of the position before minus the value of the
      // position after the move (its own search, one ply deeper than the parent's line); parent's line as fallback
      const mr = moveRec(fen, uci)
      let child; try { const ch = new Chess(fen + ' 0 1'); ch.move(san); child = fenKey(ch) } catch { continue }
      const vb = valueFor(fen, turn), vc = valueFor(child, turn)
      const loss = vb != null && vc != null ? vb - vc : mr ? mr.loss : null
      if (loss == null || loss < MISTAKE) continue
      const fc = bandCounts(fen, san), pc = pooled(fc)
      const inLine = !!gnode.moves[san]?.courses.includes(ci)
      const share = pc && pc[0] >= 100 ? pc[1] / pc[0] : null
      if (victimIsOpp) {
        if (!inLine && !(share != null && share >= 0.02 && pc[1] >= 20)) continue
        add({ origin: 'mined', course: slug, color: student, kind: share != null && share >= 0.08 ? 'trap' : 'mistake', setup, mistake: san, beforeFen: fen, victim: turn, inLine })
      } else {
        if (!(share != null && share >= 0.05 && pc[1] >= 25)) continue   // the student's own popular error
        add({ origin: 'mined', course: slug, color: student, kind: 'counter', setup, mistake: san, beforeFen: fen, victim: turn, inLine })
      }
    }
  }
})

// ---------- verification + ranking
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const out = [], report = { dropped: [], counts: {} }
const usedIds = new Set()
for (const c of cands.values()) {
  const trapper = c.victim === 'w' ? 'b' : 'w'
  const chB = new Chess(c.beforeFen + ' 0 1'), mv = chB.move(c.mistake), triggerFen = fenKey(chB)
  const vBefore = valueFor(c.beforeFen, trapper), vTrigger = valueFor(triggerFen, trapper)
  const trig = cache.get(triggerFen)
  let status = 'unverified', why = []
  if (vBefore == null || vTrigger == null) why.push('engine analysis missing')
  const gain = vBefore != null && vTrigger != null ? vTrigger - vBefore : null
  // punishment line: engine PV at the trigger; a documented line is kept when its first move is as good
  let punish = [], punishNote = null, replies = [], punishBest = null
  if (trig && !trig.terminal) {
    const pv = sanLine(triggerFen, trig.lines[0].pv, 9)
    replies = topSan(triggerFen, 3)
    punish = pv
    if (c.claimedPunish?.length) {
      let claimedUci; try { claimedUci = uciOf(new Chess(triggerFen + ' 0 1').move(c.claimedPunish[0])) } catch {}
      const cr = claimedUci && moveRec(triggerFen, claimedUci)
      if (cr && cr.loss <= 60) { punish = c.claimedPunish; punishBest = sanLine(triggerFen, cr.pv, 9) }
      else if (cr) punishNote = `documented first move ${c.claimedPunish[0]} loses ${Math.round(cr.loss)} cp against the engine's ${trig.lines[0].san}; engine line shown`
      else punishNote = `documented first move ${c.claimedPunish[0]} not analysed; engine line shown`
    }
  } else if (trig?.terminal) punish = []
  else if (c.claimedPunish) punish = c.claimedPunish
  // further errors by the victim inside the shown punishment (a documented line often needs the victim to keep
  // cooperating): each one is listed with the engine's better defence so the app never calls the line "forced"
  const coop = []
  if (punish.length) { const ch = new Chess(triggerFen + ' 0 1')
    punish.forEach((san, i) => { const fen = fenKey(ch); let m; try { m = ch.move(san) } catch { return }
      if (i % 2 === 0) return
      const r = moveRec(fen, uciOf(m)), top = rec(fen)?.lines?.[0]
      if (r && r.loss >= 100 && top) coop.push({ i, san: m.san, loss: Math.min(Math.round(r.loss), 10000), better: top.san }) }) }
  if (gain != null) {
    const confirmed = gain >= MISTAKE && (c.kind === 'counter' || vTrigger >= CLEAR)
    if (confirmed) status = 'verified'
    else if (gain >= 50) { status = 'weak'; why.push(`a real but small error: it costs ${Math.round(gain)} cp and leaves the trapper at ${Math.round(vTrigger)} cp`) }
    else { status = 'refuted'; why.push(`engine does not confirm the mistake: value before ${Math.round(vBefore)}, after it ${Math.round(vTrigger)} (trapper's side, cp)`) }
  }
  if (c.origin === 'mined' && status !== 'verified') { report.dropped.push({ course: c.course, mistake: c.mistake, why }); continue }
  if (c.reanchored) why.push(`literature names ${c.reanchored.declared} as the mistake (engine loss ${c.reanchored.declaredLoss ?? 'n/a'} cp); the decisive error per engine is ${c.mistake}`)
  // setup soundness: worst loss among the trapper's own setup moves
  let setupLoss = 0, setupKnown = true
  { const ch = new Chess(); for (const san of c.setup) { const fen = fenKey(ch), turn = ch.turn(); const m = ch.move(san); if (turn === trapper) { const r = moveRec(fen, uciOf(m)); if (r) setupLoss = Math.max(setupLoss, r.loss); else setupKnown = false } } }
  const fc = bandCounts(c.beforeFen, c.mistake), pc = pooled(fc)
  const share = pc && pc[0] >= 100 ? pc[1] / pc[0] : null
  const foundCounts = punish.length ? bandCounts(triggerFen, punish[0]) : null, pf = pooled(foundCounts)
  const foundShare = pf && pf[0] >= 30 ? pf[1] / pf[0] : null
  const enginePv = trig && !trig.terminal ? sanLine(triggerFen, trig.lines[0].pv, 10) : punish
  const { reward, mat } = status === 'verified' ? rewardOf(c.beforeFen, [c.mistake, ...(enginePv.length >= punish.length ? enginePv : punish)], trapper, vTrigger) : { reward: null, mat: null }
  const mechAuto = punish.length ? detectMechanisms(triggerFen, punish, c.victim) : []
  const mech = [...new Set([...(c.claimedMech || []).filter(m => MECH[m]), ...mechAuto])]
  // position after the first punishing move (for the victim's best resistance)
  let resist = []
  if (punish.length) { const ch = new Chess(triggerFen + ' 0 1'); ch.move(punish[0]); resist = topSan(fenKey(ch), 3) }
  // what if the victim does NOT fall for it: the position after the best defence, the trapper's best moves there,
  // and whether the trap's own punishing move would be an error in that look-alike position (false-positive exercise)
  let avoided = null
  { const best = rec(c.beforeFen)?.lines[0]
    if (best) { const ch = new Chess(c.beforeFen + ' 0 1'); ch.move(best.san); const fen = fenKey(ch)
      avoided = { san: best.san, id: posId(fen), fen, best: topSan(fen, 3), decoy: null }
      if (punish[0]) { try { const m = new Chess(fen + ' 0 1').move(punish[0]); const r = moveRec(fen, uciOf(m)); if (r) avoided.decoy = { san: m.san, loss: Math.round(r.loss), refute: sanLine(fen, r.pv, 5).slice(1) } } catch {} } } }
  // tier
  let tier = null, tierWhy = ''
  if (c.kind !== 'counter') {
    if (status === 'refuted') { tier = 'R'; tierWhy = 'المحرك ما أكّد إنو الغلطة بتخسر — للتوعية بس' }
    else if (status === 'unverified') { tier = null; tierWhy = 'ما في تحليل محرك كافي' }
    else if (status === 'weak') { tier = null; tierWhy = 'غلطة صغيرة: بتعطيك أفضلية خفيفة مو ربح' }
    else if (vBefore <= -150) { tier = 'R'; tierWhy = 'التحضير نفسو خسران إذا الخصم لعب صح' }
    else if (vBefore <= -70 || setupLoss > 100) { tier = 'C'; tierWhy = 'التحضير فيه مخاطرة واضحة إذا الخصم ما وقع' }
    else if (vBefore >= -30 && setupLoss <= 50 && (vTrigger >= WINNING) && share != null && share >= 0.05 && pc[0] >= 200) { tier = 'S'; tierWhy = 'تحضير سليم + غلطة شائعة فعلاً + ربح كبير' }
    else if (share != null && share >= 0.02) { tier = 'A'; tierWhy = 'تحضير معقول وغلطة بتصير بالمباريات الحقيقية' }
    else { tier = 'B'; tierWhy = share == null ? 'مثبت بالمحرك، بس تكرار الغلطة غير معروف من العيّنة' : 'مثبت بالمحرك، بس الغلطة نادرة بالعيّنة' }
  }
  // composite score (weights from the brief). Unknown frequency is excluded and the rest renormalised.
  let score = null, stars = null
  if (status === 'verified') {
    const depth = Math.min(rec(c.beforeFen)?.depth ?? 0, trig?.depth ?? 0)
    const sound = clamp((vBefore + 150) / 150) * (setupLoss <= 50 ? 1 : setupLoss <= 100 ? 0.75 : 0.5)
    const freq = share == null ? null : clamp(share / 0.25)
    const rew = vTrigger >= 90000 ? 1 : clamp(vTrigger / 900)
    const gap = trig && !trig.terminal && trig.lines[1] ? scoreFor(trig.lines[0], trapper === 'w') - scoreFor(trig.lines[1], trapper === 'w') : 0
    const firstQuiet = punish[0] && !/[x+#]/.test(punish[0])
    const simple = foundShare != null ? clamp(foundShare) : clamp(0.75 - (gap > 200 ? 0.2 : 0) - (firstQuiet ? 0.25 : 0) - Math.max(0, punish.length - 5) * 0.03)
    const safety = clamp((vBefore + 200) / 250)
    const evidence = clamp((c.origin === 'documented' ? (c.sourceChecked ? 0.35 : 0.15) : 0.25) + (pc ? (pc[0] >= 200 ? 0.35 : pc[0] >= 50 ? 0.2 : 0.05) : 0) + (depth >= 22 ? 0.3 : depth >= 18 ? 0.2 : 0.05))
    const w = { sound: 25, freq: 20, reward: 20, simple: 15, safety: 10, evidence: 10 }, v = { sound, freq, reward: rew, simple, safety, evidence }
    let num = 0, den = 0; for (const k of Object.keys(w)) if (v[k] != null) { num += w[k] * v[k]; den += w[k] }
    score = { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x == null ? null : +x.toFixed(2)])), total: Math.round(100 * num / den), freqKnown: freq != null, simpleFrom: foundShare != null ? 'measured' : 'heuristic' }
    const st = x => x == null ? null : Math.max(1, Math.round(x * 5))
    stars = { effect: st(rew), freq: st(freq), safety: st(safety), difficulty: st(1 - simple), confidence: st(evidence) }
  }
  // id + automatic Arabic name for mined entries (replaced by curated text when data-src/traps-text/<id>.json exists)
  // Mined ids are a pure function of (course, position before the mistake, mistake): the 4-character suffix comes from the
  // position id, so an entry keeps its id (and its written explanation and the user's progress) whatever else is in the build.
  let id = c.id || `${c.course}-${c.setup.length + 1}-${c.mistake.replace(/[+#]/g, '').replace(/=/g, '').toLowerCase()}-${posId(c.beforeFen).slice(1, 5)}`
  while (usedIds.has(id)) id += 'x'
  usedIds.add(id)
  const moveNo = Math.floor(c.setup.length / 2) + 1
  const autoName = c.name || `${c.kind === 'counter' ? 'انتبه من' : 'عقاب'} ${moveNo}${c.victim === 'b' ? '…' : '.'}${c.mistake}`
  const txt = {} // curated text is merged (and validated) after all records are built — see below
  const depthBefore = rec(c.beforeFen)?.depth ?? null
  out.push({
    id, name: txt.name || autoName, nameEn: c.nameEn || null, named: !!c.named, course: c.course, color: c.color, kind: c.kind, origin: c.mined ? 'documented+mined' : c.origin,
    setup: c.setup, mistake: c.mistake, punish, defense: rec(c.beforeFen)?.lines[0].san ?? c.claimedDefense, claimedDefense: c.claimedDefense || undefined,
    before: { id: posId(c.beforeFen), fen: c.beforeFen }, trigger: { id: posId(triggerFen), fen: triggerFen },
    mech, reward, mat, ev: { before: ev3(c.beforeFen), mistake: ev3(triggerFen) }, vBefore: vBefore == null ? null : Math.max(-10000, Math.min(10000, vBefore)), vTrigger: vTrigger == null ? null : Math.max(-10000, Math.min(10000, vTrigger)),
    mateIn: trig && !trig.terminal && trig.lines[0].mateW != null ? Math.abs(trig.lines[0].mateW) : trig?.terminal === 'checkmate' ? 0 : null,
    gain: gain == null || Math.abs(gain) > 20000 ? null : Math.round(gain), defenses: topSan(c.beforeFen, 3), replies, resist,
    forced: status === 'verified' && vTrigger >= BIG, size: vTrigger == null ? null : vTrigger >= 90000 ? 'mate' : vTrigger >= WINNING ? 'winning' : vTrigger >= BIG ? 'clear' : vTrigger >= CLEAR ? 'edge' : 'none',
    reanchored: c.reanchored, setupLoss: setupKnown ? Math.round(setupLoss) : null, depth: depthBefore,
    coop: coop.length ? coop : undefined, punishBest: punishBest && punishBest.join(' ') !== punish.join(' ') ? punishBest : undefined,
    avoided, freq: fc, found: foundCounts, tier, tierWhy, score, stars,
    why: txt.why || null, steps: txt.steps || null, story: txt.story || null, recover: txt.recover || null, pattern: txt.pattern || null,
    sources: c.sources || [], sourceChecked: c.origin === 'documented' ? c.sourceChecked : undefined, games: [], status, statusWhy: [...why, punishNote].filter(Boolean),
  })
}
// curated Arabic text is merged only when every move it mentions belongs to the record as built now (after a deeper engine
// pass the shown punishment can change; a text written for the old line must not be shown next to the new one)
report.staleText = []
for (const r of out) {
  const t = textOf(r.id); if (!t) continue
  if (textFits(r, t)) Object.assign(r, { name: t.name || r.name, why: t.why || null, steps: t.steps || null, story: t.story || null, recover: t.recover || null, pattern: t.pattern || null })
  else report.staleText.push(r.id)
}
out.sort((a, b) => (b.score?.total ?? -1) - (a.score?.total ?? -1))
const by = (k) => out.reduce((a, t) => (a[t[k]] = (a[t[k]] || 0) + 1, a), {})
report.counts = { total: out.length, byKind: by('kind'), byStatus: by('status'), byTier: by('tier'), byCourse: by('course'), byOrigin: by('origin') }
writeJson(path.join(OUT, 'traps.json'), { version: new Date().toISOString().slice(0, 10), weights: { sound: 25, freq: 20, reward: 20, simple: 15, safety: 10, evidence: 10 }, mechanisms: MECH, traps: out })
writeJson(path.join(SRC, 'traps-report.json'), report, true)
console.log(JSON.stringify(report.counts, null, 1))
console.log('dropped mined (not confirmed by engine):', report.dropped.length)

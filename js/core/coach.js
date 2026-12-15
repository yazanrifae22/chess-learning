// Syrian-Arabic coach: physical move descriptions (relative to the screen) and position-specific explanations.
// Every sentence is derived from the real position (chess.js + overlays.js); anything not computable is left unsaid.
import { Chess } from '../../vendor/chess.js'
import * as O from './overlays.js'

const opp = c => (c === 'w' ? 'b' : 'w')
const FILES = 'abcdefgh'
const fi = s => FILES.indexOf(s[0])
const ri = s => +s[1] - 1
const AD = '0123456789'
export const ad = n => String(n).replace(/\d/g, d => AD[d]).replace('.', '٫')
const S = s => `<bdi dir="ltr">${s}</bdi>`
const PR = s => `(${S(s)})`
const CNT = [null, 'مربع', 'مربعين', 'تلات مربعات', 'أربع مربعات', 'خمس مربعات', 'ست مربعات', 'سبع مربعات']
const ORD = [null, 'الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس', 'السابع', 'التامن']
const THEIR_POSS = { p: 'بيدقه', n: 'حصانه', b: 'فيله', r: 'رخّه', q: 'وزيره', k: 'ملكه' }
const MINE = { p: 'بيدقك', n: 'حصانك', b: 'فيلك', r: 'رخّك', q: 'وزيرك', k: 'ملكك' }
const NAMES = { p: ['بيدق', 'بيدقين', 'بيادق'], n: ['حصان', 'حصانين', 'أحصنة'], b: ['فيل', 'فيلين', 'فيلة'],
  r: ['رخ', 'رخّين', 'رخاخ'], q: ['وزير', 'وزيرين', 'وزراء'], k: ['ملك', 'ملكين', 'ملوك'] }
const HOME = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] }
const CENTRE = ['d4', 'e4', 'd5', 'e5']
const VAL = O.VALUE

export const sectionTitles = {
  what: 'شو تعمل؟', why: 'ليش عم نعمل هيك؟', threat: 'شو عم يحاول الخصم يعمل؟', trap: 'وين الفخ؟',
  careful: 'شو لازم تنتبه عليه؟', alt: 'شو بصير إذا لعبت غيرها؟', next: 'شو بصير بعد هالحركة؟', memo: 'كيف تحفظها؟'
}

export function pieceName(type, { count = 1, definite = false } = {}) {
  const n = NAMES[type]
  if (!n) return ''
  const w = count === 2 ? n[1] : count >= 3 && count <= 10 ? n[2] : n[0]
  return definite ? 'ال' + w : w
}

export function evalPhrase(v) {
  if (v === null || v === undefined) return 'التقييم غير معروف'
  if (typeof v === 'object') {
    if (v.mate !== null && v.mate !== undefined) {
      const n = Math.abs(v.mate)
      const w = n === 1 ? 'بنقلة واحدة' : `بـ${ad(n)} نقلات`
      return v.mate > 0 ? `في كش مات إلك ${w}` : `الخصم عنده كش مات ${w}`
    }
    v = v.cp
    if (v === null || v === undefined) return 'التقييم غير معروف'
  }
  const a = Math.abs(v), mine = v >= 0
  if (a < 30) return 'الوضع متعادل تقريباً'
  if (a < 80) return mine ? 'أفضلية صغيرة إلك' : 'أفضلية صغيرة للخصم'
  if (a < 200) return mine ? 'أفضلية واضحة إلك' : 'أفضلية واضحة للخصم'
  if (a < 500) return mine ? 'أفضلية كبيرة إلك' : 'أفضلية كبيرة للخصم'
  return mine ? 'وضع رابح' : 'وضع خاسر'
}
const studentEval = (e, color) => {
  if (!e) return null
  if (e[1] !== null && e[1] !== undefined) return { mate: color === 'w' ? e[1] : -e[1] }
  if (e[0] === null || e[0] === undefined) return null
  return color === 'w' ? e[0] : -e[0]
}

// ---------- screen geometry ----------
const sgn = o => (o === 'b' ? -1 : 1)
const screenX = (sq, o) => (o === 'b' ? 7 - fi(sq) : fi(sq))
const relRank = (sq, color) => (color === 'w' ? ri(sq) : 7 - ri(sq))
const dirX = dx => (dx > 0 ? 'عاليمين' : 'عاليسار')
const dirY = dy => (dy > 0 ? 'لفوق' : 'لتحت')
function delta(from, to, o) { const s = sgn(o); return { dx: (fi(to) - fi(from)) * s, dy: (ri(to) - ri(from)) * s } }
const cnt = n => CNT[n] || `${ad(n)} مربعات`
const piecesOf = (ch, type, color) => ch.board().flat().filter(p => p && p.type === type && p.color === color).map(p => p.square)

// which of several same-kind pieces: by where it stands on the screen
function identOf(ch, type, color, sq, o) {
  const same = piecesOf(ch, type, color)
  if (same.length < 2) return ''
  const mine = screenX(sq, o), xs = same.map(s => screenX(s, o))
  if (xs.filter(x => x === mine).length === 1) {
    const d = [...new Set(xs)].sort((a, b) => a - b), i = d.indexOf(mine)
    return ' اللي ' + (i === 0 ? 'عاليسار' : i === d.length - 1 ? 'عاليمين' : 'بالنص')
  }
  const tied = same.filter(s => screenX(s, o) === mine).sort((a, b) => relRank(a, color) - relRank(b, color))
  const i = tied.indexOf(sq)
  return ' اللي ' + (i === 0 ? 'ورا' : i === tied.length - 1 ? 'قدّام' : 'بالنص')
}
// "the pawn in front of your king" / "the pawn on the 4th column from the left"
function pawnWho(ch, sq, color, persp, o) {
  const own = color === persp
  const base = own ? 'البيدق' : 'بيدق الخصم'
  const back = sq[0] + (color === 'w' ? '1' : '8')
  const bp = sq[1] === (color === 'w' ? '2' : '7') ? ch.get(back) : null
  if (bp && bp.color === color && bp.type !== 'p') {
    return `${base} اللي قدّام ${own ? MINE[bp.type] : THEIR_POSS[bp.type]}${identOf(ch, bp.type, color, back, o)}`
  }
  let t = `${base} اللي بالعمود ${ORD[screenX(sq, o) + 1]} من عاليسار`
  const same = piecesOf(ch, 'p', color).filter(s => s[0] === sq[0])
  if (same.length > 1) {
    const sorted = same.sort((a, b) => relRank(a, color) - relRank(b, color))
    t += sorted.indexOf(sq) === 0 ? ' (اللي ورا)' : ' (اللي قدّام)'
  }
  return t
}
function whoAt(ch, sq, persp, o) { // noun phrase for the piece on sq, relative to the student
  const p = ch.get(sq)
  if (!p) return ''
  return capName(p.type, p.color, persp) // the square in parentheses says which one
}
const refAt = (ch, sq, persp, o) => `${whoAt(ch, sq, persp, o)} ${PR(sq)}`
const capName = (type, color, persp) => (color === persp ? MINE[type] : `${NAMES[type][0]} الخصم`)

// ---------- describeMove ----------
export function describeMove(fen, san, { orientation = 'w', perspective } = {}) {
  const persp = perspective || orientation
  let ch, m
  try { ch = new Chess(fen); m = new Chess(fen).move(san) } catch (e) { return '' }
  if (!m) return ''
  const student = m.color === persp
  const { dx, dy } = delta(m.from, m.to, orientation)
  const t = m.piece
  const sanTxt = ` ${PR(m.san)}`
  const X = m.captured ? capName(m.captured, opp(m.color), persp) : null
  const ep = m.flags.includes('e')
  let body = ''
  const id = t === 'p' ? '' : identOf(ch, t, m.color, m.from, orientation)
  const eat = X ? (student ? ` وكُل فيه ${X}` : ` وبياكل ${X}`) : ''
  const nm = student ? MINE[t] : `${NAMES[t][0]} الخصم`
  const diagDir = `${dirY(dy)} ${dirX(dx)}`
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  const straight = dx === 0 ? dirY(dy) : dirX(dx)
  if (m.flags.includes('k') || m.flags.includes('q')) {
    const king = m.flags.includes('k')
    const side = king ? 'عالقصير' : 'عالطويل'
    const rookSide = dirX(dx)
    const kingPart = `الملك بيمشي مربعين صوب الرخ اللي ${rookSide}`
    const rookPart = king ? 'والرخ بينط لجنبه' : 'والرخ بيقطع تلات مربعات وبيصير ع الجنب التاني من الملك'
    body = student ? `بيّت ${side}: ${kingPart}، ${rookPart}` : `الخصم بيّت ${side}: ملكه بيمشي مربعين صوب الرخ اللي ${rookSide}، ${rookPart}`
  } else if (t === 'n') {
    const d = Math.abs(dy) === 2 ? `${CNT[2]} ${dirY(dy)} و${CNT[1]} ${dirX(dx)}` : `${CNT[2]} ${dirX(dx)} و${CNT[1]} ${dirY(dy)}`
    body = student ? `شايف ${nm}${id}؟ نط فيه ${d}${eat}` : `${nm}${id} بينط ${d}${eat}`
  } else if (t === 'p') {
    const ref = pawnWho(ch, m.from, m.color, persp, orientation)
    const promo = m.promotion ? ` ${student ? 'وحوّله' : 'وبيحوّله'} ${pieceName(m.promotion)}` : ''
    if (ep) {
      body = student
        ? `${ref}: مشّيه قطري مربع ${diagDir} وكُل بيدق الخصم اللي صار جنبك «بالمرور» (en passant)`
        : `${ref} بيمشي قطري مربع ${diagDir} وبياكل بيدقك اللي جنبو «بالمرور» (en passant)`
    } else if (m.captured) {
      body = student ? `${ref}: مشّيه قطري مربع ${diagDir}${eat}${promo}` : `${ref} بيمشي قطري مربع ${diagDir}${eat}${promo}`
    } else {
      body = student ? `ادفع ${ref} ${cnt(n)} ${dirY(dy)}${promo}` : `${ref} بيتقدّم ${cnt(n)} ${dirY(dy)}${promo}`
    }
  } else if (t === 'b') {
    body = student ? `مشّي ${nm}${id} بالورب ${cnt(n)} ${diagDir}${eat}` : `${nm}${id} بيمشي بالورب ${cnt(n)} ${diagDir}${eat}`
  } else if (t === 'r') {
    body = student ? `حرّك ${nm}${id} ${cnt(n)} ${straight}${eat}` : `${nm}${id} بيتحرك ${cnt(n)} ${straight}${eat}`
  } else if (t === 'q') {
    const way = dx !== 0 && dy !== 0 ? `بالورب ${cnt(n)} ${diagDir}` : `${cnt(n)} ${straight}`
    body = student ? `حرّك ${nm} ${way}${eat}` : `${nm} بيتحرك ${way}${eat}`
  } else { // king
    const way = dx !== 0 && dy !== 0 ? `بالورب ${cnt(1)} ${diagDir}` : `${cnt(1)} ${straight}`
    body = student ? `مشّي ${nm} ${way}${eat}` : `${nm} بيمشي ${way}${eat}`
  }
  let tail = ''
  if (m.san.endsWith('#')) tail = student ? ' — كش مات!' : ' — كش مات عليك!'
  else if (m.san.endsWith('+')) tail = student ? ' — وهيك بتعمل كش' : ' — وبيعمل كش على ملكك'
  return `${body}${sanTxt}${tail}`
}

// short form: "الحصان اللي عاليمين (Nf3)"
function brief(fen, san, o, persp) {
  let ch, m
  try { ch = new Chess(fen); m = new Chess(fen).move(san) } catch (e) { return '' }
  if (!m) return ''
  const student = m.color === persp
  let who
  if (m.flags.includes('k') || m.flags.includes('q')) who = `التبييت ${m.flags.includes('k') ? 'القصير' : 'الطويل'}`
  else if (m.piece === 'p') who = pawnWho(ch, m.from, m.color, persp, o)
  else who = (student ? 'ال' + NAMES[m.piece][0] : `${NAMES[m.piece][0]} الخصم`) + identOf(ch, m.piece, m.color, m.from, o)
  const eat = m.captured ? ` بياكل ${capName(m.captured, opp(m.color), persp)}` : ''
  return `${who}${eat} ${PR(m.san)}`
}

// ---------- facts ----------
function bestShot(ch, color) {
  let best = null, bs = 0
  for (const m of O.legalMoves(ch, color)) {
    const mate = m.san.endsWith('#'), check = m.san.endsWith('+')
    let sc = 0, see = 0
    if (mate) sc = 1000
    else {
      if (m.captured) { see = O.see(ch, m); if (see > 0) sc = see * 10 + (check ? 5 : 0) }
      if (!sc && check) sc = 1
    }
    if (sc > bs) { bs = sc; best = { san: m.san, from: m.from, to: m.to, piece: m.piece, captured: m.captured || null, see, check, mate } }
  }
  return best
}
const keyOf = p => `${p.pinned}${p.by}${p.to}`
const sameSq = (a, b) => a === b

export function facts(fen, san) {
  const b0 = new Chess(fen)
  const b1 = new Chess(fen)
  const mv = b1.move(san)
  if (!mv) throw new Error('illegal move ' + san)
  const me = mv.color, en = opp(me)
  const F = { san: mv.san, color: me, piece: mv.piece, from: mv.from, to: mv.to }
  const gives = mv.san.endsWith('+') || mv.san.endsWith('#')
  F.check = gives; F.mate = mv.san.endsWith('#')
  F.castles = mv.flags.includes('k') ? 'k' : mv.flags.includes('q') ? 'q' : null
  F.promotion = mv.promotion || null
  F.enPassant = mv.flags.includes('e')
  // capture
  F.captures = null
  if (mv.captured) {
    const sq = F.enPassant ? mv.to[0] + mv.from[1] : mv.to
    const rec = O.legalCapturersOf(b1, mv.to, en)
    const see = O.see(b0, mv)
    F.captures = { type: mv.captured, square: sq, free: rec.length === 0, recapturedBy: rec, see,
      verdict: rec.length === 0 ? 'free' : see > 0 ? 'wins' : see === 0 ? 'even' : 'sacrifice' }
  }
  // development / centre
  F.develops = (mv.piece === 'n' || mv.piece === 'b') && HOME[me].includes(mv.from)
  const attAfter = O.attacksFrom(b1, mv.to), attBefore = O.attacksFrom(b0, mv.from)
  const reach = attAfter.filter(s => { const p = b1.get(s); return !(p && p.color === me) })
  F.reach = reach
  F.centre = { occupies: CENTRE.includes(mv.to) ? mv.to : null, attacks: attAfter.filter(s => CENTRE.includes(s)),
    newAttacks: attAfter.filter(s => CENTRE.includes(s) && !attBefore.includes(s)) }
  // what the moved piece now can legally capture
  const myBefore = new Set(O.legalMoves(b0, me).filter(m => m.captured).map(m => m.to))
  F.newlyAttacked = O.legalMoves(b1, me).filter(m => m.from === mv.to && m.captured && !m.flags.includes('e')).map(m => {
    const defs = O.defendersOf(b1, m.to, en)
    const geo = O.attackersOf(b1, m.to, en)
    return { square: m.to, type: m.captured, undefended: !defs.length, onlyKing: defs.length === 1 && defs[0].type === 'k', defenders: defs.length,
      kingCannotRecapture: !defs.length && geo.some(g => g.type === 'k'), attackerType: mv.piece,
      supported: O.defendersOf(b1, m.to, me).filter(d => d.square !== mv.to).length > 0,
      moreValuable: VAL[m.captured] > VAL[mv.piece === 'p' && mv.promotion ? mv.promotion : mv.piece], see: O.see(b1, m), wasAttacked: myBefore.has(m.to) }
  }).sort((a, c) => VAL[c.type] - VAL[a.type])
  const beforeKeys = new Set(O.legalMoves(b0, me).filter(m => m.captured).map(m => m.from + m.to))
  F.discovered = O.legalMoves(b1, me).filter(m => m.captured && m.from !== mv.to && !beforeKeys.has(m.from + m.to) && m.from !== mv.from)
    .map(m => ({ from: m.from, to: m.to, type: m.piece, captured: m.captured }))
  // fork
  const fk = O.forks(b0, mv.san).filter(f => f.piece.color === me)
  F.fork = fk.length ? fk[0] : null
  // pins
  const p0 = O.pins(b0), p1 = O.pins(b1)
  const k0 = new Set(p0.map(keyOf)), k1 = new Set(p1.map(keyOf))
  F.pinCreated = p1.filter(p => p.color === en && !k0.has(keyOf(p)) && (p.absolute || VAL[p.toType] >= 5))
  F.pinBroken = p0.filter(p => p.color === me && !k1.has(keyOf(p)) && p.pinned !== mv.from)
  F.pinAgainstMe = p1.filter(p => p.color === me && !k0.has(keyOf(p)))
  // defends
  F.defends = []
  for (const row of b1.board()) for (const p of row) {
    if (!p || p.color !== me || p.type === 'k' || p.square === mv.to) continue
    if (!O.legalCapturersOf(b1, p.square, en).length) continue
    const def1 = O.defendersOf(b1, p.square, me).map(d => d.square)
    if (!def1.includes(mv.to)) continue
    const def0 = O.defendersOf(b0, p.square, me).map(d => d.square)
    F.defends.push({ square: p.square, type: p.type, wasDefended: def0.length > 0 && !(def0.length === 1 && def0[0] === mv.from) ? true : def0.filter(s => s !== mv.from).length > 0 })
  }
  // escapes an attack
  const hang0 = O.hanging(b0), hang1 = O.hanging(b1)
  const wasH = hang0.find(h => h.square === mv.from && h.piece.color === me)
  F.escapesAttack = !!wasH && !hang1.some(h => h.square === mv.to)
  F.escapedFrom = wasH ? wasH.attackers.map(a => ({ square: a.square, type: a.type })) : []
  F.escapedReason = wasH ? wasH.reason : null
  // blocks
  const own = [], enemy = []
  const dirTo = (a, c) => { const x = fi(c) - fi(a), y = ri(c) - ri(a); return (x === 0 || y === 0 || Math.abs(x) === Math.abs(y)) ? [Math.sign(x), Math.sign(y)] : null }
  const walk = (ch, from, d, stop) => { // first piece strictly beyond `stop` along d
    let x = fi(stop) + d[0], y = ri(stop) + d[1]
    while (x >= 0 && x < 8 && y >= 0 && y < 8) { const p = ch.get(FILES[x] + (y + 1)); if (p) return { square: FILES[x] + (y + 1), type: p.type, color: p.color }; x += d[0]; y += d[1] }
    return null
  }
  const clearBetween = (ch, a, c) => {
    const d = dirTo(a, c); if (!d) return false
    let x = fi(a) + d[0], y = ri(a) + d[1]
    while (FILES[x] + (y + 1) !== c) { if (ch.get(FILES[x] + (y + 1))) return false; x += d[0]; y += d[1] }
    return true
  }
  for (const row of b1.board()) for (const p of row) {
    if (!p || !'brq'.includes(p.type) || p.square === mv.to) continue
    const d = dirTo(p.square, mv.to)
    if (!d || (p.type === 'b' && (d[0] === 0 || d[1] === 0)) || (p.type === 'r' && d[0] !== 0 && d[1] !== 0)) continue
    if (!clearBetween(b1, p.square, mv.to)) continue
    const beyond = walk(b1, p.square, d, mv.to)
    if (!beyond) continue
    if (p.color === me && beyond.color === en) own.push({ slider: p.square, sliderType: p.type, blocker: mv.to, target: beyond.square, targetType: beyond.type })
    if (p.color === en && beyond.color === me) {
      const before = O.attackersOf(b0, beyond.square, en).some(a => a.square === p.square)
      if (before) enemy.push({ slider: p.square, sliderType: p.type, blocker: mv.to, target: beyond.square, targetType: beyond.type })
    }
  }
  F.blocksLine = own.length || enemy.length ? { own, enemy } : null
  // opens a line for a friendly slider
  F.opensLine = []
  for (const row of b1.board()) for (const p of row) {
    if (!p || p.color !== me || !'brq'.includes(p.type) || p.square === mv.to) continue
    const a0 = O.attacksFrom(b0, p.square), a1 = O.attacksFrom(b1, p.square)
    const gained = a1.filter(s => !a0.includes(s))
    if (!gained.length || F.castles) continue
    const d = dirTo(p.square, mv.from)
    const end = d ? walk(b1, p.square, d, mv.from) : null
    const hits = gained.filter(s => { const q = b1.get(s); return q && q.color === en }).map(s => ({ square: s, type: b1.get(s).type, legal: O.legalCapturersOf(b1, s, me).some(c => c.square === p.square) }))
    F.opensLine.push({ slider: p.square, type: p.type, gained, diagonal: d ? d[0] !== 0 && d[1] !== 0 : false, end,
      fullyOpen: !end || end.color === en, blocker: end && end.color === me ? end : null, hits })
  }
  // hanging after the move
  F.leavesHanging = hang1.filter(h => h.piece.color === me).map(h => ({ square: h.square, type: h.piece.type, reason: h.reason, attackers: h.attackers.map(a => ({ square: a.square, type: a.type })),
    already: hang0.some(g => g.piece.color === me && g.piece.type === h.piece.type && (g.square === h.square || (h.square === mv.to && g.square === mv.from))) }))
  F.hangingEnemy = hang1.filter(h => h.piece.color === en).map(h => ({ square: h.square, type: h.piece.type, reason: h.reason }))
  // best follow-up if the opponent passes
  F.threatNext = gives ? null : bestShot(b1, me)
  F.mobility = reach.length
  return F
}

// ---------- shared helpers for explain ----------
function bandRow(stats, band) {
  if (!stats) return null
  const keys = Object.keys(stats).map(Number).sort((a, b) => a - b)
  if (!keys.length) return null
  const want = Number(band)
  let k = keys.includes(want) ? want : [...keys].reverse().find(x => x <= want) || keys[0]
  const r = stats[String(k)]
  return r ? { band: k, total: r[0], rows: r[1] } : null
}
const pct = (row, san, total) => { const r = row.find(x => x[0] === san); return r && total ? (r[1] / total) * 100 : null }
const sampleNote = total => (total < 100 ? ` (العيّنة صغيرة: ${ad(total)} لعبة بس)` : '')
const pctNote = (p, total) => `(${ad(Math.round(p))}٪${total < 100 ? ` — العيّنة صغيرة: ${ad(total)} لعبة بس` : ''})`
const arList = arr => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join('، ') + ' و' + arr[arr.length - 1])
const defNote = (b, sq, color) => {
  const d = O.defendersOf(b, sq, color)
  if (!d.length) return O.attackersOf(b, sq, color).some(g => g.type === 'k') ? 'والملك لوحدو بيحميه بس ما بيقدر يرجّع ياكل لأنو المربع مضروب من قطعة تانية' : 'وما حدا بيحميه'
  if (d.length === 1 && d[0].type === 'k') return 'وما بيحميه غير الملك'
  return `وهو محمي ${d.length === 1 ? 'ب' + NAMES[d[0].type][0] : d.length === 2 ? 'بقطعتين' : 'بـ' + ad(d.length) + ' قطع'}`
}
const pts = n => (n === 1 ? 'نقطة' : n === 2 ? 'نقطتين' : `${ad(n)} نقاط`)
const loseTxt = l => `حوالي ${ad((l / 100).toFixed(1))} بيدق`

// one honest sentence about a legal capture threat of the moved piece
function attackLine(t, b, me, persp, moverName, withSq = true) {
  const en = opp(me)
  const tn = `${capName(t.type, en, persp)}${withSq ? ' ' + PR(t.square) : ''}`
  if (t.see > 0 && t.undefended) return `${moverName} بيهدّد ياكل ${tn} ${defNote(b, t.square, en)}`
  if (t.see > 0) {
    const why = VAL[t.type] > VAL[t.attackerType] ? `لأنو ${NAMES[t.type][0]} أغلى من ${NAMES[t.attackerType][0]}` : 'لأنو القطعة اللي بتاكل فيها محميّة'
    return `${moverName} بيهدّد ياكل ${tn}: وإذا رجّع الخصم أكل، بترجع تاكل وبتطلع رابح ${pts(t.see)} (${why})`
  }
  if (t.see === 0) return `${moverName} بيضرب ${tn} بس لو أكلو بتصير مبادلة متكافئة`
  return `${moverName} بيضرب ${tn} ${defNote(b, t.square, en)}، فالأكل مو رابح (بيرجّع يتاخد)`
}

function whySentences(F, env) {
  const { b1, student, persp, mv } = env
  const out = []
  const add = (p, text, neg = false, th = false) => out.push({ p, text, neg, th })
  const me = F.color, en = opp(me)
  const mover = capName(F.piece, me, persp)
  const moverRef = `${mover} ${PR(F.to)}`
  if (F.mate) add(0, 'كش مات: الملك ما عاد عنده أي نقلة قانونية بتنقذو.')
  if (F.captures) {
    const c = F.captures, cn = capName(c.type, en, persp)
    const rec = c.recapturedBy[0]
    const recN = rec ? capName(rec.type, en, persp) : ''
    const eaten = student ? 'أكلت' : 'الخصم أكل'
    if (c.verdict === 'free') add(1, `${eaten} ${cn} وما في قطعة بتقدر تردّ تاكل ${mover} بعدها، يعني الأكلة هاي بلا مقابل.`)
    else if (c.verdict === 'sacrifice') {
      add(1, `${eaten} ${cn} بس ${recN} بيقدر يرجّع ياكل ${mover}. حسب العدّ السريع هاي تضحية (بتنخسر ${pts(Math.abs(c.see))} مادة) مقابل هجوم أو وضع أحسن، مو ربح مباشر.`)
    } else if (c.verdict === 'even') add(1, `${eaten} ${cn} و${recN} بيقدر يرجّع ياكل ${mover}: مبادلة متكافئة.`)
    else add(1, `${eaten} ${cn} و${recN} بيقدر يرجّع ياكل، بس حسب العدّ السريع المبادلة بتطلع بربح مادي.`)
  }
  if (F.check && !F.mate) add(2, `${moverRef} عم يعمل كش: لازم ${student ? 'الخصم يردّ' : 'إنت تردّ'} عالكش قبل أي شي تاني.`, false, true)
  if (F.fork) {
    const names = F.fork.targets.map(t => `${capName(t.type, en, persp)} ${PR(t.square)}`)
    add(1.5, `${moverRef} بيضرب ${arList(names)} بنفس الوقت (شوكة)${F.fork.royal ? ' — شوكة ملكية: الملك والوزير سوا' : ''}${F.fork.safe ? '' : '، بس انتبه: القطعة نفسها مضروبة'}.`, false, true)
  }
  const real = F.newlyAttacked.filter(t => t.see > 0)
  for (const t of (real.length ? real : F.newlyAttacked).slice(0, real.length ? 2 : 1)) {
    if (F.fork && F.fork.targets.some(x => x.square === t.square)) continue
    add(t.see > 0 ? 3 : 5, `${attackLine(t, b1, me, persp, mover)}.`, false, true)
  }
  for (const d of F.discovered.slice(0, 1)) {
    add(3.5, `طلوع ${mover} فتح الطريق قدّام ${capName(d.type, me, persp)} ${PR(d.from)} وصار يقدر ياكل ${capName(d.captured, en, persp)} ${PR(d.to)}.`, false, true)
  }
  for (const p of F.pinCreated.slice(0, 1)) {
    const tgt = `${capName(p.toType, en, persp)} ${PR(p.to)}`
    add(2.5, p.absolute
      ? `${capName(p.pinnedType, en, persp)} ${PR(p.pinned)} صار مثبّت قدّام ${tgt}: ما بيقدر يتحرك إلا ع نفس الخط.`
      : `${capName(p.pinnedType, en, persp)} ${PR(p.pinned)} واقف قدّام ${tgt} ع نفس الخط، فإذا تحرّك بتنكشف القطعة الأغلى للضرب.`)
  }
  for (const p of F.pinBroken.slice(0, 1)) add(4, `النقلة بتفك التثبيت عن ${capName(p.pinnedType, me, persp)} ${PR(p.pinned)} وبترجّعو حرّ.`)
  for (const l of F.opensLine) {
    const sl = `${capName(l.type, me, persp)} ${PR(l.slider)}`
    const lineW = l.diagonal ? 'القطر' : 'الخط'
    const legalHit = l.hits.find(h => h.legal)
    if (legalHit) {
      add(2.8, `طلوع ${moverRef} فتح ${lineW} قدّام ${sl} وصار يقدر ياكل ${capName(legalHit.type, en, persp)} ${PR(legalHit.square)}.`, false, true)
    } else if (l.gained.length >= 3 && l.fullyOpen) {
      add(4, `طلوع ${moverRef} فتح ${lineW} قدّام ${sl}: صار يغطّي ${l.gained.length <= 4 ? arList(l.gained.map(PR)) : ad(l.gained.length) + ' مربعات'}${l.end ? ` لحد ${capName(l.end.type, en, persp)} ${PR(l.end.square)}` : ' لآخر الرقعة'}.`)
    } else if (l.gained.length >= 3 && l.blocker) {
      add(4.5, `طلوع ${moverRef} فتح شوي ${lineW} قدّام ${sl}، بس ${capName(l.blocker.type, me, persp)} ${PR(l.blocker.square)} لسا بيسدّو.`)
    }
    break
  }
  if (F.blocksLine) {
    for (const b of F.blocksLine.own.slice(0, 1)) {
      add(2.2, `${moverRef} واقف بين ${capName(b.sliderType, me, persp)} ${PR(b.slider)} و${capName(b.targetType, en, persp)} ${PR(b.target)}، يعني ${capName(b.sliderType, me, persp)} ما بيضرب ${PR(b.target)} طالما ${mover} واقف هون، والخط مسدود.`, true)
    }
    for (const b of F.blocksLine.enemy.slice(0, 1)) {
      add(3.2, `${moverRef} سدّ خط ${capName(b.sliderType, en, persp)} ${PR(b.slider)} اللي كان عم يضرب ${capName(b.targetType, me, persp)} ${PR(b.target)}.`)
    }
  }
  if (F.escapesAttack) {
    const by = F.escapedFrom[0] ? ` من ${capName(F.escapedFrom[0].type, en, persp)}` : ''
    add(3.6, `${mover} كان مضروب${by} ${F.escapedReason === 'undefended' ? 'وما حدا بيحميه' : 'وهو أغلى منها'}، ولهيك راح لمكان ما حدا بيقدر ياخدو فيه بخسارة.`)
  }
  for (const d of F.defends.slice(0, 1)) add(5, `${moverRef} صار يحمي ${capName(d.type, me, persp)} ${PR(d.square)} اللي كان مضروب.`)
  if (F.castles) {
    const rookTo = F.castles === 'k' ? (me === 'w' ? 'f1' : 'f8') : (me === 'w' ? 'd1' : 'd8')
    const file = rookTo[0]
    const pawns = b1.board().flat().filter(p => p && p.type === 'p' && p.square[0] === file)
    const mine = pawns.some(p => p.color === me), theirs = pawns.some(p => p.color === en)
    const fileNote = !pawns.length ? 'وهو عمود مفتوح (ما فيه بيادق)' : !mine && theirs ? 'وهو عمود نص مفتوح إلك (في بيدق للخصم بس عليه)' : 'بس العمود لسا مسكّر بالبيادق'
    add(2.9, `الملك طلع من نص الرقعة لمكان أبعد ورا بيادقو، والرخ صار على ${PR(rookTo)} ${fileNote}.`)
  }
  if (F.develops) {
    const cen = F.centre.attacks
    add(6, `${moverRef} طلع من مكانو الأصلي لأول مرة، وصار يضرب ${ad(F.reach.length)} مربعات${cen.length ? ` منها ${arList(cen.map(PR))} بوسط الرقعة` : ''}.`)
  } else if (F.centre.occupies || F.centre.newAttacks.length) {
    if (F.centre.occupies) add(6.5, `${moverRef} وقف بوسط الرقعة${F.centre.newAttacks.length ? ' وصار يراقب ' + arList(F.centre.newAttacks.map(PR)) : ''}.`)
    else add(6.6, `${moverRef} صار يراقب ${arList(F.centre.newAttacks.map(PR))} بوسط الرقعة، فأي قطعة للخصم بتنزل عليهم بتصير مضروبة.`)
  }
  if (F.pinAgainstMe.length) {
    const p = F.pinAgainstMe[0]
    add(2.1, `${capName(p.pinnedType, me, persp)} ${PR(p.pinned)} صار مثبّت قدّام ${capName(p.toType, me, persp)} ${PR(p.to)} من ${capName(p.byType, en, persp)} ${PR(p.by)}.`, true)
  }
  if (!out.some(x => !x.neg)) {
    const defs = O.attacksFrom(b1, F.to).map(s => ({ s, p: b1.get(s) })).filter(x => x.p && x.p.color === me && x.p.type !== 'k')
    if (defs.length) add(9, `${moverRef} صار يحمي ${arList(defs.slice(0, 3).map(x => `${capName(x.p.type, me, persp)} ${PR(x.s)}`))}.`)
    else add(9, `${moverRef} بيغطّي ${ad(F.reach.length)} مربعات من مكانو الجديد${F.reach.length ? `، منها ${arList(F.reach.slice(0, 3).map(PR))}` : ''}، بس ما في هجوم مباشر أو حماية جديدة بهالنقلة.`)
  }
  return out.sort((a, c) => a.p - c.p)
}

function verdictText(env) {
  const { pos, san, student, o, persp, fenBefore } = env
  const mm = pos && pos.m && pos.m[san]
  const bests = pos && pos.b ? pos.b : null
  if (!mm || !mm.g) return null
  const bestS = bests && bests[0] ? bests[0].s : null
  const bestTxt = bestS && bestS !== san ? brief(fenBefore, bestS, o, persp) : null
  if (mm.g === 'best') return student ? 'المحرك شايفها أحسن نقلة بهالمكان.' : 'المحرك شايف هاي أحسن نقلة للخصم بهالمكان.'
  if (mm.g === 'ok') return bestTxt ? `${student ? 'نقلة كويسة' : 'نقلة معقولة من الخصم'}، بس في أقوى منها بشوي: ${bestTxt}.` : 'المحرك شايفها نقلة كويسة.'
  if (mm.g === 'inacc') return `المحرك شايفها مش دقيقة${mm.l ? ` (خسارة ${loseTxt(mm.l)})` : ''}${bestTxt ? `؛ الأحسن ${bestTxt}` : ''}.`
  return `المحرك شايفها غلطة${mm.l ? ` (خسارة ${loseTxt(mm.l)})` : ''}${bestTxt ? `؛ الأحسن ${bestTxt}` : ''}.`
}

// ---------- explain ----------
const safe = fn => { try { return fn() } catch (e) { if (globalThis.__COACH_STRICT__) throw e; return null } }
const first = s => (s || '').split(/(?<=[.!؟؛])\s/)[0].trim()

export function explain(ctx) {
  const { color, line, pos, nextPos, stats, band } = ctx
  const fen = ctx.fen || (pos && pos.f)
  const san = ctx.san
  const o = ctx.orientation || color || 'w'
  const persp = color || o
  const ply = ctx.ply
  const traps = ctx.traps
  const b0 = new Chess(fen)
  const moverColor = b0.turn()
  const student = moverColor === persp
  let F, b1, mv
  try { F = facts(fen, san); b1 = new Chess(fen); mv = b1.move(san) } catch (e) { if (globalThis.__COACH_STRICT__) throw e; return { what: null, why: null, threat: null, trap: null, careful: null, alt: null, next: null, memo: null } }
  const nextFen = b1.fen()
  const env = { b0, b1, student, o, persp, mv, pos, san, fenBefore: fen }
  const res = { what: null, why: null, threat: null, trap: null, careful: null, alt: null, next: null, memo: null }
  const getPos = id => (ctx.getPos ? ctx.getPos(id) : ctx.course && ctx.course.pos ? ctx.course.pos[id] : null)

  res.what = safe(() => describeMove(fen, san, { orientation: o, perspective: persp })) || null

  const sentences = safe(() => whySentences(F, env)) || []
  res.why = safe(() => {
    let pool = sentences.filter(x => !x.neg && (student || !x.th))
    if (!pool.length) pool = sentences.filter(x => !x.neg)
    const parts = pool.slice(0, 2).map(x => x.text)
    const v = verdictText(env)
    if (v) parts.push(v)
    else if (nextPos && nextPos.e) parts.push(`بعد هالنقلة: ${evalPhrase(studentEval(nextPos.e, persp))}.`)
    return parts.join(' ') || null
  })

  // threat: what the opponent is after
  res.threat = safe(() => {
    if (student) {
      let reply = nextPos && nextPos.b && nextPos.b[0] ? nextPos.b[0].s : null
      let src = 'engine'
      const row = bandRow(stats, band)
      if (!reply && row && row.rows[0]) { reply = row.rows[0][0]; src = 'stats' }
      if (!reply) return null
      const d = describeMove(nextFen, reply, { orientation: o, perspective: persp })
      if (!d) return null
      const FR = facts(nextFen, reply)
      const eff = effectClause(FR, new Chess(nextFen).fen(), persp, false)
      const lead = src === 'engine' ? 'أحسن ردّ للخصم حسب المحرك' : `أكتر ردّ بمستواك (${ad(Math.round(pct(row.rows, reply, row.total) || 0))}٪)`
      return `${lead}: ${d}${eff ? `. ${eff}` : ''}`
    }
    const out = []
    if (F.check) {
      const n = O.legalMoves(b1, persp).length
      out.push(`الخصم عمل كش على ملكك، فلازم تردّ عليه بهالنقلة: عندك ${ad(n)} ${n === 1 ? 'ردّ قانوني بس' : 'ردود قانونية'} (تهرب، تحجب، أو تاكل اللي عمل الكش).`)
    }
    const eff = effectClause(F, nextFen, persp, true)
    if (eff) out.push(eff + '.')
    return out.join(' ') || null
  })

  // trap
  const trapRes = safe(() => trapTexts(ctx, { fen, nextFen, o, persp, student, stats, band, getPos })) || { trap: null, careful: null }
  res.trap = trapRes.trap

  // careful
  res.careful = safe(() => {
    const out = trapRes.careful ? [trapRes.careful] : []
    const mine = student ? F.leavesHanging.filter(h => !h.already) : []
    for (const h of mine.slice(0, 2)) {
      out.push(`بعد هالنقلة ${capName(h.type, persp, persp)} ${PR(h.square)} بيصير مضروب${h.attackers[0] ? ` من ${capName(h.attackers[0].type, opp(persp), persp)}` : ''} ${h.reason === 'undefended' ? defNote(b1, h.square, persp) : 'بقطعة أرخص منو'}.`)
    }
    if (!student) {
      for (const h of O.hanging(b1).filter(x => x.piece.color === persp).slice(0, 2)) {
        out.push(`${capName(h.piece.type, persp, persp)} ${PR(h.square)} صار مضروب ${h.reason === 'undefended' ? defNote(b1, h.square, persp) : 'بقطعة أرخص منو'}.`)
      }
    }
    if (student) for (const x of sentences.filter(y => y.neg).slice(0, 2)) out.push('انتبه: ' + x.text)
    const decPos = student ? pos : nextPos
    const decFen = student ? fen : nextFen
    if (decPos && decPos.m) {
      const bad = Object.entries(decPos.m).filter(([s, v]) => v.r === 's' && (v.g === 'mistake' || v.g === 'blunder') && s !== san)
        .sort((a, c) => (c[1].x ? 1 : 0) - (a[1].x ? 1 : 0) || (c[1].l || 0) - (a[1].l || 0)).slice(0, 2)
      for (const [s, v] of bad) {
        const d = brief(decFen, s, o, persp)
        if (!d) continue
        let t = `مغرية بس غلط: ${d}${v.l ? ` — بتخسّر ${loseTxt(v.l)}` : ''}`
        const tp = v.t ? getPos(v.t) : null
        if (tp && tp.b && tp.b[0]) { const r = describeMove(tp.f, tp.b[0].s, { orientation: o, perspective: persp }); if (r) t += `، والخصم بيردّ: ${r}` }
        out.push(t + '.')
      }
    }
    return out.join(' ') || null
  })

  // alt
  res.alt = safe(() => {
    if (!student || !pos) return null
    const out = []
    const seen = new Set([san])
    if (pos.m) for (const [s, v] of Object.entries(pos.m)) {
      if (v.r !== 's' || (v.g !== 'best' && v.g !== 'ok') || seen.has(s)) continue
      seen.add(s)
      out.push(altClause(fen, s, env))
    }
    if (pos.b && pos.b[0] && pos.b[0].c !== null && pos.b[0].c !== undefined) {
      const sc = c => (persp === 'w' ? c : -c)
      for (const e of pos.b) {
        if (seen.has(e.s) || e.c === null || e.c === undefined || e.q) continue
        if (sc(pos.b[0].c) - sc(e.c) > 30) continue
        const mm = pos.m && pos.m[e.s]
        if (mm && mm.r === 's' && !mm.x) continue
        seen.add(e.s)
        out.push(altClause(fen, e.s, env))
      }
    }
    const list = out.filter(Boolean).slice(0, 2)
    return list.length ? `نقلات مقبولة كمان والفكرة فيها مختلفة: ${list.join('؛ ')}.` : null
  })

  // next
  res.next = safe(() => {
    const out = []
    if (line && ply !== undefined && line.moves && line.moves[ply + 1]) {
      const nx = line.moves[ply + 1]
      const d = describeMove(nextFen, nx, { orientation: o, perspective: persp })
      if (d) out.push(student ? `بالخط اللي عم نتعلّمو الخصم بيردّ: ${d}.` : `بعدها دورك، والخط بيكمّل بـ: ${d}.`)
    }
    const row = bandRow(stats, band)
    if (row && row.total >= 30 && row.rows.length) {
      const top = row.rows.slice(0, 3).filter(r => r[1] / row.total >= 0.015).map(r => `${brief(nextFen, r[0], o, persp)} ${ad(Math.round((r[1] / row.total) * 100))}٪`).filter(Boolean)
      if (top.length) out.push(`اللاعبين بمستوى ${ad(row.band)} بيردّوا غالباً: ${top.join('، ')}${sampleNote(row.total)}.`)
    }
    return out.join(' ') || null
  })

  res.memo = safe(() => memoText(F, env, line, ply))
  return res
}

function effectClause(FR, fenAfter, persp, includeNext) {
  const en = opp(FR.color), b = new Chess(fenAfter)
  const mine = FR.color === persp
  if (FR.mate) return 'وهيك بيلعب كش مات'
  if (FR.fork) return `وهيك ${mine ? 'بتعمل' : 'الخصم بيعمل'} شوكة على ${arList(FR.fork.targets.map(t => `${capName(t.type, en, persp)} ${PR(t.square)}`))}`
  const t = FR.newlyAttacked[0]
  if (t) return `وهيك ${attackLine(t, b, FR.color, persp, capName(FR.piece, FR.color, persp))}`
  if (includeNext && FR.threatNext) {
    const tn = FR.threatNext
    return `${mine ? 'بتهدّد' : 'الخصم بيهدّد'} بنقلتو الجاية ${tn.mate ? 'بكش مات' : tn.captured ? `ياكل ${capName(tn.captured, en, persp)} ${PR(tn.to)}` : 'بكش'} إذا ما دافعت`
  }
  if (FR.check) return 'وهيك بيعمل كش'
  return null
}

function altClause(fen, s, env) {
  const { o, persp } = env
  const d = brief(fen, s, o, persp)
  if (!d) return ''
  let why = ''
  try {
    const b0 = new Chess(fen), F = facts(fen, s), b1 = new Chess(fen); const mv = b1.move(s)
    const sent = whySentences(F, { b0, b1, student: true, o, persp, mv }).filter(x => !x.neg)
    why = sent[0] ? ' — ' + sent[0].text.replace(/\.$/, '') : ''
  } catch (e) { if (globalThis.__COACH_STRICT__) throw e }
  return `${d}${why}`
}

const SIZE = { mate: 'كش مات', winning: 'ربح', clear: 'أفضلية', edge: 'أفضلية', none: 'من دون مكسب واضح' }
function freqText(tr, band) {
  const fr = tr.freq && bandRow(Object.fromEntries(Object.entries(tr.freq).map(([k, v]) => [k, [v[0], [['x', v[1]]]]])), band)
  if (!fr || fr.total < 30) return 'التكرار غير معروف'
  const k = fr.rows[0][1]
  return `${ad(Math.round((k / fr.total) * 100))}٪ من اللاعبين اللي وصلوا لهالمركز بمستوى ${ad(fr.band)} لعبوا الغلطة (${ad(k)} من ${ad(fr.total)})`
}
function sizeText(tr) {
  const w = SIZE[tr.size] || 'أفضلية'
  return tr.size === 'mate' && tr.mateIn ? `كش مات بعد ${ad(tr.mateIn)} ${tr.mateIn === 1 ? 'نقلة' : 'نقلات'}` : tr.size === 'none' ? w : `${w} حسب المحرك`
}
// returns { trap, careful }: traps the student sets / punishes go to "trap"; ones the student could fall into go to "careful"
function trapTexts(ctx, e) {
  const { pos, nextPos, traps } = ctx
  const { fen, nextFen, o, persp, student, band } = e
  const out = { trap: null, careful: null }
  const lookup = id => (Array.isArray(traps) ? traps.find(t => t.id === id) : traps ? traps[id] : null)
  const rel = []
  const push = (id, where) => { if (!rel.some(r => r.id === id)) rel.push({ id, where }) }
  if (pos) { for (const id of pos.tb || []) push(id, 'pos.tb'); for (const id of pos.tr || []) push(id, 'pos.tr') }
  if (nextPos) { for (const id of nextPos.tb || []) push(id, 'next.tb'); for (const id of nextPos.tr || []) push(id, 'next.tr') }
  for (const r of rel) {
    const tr = lookup(r.id)
    if (!tr || !tr.before || !tr.mistake || tr.status === 'unverified') continue
    const name = tr.name || tr.nameEn
    if (!name) continue
    const trapper = tr.kind === 'counter' ? opp(tr.color) : tr.color // a counter's `color` is the side that must avoid it
    const victim = trapper !== persp
    const freq = freqText(tr, band)
    const mis = describeMove(tr.before.fen, tr.mistake, { orientation: o, perspective: persp })
    if (tr.status === 'refuted') {
      if (victim || out.trap) continue
      const e0 = tr.ev && tr.ev.mistake && tr.ev.mistake[0] !== null && tr.ev.mistake[0] !== undefined ? ` (المحرك بيعطي ${evalPhrase(persp === 'w' ? tr.ev.mistake[0] : -tr.ev.mistake[0])} بعدها)` : ''
      out.trap = `الفكرة المشهورة «${name}» ما بتزبط: المحرك ما بيأكد إنو ${brief(tr.before.fen, tr.mistake, o, persp)} غلطة${tr.defense === tr.mistake ? '، هي فعلياً من أحسن النقلات' : ''}${e0}. ما تعتمد عليها.`
      continue
    }
    if (victim) {
      if (tr.status !== 'verified' || out.careful) continue
      const relevant = (r.where === 'pos.tb' && student) || (r.where === 'next.tb' && !student)
      if (!relevant) continue
      out.careful = `فخ «${name}» ممكن يتعمل عليك هون: الغلطة هي ${brief(tr.before.fen, tr.mistake, o, persp)}${tr.defense ? `، والأحسن ${brief(tr.before.fen, tr.defense, o, persp)}` : ''}. ${freq}.`
      continue
    }
    if (out.trap) continue
    const small = tr.status === 'weak' ? ' (غلطة صغيرة بس، مو فخ رابح)' : ''
    const gain = tr.status === 'weak' ? '' : ` إذا لعبها، النتيجة ${sizeText(tr)}.`
    const pun = tr.punish && tr.punish[0] && tr.trigger ? describeMove(tr.trigger.fen, tr.punish[0], { orientation: o, perspective: persp }) : ''
    const coop = tr.coop && tr.coop.length ? ' (والخصم لسا ممكن يخطّئ أكتر بعدها)' : ''
    if (r.where === 'next.tb' && student) out.trap = `فخ «${name}»${small}: استنّى الخصم يلعب ${brief(tr.before.fen, tr.mistake, o, persp)}.${gain} ${freq}. ${pun ? `وبتعاقبو هيك: ${pun}` : ''}${coop}`.trim()
    else if (r.where === 'next.tr' && !student && san0(ctx) === tr.mistake) out.trap = `الخصم لعب الغلطة اللي بتنتظرها في فخ «${name}»${small}.${gain} عاقبها هلّق: ${pun || ''}${coop}`.trim()
    else if (r.where === 'pos.tr' && student && san0(ctx) === (tr.punish && tr.punish[0])) out.trap = `هاي لحظة العقاب في فخ «${name}»${small}: ${pun}.${gain}${coop}`.trim()
  }
  if (out.trap) return out
  // popular mistakes the opponent may play here
  const np = nextPos, st = e.stats
  if (!np || !np.m || !student) return out
  const row = bandRow(st, band)
  if (!row) return out
  const cands = Object.entries(np.m).filter(([s, v]) => v.r === 'o' && (v.g === 'mistake' || v.g === 'blunder') && v.x)
    .map(([s, v]) => ({ s, v, p: pct(row.rows, s, row.total) })).filter(x => x.p !== null && x.p >= 5).sort((a, b) => b.p - a.p)
  if (!cands.length) return out
  const c = cands[0]
  const d = brief(nextFen, c.s, o, persp)
  if (!d) return out
  let pun = ''
  const tp = c.v.t ? e.getPos(c.v.t) : null
  if (tp && tp.b && tp.b[0]) pun = describeMove(tp.f, tp.b[0].s, { orientation: o, perspective: persp })
  else {
    try {
      const a = new Chess(nextFen); a.move(c.s)
      const shot = bestShot(a, persp)
      if (shot && (shot.mate || shot.see > 0)) pun = describeMove(a.fen(), shot.san, { orientation: o, perspective: persp })
    } catch (err) { /* nothing computable */ }
  }
  out.trap = `كتير لاعبين بمستواك بيلعبوا هون ${d} ${pctNote(c.p, row.total)} وهي غلطة${c.v.l ? ` (بتكلّفهم ${loseTxt(c.v.l)})` : ''}${pun ? ` — بتعاقبها هيك: ${pun}` : ''}.`
  return out
}
const san0 = ctx => ctx.san

function memoText(F, env, line, ply) {
  const { b1, persp } = env
  const me = F.color, en = opp(me), P = NAMES[F.piece][0]
  const t = F.newlyAttacked[0]
  if (t) {
    const atts = O.attackersOf(b1, t.square, me).filter(a => a.type !== 'k')
    if (atts.length >= 2) return `${NAMES[atts[0].type][0]} + ${NAMES[atts[1].type][0]} على نفس ${NAMES[t.type][0]} = استنّى غلطة`
  }
  if (F.mate) return `${P} + ملك محاصَر = كش مات: اتأكد دايماً من مربعات هروب الملك`
  if (F.fork) return `${P} بيضرب ${F.fork.royal ? 'ملك ووزير' : arList(F.fork.targets.map(x => NAMES[x.type][0]))} بنفس الوقت = شوكة`
  if (F.castles) return 'بيّت قبل ما تهاجم: الملك بالأمان والرخ بالمعركة'
  if (F.captures && F.captures.verdict === 'sacrifice') return `${P} بياكل ${NAMES[F.captures.type][0]} وبيرجّع ياخدو = تضحية مو ربح`
  if (F.check) return `كش من ${P} = الخصم مجبور يردّ، فاستغل الدور`
  if (t && t.undefended) return `${P} على ${NAMES[t.type][0]} بلا حماية = قطعة بتنأكل إذا ما انتبه`
  if (F.piece === 'p' && F.centre.occupies) return `بيدق الوسط ${PR(F.to)} أول، وبعدين القطع`
  const ol = F.opensLine.find(l => l.gained.length >= 3 && l.fullyOpen)
  if (ol) return `${P} طلع من الطريق = ${NAMES[ol.type][0]} صار يشوف أبعد`
  if (F.develops) return `${P} طلع من بيتو = بيراقب ${(F.centre.attacks.length ? F.centre.attacks : F.reach).slice(0, 2).map(PR).join(' و') || 'المركز'}`
  if (F.captures) return `${P} أكل ${NAMES[F.captures.type][0]} = ${F.captures.verdict === 'free' ? 'أكلة بلا ردّ' : 'مبادلة، عدّ مين بيرجّع ياكل'}`
  return `${P} على ${PR(F.to)} = بيغطّي ${ad(F.reach.length)} مربعات${line && line.name ? ` — ${line.name}` : ''}`
}

// ---------- plan after the opening ----------
export function planFromFeatures(end, color) {
  const out = []
  if (!end || !end.features) return out
  const en = opp(color)
  const me = end.features[color] || {}, th = end.features[en] || {}
  const mat = end.material ? end.material[color] - end.material[en] : 0
  const fl = f => `(${S(f)})`
  if (mat >= 2) out.push('إذا ضلّيت متقدّم بالمادة، بدّل القطع (خاصةً الوزراء) وروح لنهاية اللعبة، لأنو الفرق بيصير أوضح كل ما قلّت القطع.')
  else if (mat <= -2) out.push('إذا إنت أقل بالمادة، جرّب تبقّي القطع على الرقعة وتعقّد اللعب، وما تبدّل مع الخصم بالساهل.')
  const centreOpen = (end.features.openFiles || []).some(f => 'de'.includes(f)) || ((end.features.semiOpen || {})[color] || []).some(f => 'de'.includes(f))
  if (th.castled === null || th.castled === undefined) {
    if (centreOpen) out.push('إذا ملك الخصم لسا بالنص والأعمدة بالوسط مفتوحة، جرّب تفتح خطوط أكتر وتجيب الرخاخ عليها قبل ما يلحق يبيّت.')
    else if (th.canCastle === false) out.push('الخصم خسر حقّ التبييت، فإذا قدرت تفتح الوسط بتصير ملكو هدف.')
  }
  const of = end.features.openFiles || []
  if (of.length) out.push(`إذا في عمود مفتوح (${of.map(f => S(f)).join('، ')})، جرّب تحط رخ عليه قبل الخصم.`)
  const so = ((end.features.semiOpen || {})[color] || [])
  if (so.length) out.push(`عندك عمود نص مفتوح ${so.map(fl).join(' ')}: جرّب تحط رخّك عليه وتضغط على بيدق الخصم اللي عليه.`)
  if ((th.isolated || []).length) out.push(`بيدق الخصم المعزول ${th.isolated.map(fl).join(' ')} نقطة ضعف: جرّب تضغط عليه بالقطع لأنو ما حدا من بيادقو بيحميه.`)
  if ((me.isolated || []).length) out.push(`عندك بيدق معزول ${me.isolated.map(fl).join(' ')}: إذا بدّك تحميه حطّ قطعة عليه، أو بدّل القطع اللي بتهاجمو.`)
  if ((me.passed || []).length) out.push(`عندك بيدق حرّ ${me.passed.map(fl).join(' ')}: إذا قدرت تدعمو بالقطع جرّب تدفعو، وهو أقوى بالنهاية.`)
  if ((th.passed || []).length) out.push(`للخصم بيدق حرّ ${th.passed.map(fl).join(' ')}: جرّب تحط قطعة قدّامو توقّفو.`)
  if (me.space !== undefined && th.space !== undefined) {
    if (me.space - th.space >= 3) out.push('عندك مساحة أكتر، فإذا بدّلت القطع شوي ما بتضيق عليك الرقعة، بس ما تبدّل كل شي.')
    else if (th.space - me.space >= 3) out.push('الخصم عنده مساحة أكتر: جرّب تبدّل كم قطعة مشان تخفّف الضغط عنك.')
  }
  if (me.developed !== undefined && th.developed !== undefined && (me.developed + 1 <= th.developed || me.developed < 3)) {
    out.push('إذا لسا في قطع ما طلعت، كمّل تطويرها وبيّت قبل ما تبدأ هجوم.')
  }
  if (end.features.queens === false) out.push('إذا انتبدّلت الوزراء، الملك بيصير قطعة نشيطة: جرّب تقرّبو للنص بالتدريج بس بعد ما تتأكد ما في أخطار.')
  if (!out.length) out.push('الوضع متوازن: كمّل تطوير قطعك وبيّت، وبعدين اختار خطة حسب نقطة الضعف اللي بتشوفها عند الخصم.')
  return out.slice(0, 6)
}

/** Line-level legacy text (one call per line, not per move). Returned untouched so the UI can label it. */
export function lineSummary(ctx) {
  const line = (ctx && ctx.line) || ctx || {}
  return { legacyHint: line.hint || null, legacyStory: line.story || null, legacyPlan: line.plan || null }
}

// Tactical geometry for board overlays. Pure functions: input = chess.js instance or FEN string, nothing is mutated.
// Honesty rules: "attackers" are geometric (x-ray blocked by pieces, pinned pieces included); "legal capturers" can really capture now.
import { Chess } from '../../vendor/chess.js'

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const FILES = 'abcdefgh'
const opp = c => (c === 'w' ? 'b' : 'w')
const fOf = s => FILES.indexOf(s[0])
const rOf = s => +s[1] - 1
const nm = (f, r) => FILES[f] + (r + 1)
const inb = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]]
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const KING = DIAG.concat(ORTH)

// ---------- position wrapper (cached by FEN) ----------
const cache = new Map()
export function swapFen(fen) {
  const t = fen.trim().split(/\s+/)
  t[1] = t[1] === 'w' ? 'b' : 'w'
  t[3] = '-'
  while (t.length < 6) t.push(t.length === 4 ? '0' : '1')
  return t.join(' ')
}
export function swapTurn(x) { // new Chess with the other side to move, en-passant cleared; null if chess.js refuses it
  const fen = typeof x === 'string' ? x : x.fen()
  try { return new Chess(swapFen(fen)) } catch (e) { return null }
}
function pos(x) {
  if (x && x._P) return x
  const chess = typeof x === 'string' ? new Chess(x) : x
  const fen = chess.fen()
  let P = cache.get(fen)
  if (P) return P
  const b = Array.from({ length: 8 }, () => Array(8).fill(null))
  chess.board().forEach((row, i) => row.forEach((p, j) => { if (p) b[7 - i][j] = { type: p.type, color: p.color } }))
  P = { _P: 1, fen, chess, turn: chess.turn(), b, _legal: {} }
  if (cache.size > 400) cache.delete(cache.keys().next().value)
  cache.set(fen, P)
  return P
}
export const toPos = pos
const at = (b, s) => b[rOf(s)][fOf(s)]
function legalFor(P, color) {
  if (P._legal[color]) return P._legal[color]
  let ms = []
  try {
    ms = color === P.turn ? P.chess.moves({ verbose: true }) : new Chess(swapFen(P.fen)).moves({ verbose: true })
  } catch (e) { ms = [] }
  return (P._legal[color] = ms.filter(m => m.captured !== 'k'))
}
export const legalMoves = (x, color) => { const P = pos(x); return legalFor(P, color || P.turn) }

// ---------- raw geometry on a board array ----------
function attackersOnBoard(b, f, r, color) {
  const out = []
  const pr = color === 'w' ? r - 1 : r + 1
  for (const df of [-1, 1]) {
    if (inb(f + df, pr)) { const p = b[pr][f + df]; if (p && p.color === color && p.type === 'p') out.push([f + df, pr, 'p']) }
  }
  for (const [df, dr] of KN) {
    if (inb(f + df, r + dr)) { const p = b[r + dr][f + df]; if (p && p.color === color && p.type === 'n') out.push([f + df, r + dr, 'n']) }
  }
  for (const [df, dr] of KING) {
    if (inb(f + df, r + dr)) { const p = b[r + dr][f + df]; if (p && p.color === color && p.type === 'k') out.push([f + df, r + dr, 'k']) }
  }
  for (const [dirs, t] of [[DIAG, 'b'], [ORTH, 'r']]) {
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr
      while (inb(x, y)) {
        const p = b[y][x]
        if (p) { if (p.color === color && (p.type === t || p.type === 'q')) out.push([x, y, p.type]); break }
        x += df; y += dr
      }
    }
  }
  return out
}
// squares attacked (geometrically, own pieces included = "defended") by the piece standing on (f,r)
function attackedFrom(b, f, r) {
  const p = b[r][f]
  if (!p) return []
  const out = []
  if (p.type === 'p') {
    const dr = p.color === 'w' ? 1 : -1
    for (const df of [-1, 1]) if (inb(f + df, r + dr)) out.push([f + df, r + dr])
  } else if (p.type === 'n' || p.type === 'k') {
    for (const [df, dr] of (p.type === 'n' ? KN : KING)) if (inb(f + df, r + dr)) out.push([f + df, r + dr])
  } else {
    const dirs = p.type === 'b' ? DIAG : p.type === 'r' ? ORTH : KING
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr
      while (inb(x, y)) { out.push([x, y]); if (b[y][x]) break; x += df; y += dr }
    }
  }
  return out
}
const wrap = (b, [f, r, t]) => ({ square: nm(f, r), type: t || b[r][f].type, color: b[r][f] ? b[r][f].color : null })
const byValue = (a, c) => VALUE[a.type] - VALUE[c.type]

/** Squares the piece on `square` attacks geometrically (blocked rays stop at the first piece; own pieces = defended). */
export function attacksFrom(chess, square) {
  const P = pos(chess)
  return attackedFrom(P.b, fOf(square), rOf(square)).map(([f, r]) => nm(f, r))
}
/** Geometric attackers of `square` by `byColor` (x-ray blocked by pieces, pinned pieces included). */
export function attackersOf(chess, square, byColor) {
  const P = pos(chess)
  return attackersOnBoard(P.b, fOf(square), rOf(square), byColor).map(a => wrap(P.b, a)).sort(byValue)
}
/** Pieces of `byColor` that can LEGALLY capture on `square` right now (square must hold an enemy piece, or be the en-passant square). */
export function legalCapturersOf(chess, square, byColor) {
  const P = pos(chess)
  return legalFor(P, byColor).filter(m => m.to === square && m.captured).map(m => ({ square: m.from, type: m.piece, color: byColor, move: m.san }))
    .sort(byValue)
}
/** Geometric attackers that cannot legally capture there (absolutely pinned, or leaving their own king in check). */
export function pinnedAttackers(chess, square, byColor) {
  const legal = new Set(legalCapturersOf(chess, square, byColor).map(a => a.square))
  return attackersOf(chess, square, byColor).filter(a => !legal.has(a.square))
}

// ---------- pins ----------
export function pins(chess) {
  const P = pos(chess), b = P.b
  if (P._pins) return P._pins
  const out = []
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const s = b[r][f]
    if (!s || !'brq'.includes(s.type)) continue
    const dirs = s.type === 'b' ? DIAG : s.type === 'r' ? ORTH : KING
    for (const [df, dr] of dirs) {
      let x = f + df, y = r + dr, first = null
      while (inb(x, y)) {
        const p = b[y][x]
        if (p) {
          if (!first) { if (p.color === s.color || p.type === 'k') break; first = [x, y, p] }
          else {
            if (p.color !== s.color && (p.type === 'k' || VALUE[p.type] > VALUE[first[2].type])) {
              out.push({ pinned: nm(first[0], first[1]), by: nm(f, r), to: nm(x, y), absolute: p.type === 'k',
                color: first[2].color, pinnedType: first[2].type, byType: s.type, toType: p.type })
            }
            break
          }
        }
        x += df; y += dr
      }
    }
  }
  return (P._pins = out)
}
function onPinLine(pin, sq) { // square lies on the ray slider..king (slider square included)
  const f0 = fOf(pin.by), r0 = rOf(pin.by), f1 = fOf(pin.to), r1 = rOf(pin.to)
  const df = Math.sign(f1 - f0), dr = Math.sign(r1 - r0)
  let x = f0, y = r0
  while (x !== f1 || y !== r1) { if (nm(x, y) === sq) return true; x += df; y += dr }
  return false
}
// geometric defenders of own piece on `sq`, minus pieces that could not really recapture
function effectiveDefenders(P, sq, color) {
  const f = fOf(sq), r = rOf(sq)
  const abs = pins(P).filter(p => p.absolute && p.color === color)
  const enemyN = attackersOnBoard(P.b, f, r, opp(color)).length
  return attackersOnBoard(P.b, f, r, color).filter(([x, y, t]) => {
    const from = nm(x, y)
    const pin = abs.find(p => p.pinned === from)
    if (pin && !onPinLine(pin, sq)) return false
    if (t === 'k' && enemyN >= 2) return false
    return true
  }).map(a => wrap(P.b, a)).sort(byValue)
}

/** Defenders of the piece on `square` (colour `color`) that could really recapture there (pinned pieces and a king next to a doubly attacked square excluded). */
export function defendersOf(chess, square, color) { return effectiveDefenders(pos(chess), square, color) }

// ---------- hanging ----------
export function hanging(chess) {
  const P = pos(chess)
  if (P._hang) return P._hang
  const out = []
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = P.b[r][f]
    if (!p || p.type === 'k') continue
    const sq = nm(f, r)
    const attackers = legalCapturersOf(P, sq, opp(p.color))
    if (!attackers.length) continue
    const defenders = effectiveDefenders(P, sq, p.color)
    let reason = null
    if (!defenders.length) reason = 'undefended'
    else if (Math.min(...attackers.map(a => VALUE[a.type])) < VALUE[p.type]) reason = 'cheaper-attacker'
    if (reason) out.push({ square: sq, piece: { type: p.type, color: p.color }, attackers, defenders, reason })
  }
  return (P._hang = out)
}

// ---------- static exchange ----------
function seeCore(b0, from, to, opt = {}) {
  const b = b0.map(row => row.slice())
  const ff = fOf(from), fr = rOf(from), tf = fOf(to), tr = rOf(to)
  const mover = b[fr][ff]
  if (!mover) return 0
  let tv = 0
  if (opt.ep) { tv = 1; b[fr][tf] = null } else if (b[tr][tf]) tv = VALUE[b[tr][tf].type]
  let aType = mover.type
  if (opt.promotion) { tv += VALUE[opt.promotion] - 1; aType = opt.promotion }
  const gain = [tv]
  let d = 0, side = mover.color, aSq = [ff, fr], aVal = VALUE[aType]
  b[tr][tf] = null // the target square is only a meeting point
  for (;;) {
    d++
    gain[d] = aVal - gain[d - 1]
    b[aSq[1]][aSq[0]] = null
    side = opp(side)
    let list = attackersOnBoard(b, tf, tr, side).sort((x, y) => VALUE[x[2]] - VALUE[y[2]])
    if (list.length && list[0][2] === 'k' && attackersOnBoard(b, tf, tr, opp(side)).length) list = [] // king may not capture into a defended square
    if (!list.length) break
    aSq = [list[0][0], list[0][1]]; aVal = VALUE[list[0][2]]
  }
  while (--d > 0) gain[d - 1] = -Math.max(-gain[d - 1], gain[d])
  return gain[0] || 0
}
function findMove(P, m) {
  if (typeof m === 'string') {
    for (const c of ['w', 'b']) { const x = legalFor(P, c).find(v => v.san === m); if (x) return x }
    return null
  }
  const color = (at(P.b, m.from) || {}).color
  return legalFor(P, color).find(v => v.from === m.from && v.to === m.to && (!m.promotion || v.promotion === m.promotion)) || m
}
/** Static exchange estimate in pawn units for the mover (positive = wins material, 0 = even trade). Quiet moves: what happens if the enemy then captures on the square. */
export function see(chess, move) {
  const P = pos(chess)
  const m = findMove(P, move)
  if (!m || !m.from) return 0
  return seeCore(P.b, m.from, m.to, { ep: !!(m.flags && m.flags.includes('e')), promotion: m.promotion })
}

// ---------- forks, checks, captures ----------
function gives(P, p, sq) { return attackedFrom(P.b, fOf(sq), rOf(sq)).some(([x, y]) => { const t = P.b[y][x]; return t && t.type === 'k' && t.color !== p.color }) }
export function forks(chess, move) {
  let P = pos(chess)
  let only = null
  if (move) {
    const c = new Chess(P.fen)
    let mv = null
    try { mv = c.move(move) } catch (e) { return [] }
    if (!mv) return []
    P = pos(c); only = mv.to
  }
  const hang = hanging(P)
  const out = []
  for (const color of ['w', 'b']) {
    const bySq = {}
    for (const m of legalFor(P, color)) if (m.captured) (bySq[m.from] = bySq[m.from] || []).push(m)
    const squares = new Set(Object.keys(bySq))
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = P.b[r][f]; if (p && p.color === color && gives(P, p, nm(f, r))) squares.add(nm(f, r)) }
    for (const sq of squares) {
      if (only && sq !== only) continue
      const p = at(P.b, sq)
      const targets = []
      for (const m of bySq[sq] || []) {
        const def = effectiveDefenders(P, m.to, opp(color))
        const undefended = !def.length, more = VALUE[m.captured] > VALUE[p.type]
        if (undefended || more) targets.push({ square: m.to, type: m.captured, undefended, moreValuable: more })
      }
      if (gives(P, p, sq)) {
        const k = kingSq(P, opp(color))
        targets.push({ square: nm(k[0], k[1]), type: 'k', undefended: false, moreValuable: true })
      }
      if (targets.length >= 2) {
        const types = targets.map(t => t.type)
        out.push({ square: sq, piece: { type: p.type, color }, targets, royal: types.includes('k') && types.includes('q'),
          checks: types.includes('k'), safe: !hang.some(h => h.square === sq) })
      }
    }
  }
  return out
}
export function checksAvailable(chess) {
  const P = pos(chess)
  return legalFor(P, P.turn).filter(m => /[+#]$/.test(m.san))
}
export function capturesAvailable(chess) {
  const P = pos(chess)
  return legalFor(P, P.turn).filter(m => m.captured).map(m => {
    const s = seeCore(P.b, m.from, m.to, { ep: m.flags.includes('e'), promotion: m.promotion })
    const free = !m.flags.includes('e') && !effectiveDefenders(P, m.to, opp(P.turn)).length
    return { ...m, see: s, free, status: free ? 'free' : s > 0 ? 'winning' : s === 0 ? 'even' : 'losing' }
  })
}

// ---------- files, king zone, weak squares ----------
function pawnFiles(P) {
  const c = { w: Array(8).fill(0), b: Array(8).fill(0) }
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = P.b[r][f]; if (p && p.type === 'p') c[p.color][f]++ }
  return c
}
export function openFiles(chess) {
  const c = pawnFiles(pos(chess))
  return [...FILES].filter((_, f) => !c.w[f] && !c.b[f])
}
export function semiOpenFiles(chess, color) { // no pawn of `color`, but an enemy pawn stands there
  const c = pawnFiles(pos(chess))
  return [...FILES].filter((_, f) => !c[color][f] && c[opp(color)][f])
}
function kingSq(P, color) {
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const p = P.b[r][f]; if (p && p.type === 'k' && p.color === color) return [f, r] }
  return null
}
export function kingZone(chess, color) {
  const P = pos(chess), k = kingSq(P, color)
  if (!k) return null
  const en = opp(color)
  const b = P.b.map(row => row.slice())
  b[k[1]][k[0]] = null // lift the king: rays through it still count
  const squares = []
  for (const [df, dr] of [[0, 0]].concat(KING)) {
    const x = k[0] + df, y = k[1] + dr
    if (!inb(x, y)) continue
    const occ = P.b[y][x]
    squares.push({ sq: nm(x, y), occupant: occ && !(df === 0 && dr === 0) ? { type: occ.type, color: occ.color } : null,
      attackers: attackersOnBoard(b, x, y, en).length, defenders: attackersOnBoard(b, x, y, color).length, isKing: df === 0 && dr === 0 })
  }
  const escapeSquares = squares.filter(s => !s.isKing && s.attackers === 0 && !(s.occupant && s.occupant.color === color)).map(s => s.sq)
  const dir = color === 'w' ? 1 : -1
  const shield = []
  for (const df of [-1, 0, 1]) { const x = k[0] + df, y = k[1] + dir; if (inb(x, y) && P.b[y][x] && P.b[y][x].type === 'p' && P.b[y][x].color === color) shield.push(nm(x, y)) }
  return { color, king: nm(k[0], k[1]), squares, escapeSquares, inCheck: squares[0].attackers > 0, pawnShield: shield,
    attackedSquares: squares.filter(s => !s.isKing && s.attackers > 0).map(s => s.sq) }
}
export function weakSquares(chess, color) { // holes on the 3rd/4th rank (from `color`'s view) near the king / centre no own pawn can ever guard
  const P = pos(chess), k = kingSq(P, color)
  const out = []
  const ranks = color === 'w' ? [2, 3] : [5, 4]
  for (const r of ranks) for (let f = 0; f < 8; f++) {
    if (!(f === 3 || f === 4 || (k && Math.abs(f - k[0]) <= 2))) continue
    const occ = P.b[r][f]
    if (occ && occ.type === 'p' && occ.color === color) continue
    let guard = false
    for (const df of [-1, 1]) {
      const x = f + df
      if (x < 0 || x > 7) continue
      for (let y = 0; y < 8; y++) {
        const p = P.b[y][x]
        if (p && p.type === 'p' && p.color === color && (color === 'w' ? y < r : y > r)) guard = true
      }
    }
    if (!guard) out.push({ sq: nm(f, r), occupant: occ ? { type: occ.type, color: occ.color } : null, attackedByEnemy: attackersOnBoard(P.b, f, r, opp(color)).length })
  }
  return out
}
export function pawnBreaks(chess, color) {
  const P = pos(chess), out = []
  for (const m of legalFor(P, color)) {
    if (m.piece !== 'p' || m.captured || m.promotion) continue
    const tf = fOf(m.to), tr = rOf(m.to), dr = color === 'w' ? 1 : -1
    const targets = []
    for (const df of [-1, 1]) { const t = inb(tf + df, tr + dr) ? P.b[tr + dr][tf + df] : null; if (t && t.type === 'p' && t.color !== color) targets.push(nm(tf + df, tr + dr)) }
    if (targets.length) out.push({ from: m.from, to: m.to, targets, double: Math.abs(rOf(m.to) - rOf(m.from)) === 2,
      supportedBy: attackersOnBoard(P.b, tf, tr, color).filter(a => nm(a[0], a[1]) !== m.from).length })
  }
  return out
}
export function overloaded(chess) {
  const P = pos(chess), out = []
  for (const color of ['w', 'b']) {
    const duties = {}
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const p = P.b[r][f]
      if (!p || p.color !== color || p.type === 'k') continue
      const sq = nm(f, r)
      if (!legalCapturersOf(P, sq, opp(color)).length) continue
      const def = effectiveDefenders(P, sq, color)
      if (def.length === 1) (duties[def[0].square] = duties[def[0].square] || { piece: def[0], list: [] }).list.push(sq)
    }
    for (const [sq, d] of Object.entries(duties)) if (d.list.length >= 2) out.push({ square: sq, piece: { type: d.piece.type, color }, duties: d.list })
  }
  return out
}
export function material(chess) {
  const P = pos(chess)
  const s = { w: 0, b: 0 }
  for (const row of P.b) for (const p of row) if (p && p.type !== 'k') s[p.color] += VALUE[p.type]
  const diff = s.w - s.b
  const side = diff > 0 ? 'الأبيض' : 'الأسود'
  const text = diff === 0 ? 'المادة متساوية' : `${side} متفوّق بالمادة بفرق ${Math.abs(diff)} ${Math.abs(diff) === 1 ? 'نقطة (بيدق)' : 'نقاط'}`
  return { w: s.w, b: s.b, diff, text }
}

// ---------- board marks (Board contract in ARCHITECTURE.md) ----------
const pushUniq = (arr, seen, m) => { const k = [m.t, m.from, m.to, m.sq, m.k].join('|'); if (!seen.has(k)) { seen.add(k); arr.push(m) } }
/** "Show threats": what the enemy could do next move against the side to move, plus the side to move's loose pieces and their guards. */
export function threatMarks(chess, { max = 7 } = {}) {
  const P = pos(chess), me = P.turn, en = opp(me)
  const out = [], seen = new Set()
  hanging(P).filter(h => h.piece.color === me).forEach(h => pushUniq(out, seen, { t: 'sq', sq: h.square, k: 'key' }))
  const threats = []
  for (const m of legalFor(P, en)) {
    const check = /[+#]$/.test(m.san)
    if (m.captured) {
      const s = seeCore(P.b, m.from, m.to, { ep: m.flags.includes('e'), promotion: m.promotion })
      if (s > 0) threats.push({ m, score: s * 10 + 1 })
      else if (check) threats.push({ m, score: 1 })
    } else if (check) threats.push({ m, score: 0.5 })
  }
  threats.sort((a, b) => b.score - a.score)
  const guarded = new Set()
  for (const { m } of threats.slice(0, max)) {
    pushUniq(out, seen, { t: 'arrow', from: m.from, to: m.to, k: 'threat' })
    if (m.captured && !guarded.has(m.to)) {
      guarded.add(m.to)
      effectiveDefenders(P, m.to, me).slice(0, 3).forEach(d => pushUniq(out, seen, { t: 'arrow', from: d.square, to: m.to, k: 'guard' }))
    }
  }
  return out
}
export function moveMarks(chess, san) {
  const P = pos(chess)
  const m = legalFor(P, P.turn).find(v => v.san === san || v.san.replace(/[+#]/g, '') === String(san).replace(/[+#]/g, ''))
  return m ? [{ t: 'arrow', from: m.from, to: m.to, k: 'move' }] : []
}
export function pinMarks(chess) {
  const P = pos(chess), out = [], seen = new Set()
  for (const p of pins(P)) {
    const k = p.color === P.turn ? 'threat' : 'combo'
    pushUniq(out, seen, { t: 'arrow', from: p.by, to: p.pinned, k })
    pushUniq(out, seen, { t: 'sq', sq: p.to, k: 'key' })
  }
  return out
}
export function forkMarks(chess, move) {
  const out = [], seen = new Set()
  for (const f of forks(chess, move)) f.targets.forEach(t => pushUniq(out, seen, { t: 'arrow', from: f.square, to: t.square, k: 'combo' }))
  return out
}
export function fileMarks(chess) {
  const out = []
  openFiles(chess).forEach(f => out.push({ t: 'badge', sq: f + '4', k: 'key', text: 'مفتوح' }))
  for (const c of ['w', 'b']) semiOpenFiles(chess, c).forEach(f => out.push({ t: 'badge', sq: f + (c === 'w' ? '3' : '6'), k: 'key', text: 'نص مفتوح' }))
  return out
}
export function weakSquareMarks(chess, color) { return weakSquares(chess, color).map(w => ({ t: 'sq', sq: w.sq, k: 'key' })) }
export function kingZoneMarks(chess, color) {
  const z = kingZone(chess, color)
  return z ? z.attackedSquares.map(sq => ({ t: 'sq', sq, k: 'key' })) : []
}

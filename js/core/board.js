// Board: rendering from FEN, tap/drag input, promotion, orientation, annotation overlay. See ARCHITECTURE.md §3.
// DOM nodes are created once (64 cells, one element per piece); set()/orient() only move and relabel them,
// so keyboard focus survives every update. chess.js is used only to read check state — never as a snapshot store.
import { Chess } from '../../vendor/chess.js'
import { ensureSprite, PIECE_AR } from './pieces.js'

const FILES = 'abcdefgh'
const NS = 'http://www.w3.org/2000/svg'
const COLOR_AR = { w: 'أبيض', b: 'أسود' }
export const KINDS = {
  move: { c: '#2fd27a', icon: '✓', label: 'النقلة المقترحة' },
  threat: { c: '#ff4d5e', icon: '⚠︎', label: 'تهديد الخصم' },
  trap: { c: '#ff9a1f', icon: '!', label: 'شرارة الفخ' },
  guard: { c: '#4aa8ff', icon: '◆', label: 'حماية' },
  combo: { c: '#c07bff', icon: '①', label: 'خطوة من الكومبينيشن' },
  key: { c: '#ffd23f', icon: '★', label: 'مربع مهم' }
}

function parsePlacement (fen) {
  const map = new Map()
  const rows = fen.split(' ')[0].split('/')
  rows.forEach((row, i) => {
    let f = 0
    for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue }
      const color = ch === ch.toUpperCase() ? 'w' : 'b'
      map.set(FILES[f] + (8 - i), color + ch.toLowerCase())
      f++
    }
  })
  return map
}
const fullFen = fen => { const f = fen.trim().split(/\s+/); while (f.length < 6) f.push(f.length === 4 ? '0' : '1'); return f.join(' ') }

export class Board {
  constructor (el, { orientation = 'w', interactive = true, coords = true } = {}) {
    ensureSprite()
    this.el = el
    this.orientation = orientation
    this.interactive = interactive
    this.coords = coords
    this.onMove = () => {}
    this.onReject = () => {}
    this._allow = null
    this._sel = null
    this._pieces = new Map() // square -> {el, code}
    this._fen = null
    this._last = null
    this._check = null
    this._layers = new Map() // name -> marks
    this._focus = 'e2'
    this._build()
    this.orient(orientation, false)
  }

  // ---- construction -------------------------------------------------------------------------------
  _build () {
    const root = document.createElement('div')
    root.className = 'board' + (this.coords ? '' : ' nocoords')
    root.dir = 'ltr'
    root.setAttribute('role', 'grid')
    root.setAttribute('aria-label', 'رقعة الشطرنج — استعمل الأسهم للتنقّل وEnter للاختيار')
    this.root = root
    this.cells = []
    for (let r = 0; r < 8; r++) {
      const row = document.createElement('div')
      row.className = 'b-row'
      row.setAttribute('role', 'row')
      for (let c = 0; c < 8; c++) {
        const cell = document.createElement('div')
        cell.className = 'sq ' + ((r + c) % 2 ? 'dk' : 'lt')
        cell.setAttribute('role', 'gridcell')
        cell.tabIndex = -1
        cell.style.gridArea = (r + 1) + ' / ' + (c + 1)
        const rk = document.createElement('span'); rk.className = 'co co-r'; rk.setAttribute('aria-hidden', 'true')
        const fl = document.createElement('span'); fl.className = 'co co-f'; fl.setAttribute('aria-hidden', 'true')
        cell.append(rk, fl)
        cell._v = r * 8 + c
        row.append(cell)
        this.cells.push(cell)
      }
      root.append(row)
    }
    this.pcLayer = document.createElement('div'); this.pcLayer.className = 'b-pieces'
    this.svg = document.createElementNS(NS, 'svg')
    this.svg.setAttribute('class', 'b-marks'); this.svg.setAttribute('viewBox', '0 0 800 800'); this.svg.setAttribute('aria-hidden', 'true')
    this.promo = document.createElement('div'); this.promo.className = 'b-promo'; this.promo.hidden = true
    this.live = document.createElement('div'); this.live.className = 'sr-only'; this.live.setAttribute('aria-live', 'polite')
    root.append(this.pcLayer, this.svg, this.promo)
    this.el.classList.add('board-host')
    this.el.append(root, this.live)

    root.addEventListener('pointerdown', e => this._down(e))
    root.addEventListener('pointermove', e => this._moveP(e))
    root.addEventListener('pointerup', e => this._up(e))
    root.addEventListener('pointercancel', () => this._cancelDrag())
    root.addEventListener('keydown', e => this._key(e))
    root.addEventListener('contextmenu', e => e.preventDefault())
  }

  // ---- geometry ----------------------------------------------------------------------------------
  _vOf (sq) {
    const f = FILES.indexOf(sq[0]); const rk = +sq[1]
    return this.orientation === 'w' ? (8 - rk) * 8 + f : (rk - 1) * 8 + (7 - f)
  }

  _sqOf (v) {
    const r = v >> 3; const c = v & 7
    return this.orientation === 'w' ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1)
  }

  _cell (sq) { return this.cells[this._vOf(sq)] }
  squareEl (sq) { return this._cell(sq) }
  _place (el, sq) { const v = this._vOf(sq); el.style.transform = `translate(${(v & 7) * 100}%, ${(v >> 3) * 100}%)` }
  _center (sq) { const v = this._vOf(sq); return [(v & 7) * 100 + 50, (v >> 3) * 100 + 50] }
  _sqAt (x, y) {
    const r = this.root.getBoundingClientRect()
    const c = Math.floor((x - r.left) / r.width * 8); const w = Math.floor((y - r.top) / r.height * 8)
    if (c < 0 || c > 7 || w < 0 || w > 7) return null
    return this._sqOf(w * 8 + c)
  }

  // ---- public API --------------------------------------------------------------------------------
  set (fen, { last = null, animate = true } = {}) {
    this._fen = fen
    this._last = last
    const next = parsePlacement(fen)
    const old = this._pieces
    const kept = new Map(); const removed = []; const added = []
    for (const [sq, p] of old) {
      if (next.get(sq) === p.code) kept.set(sq, p); else removed.push([sq, p])
    }
    for (const [sq, code] of next) if (!kept.has(sq)) added.push([sq, code])
    const dist = (a, b) => Math.hypot(FILES.indexOf(a[0]) - FILES.indexOf(b[0]), a[1] - b[1])
    for (const [to, code] of added) {
      let best = -1; let bestD = 99
      removed.forEach(([from, p], i) => {
        if (p.code !== code) return
        const d = last && last[0] === from && last[1] === to ? -1 : dist(from, to)
        if (d < bestD) { bestD = d; best = i }
      })
      if (best >= 0) {
        const [, p] = removed.splice(best, 1)[0]
        this._move(p.el, to, animate)
        kept.set(to, p)
      } else {
        const el = this._pieceEl(code)
        this._place(el, to)
        this.pcLayer.append(el)
        if (animate) { el.classList.add('appear'); setTimeout(() => el.classList.remove('appear'), 260) }
        kept.set(to, { el, code })
      }
    }
    for (const [, p] of removed) {
      if (animate) { p.el.classList.add('gone'); setTimeout(() => p.el.remove(), 230) } else p.el.remove()
    }
    this._pieces = kept
    let chk = null
    try {
      const c = new Chess(fullFen(fen))
      if (c.inCheck()) for (const [sq, code] of next) if (code === c.turn() + 'k') chk = sq
    } catch { /* invalid FEN → no check highlight */ }
    this._check = chk
    this._sel = null
    this._refresh()
    return this
  }

  get fen () { return this._fen }

  orient (color, animate = true) {
    this.orientation = color
    this.root.classList.toggle('black', color === 'b')
    this.cells.forEach((cell, v) => {
      const sq = this._sqOf(v)
      cell.dataset.sq = sq
      const r = v >> 3; const c = v & 7
      cell.children[0].textContent = c === 0 ? sq[1] : ''
      cell.children[1].textContent = r === 7 ? sq[0] : ''
    })
    for (const [sq, p] of this._pieces) this._move(p.el, sq, animate)
    this._refresh()
    this._drawMarks()
  }

  flip () { this.orient(this.orientation === 'w' ? 'b' : 'w') }

  allow (map) {
    this._allow = map && map.size ? map : null
    this._sel = null
    this.root.classList.toggle('locked', !this._allow)
    this._refresh()
  }

  mark (layer, marks) {
    if (!marks || !marks.length) this._layers.delete(layer); else this._layers.set(layer, marks)
    this._drawMarks()
  }

  clearMarks () { this._layers.clear(); this._drawMarks() }

  /** Short colour flash on a square: kind 'ok' | 'bad' | 'info'. */
  flash (sq, kind = 'bad') {
    const cell = this._cell(sq); if (!cell) return
    cell.classList.remove('fl-ok', 'fl-bad', 'fl-info'); void cell.offsetWidth
    cell.classList.add('fl-' + kind)
    setTimeout(() => cell.classList.remove('fl-' + kind), 700)
  }

  say (text) { this.live.textContent = text }

  destroy () { this.el.replaceChildren(); this.el.classList.remove('board-host') }

  // ---- rendering helpers -------------------------------------------------------------------------
  _pieceEl (code) {
    const el = document.createElement('div')
    el.className = 'pc'
    el.dataset.p = code
    el.innerHTML = `<svg viewBox="0 0 40 40"><use href="#pc-${code}"/></svg>`
    return el
  }

  _move (el, sq, animate) {
    if (!animate) {
      el.style.transition = 'none'
      this._place(el, sq)
      void el.offsetWidth
      el.style.transition = ''
    } else this._place(el, sq)
  }

  _targets () {
    if (!this._sel || !this._allow) return new Map()
    const m = new Map()
    for (const e of this._allow.get(this._sel) || []) m.set(e.to, e)
    return m
  }

  _refresh () {
    const tg = this._targets()
    const last = this._last || []
    for (const cell of this.cells) {
      const sq = cell.dataset.sq
      const p = this._pieces.get(sq)
      const cl = cell.classList
      cl.toggle('last', last.includes(sq))
      cl.toggle('check', this._check === sq)
      cl.toggle('sel', this._sel === sq)
      cl.toggle('tgt', tg.has(sq))
      cl.toggle('cap', tg.has(sq) && !!p)
      cl.toggle('mov', !!(this._allow && this._allow.has(sq)))
      let label = sq + '، ' + (p ? PIECE_AR[p.code[1]] + ' ' + COLOR_AR[p.code[0]] : 'فارغ')
      if (this._check === sq) label += '، كش'
      if (this._sel === sq) label += '، محدّد'
      if (tg.has(sq)) label += '، وجهة ممكنة'
      if (last.includes(sq)) label += '، آخر نقلة'
      cell.setAttribute('aria-label', label)
      cell.setAttribute('aria-selected', this._sel === sq ? 'true' : 'false')
      cell.tabIndex = sq === this._focus ? 0 : -1
    }
  }

  // ---- input -------------------------------------------------------------------------------------
  _select (sq) {
    this._sel = sq
    this._refresh()
  }

  _tap (sq) {
    if (!this.interactive || !this._allow || !sq) return
    if (this._sel && this._sel !== sq) {
      if (this._targets().has(sq)) return this._try(this._sel, sq, false)
      if (this._allow.has(sq)) return this._select(sq)
      const from = this._sel
      this._select(null)
      this.flash(sq, 'bad')
      this.onReject({ from, to: sq })
      return
    }
    if (this._sel === sq) return this._select(null)
    if (this._allow.has(sq)) this._select(sq)
  }

  _down (e) {
    if (e.button > 0 || !this.interactive || !this._allow || !this.promo.hidden) return
    const sq = this._sqAt(e.clientX, e.clientY); if (!sq) return
    this._focus = sq
    // tap-tap destination
    if (this._sel && this._sel !== sq && !this._allow.has(sq)) { e.preventDefault(); return this._tap(sq) }
    if (this._sel && this._targets().has(sq)) { e.preventDefault(); return this._tap(sq) }
    if (!this._allow.has(sq) || !this._pieces.has(sq)) return
    e.preventDefault()
    const wasSel = this._sel === sq
    this._select(sq)
    this._drag = { sq, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, wasSel }
    try { this.root.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
  }

  _moveP (e) {
    const d = this._drag
    if (!d || d.id !== e.pointerId) return
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    d.on = true
    const p = this._pieces.get(d.sq); if (!p) return
    const r = this.root.getBoundingClientRect(); const s = r.width / 8
    p.el.classList.add('drag')
    p.el.style.transform = `translate(${e.clientX - r.left - s / 2}px, ${e.clientY - r.top - s * 0.62}px)`
    const over = this._sqAt(e.clientX, e.clientY)
    for (const c of this.cells) c.classList.toggle('over', c.dataset.sq === over && this._targets().has(over))
  }

  _up (e) {
    const d = this._drag
    if (!d || d.id !== e.pointerId) return
    this._drag = null
    for (const c of this.cells) c.classList.remove('over')
    const p = this._pieces.get(d.sq)
    if (!d.on) { if (d.wasSel) this._select(null); return }
    p?.el.classList.remove('drag')
    const to = this._sqAt(e.clientX, e.clientY)
    if (to && to !== d.sq && this._targets().has(to)) return this._try(d.sq, to, true)
    if (p) this._move(p.el, d.sq, true)
    if (to && to !== d.sq) { this._select(null); this.flash(to, 'bad'); this.onReject({ from: d.sq, to }) }
  }

  _cancelDrag () {
    const d = this._drag; this._drag = null
    if (!d) return
    const p = this._pieces.get(d.sq)
    if (p) { p.el.classList.remove('drag'); this._move(p.el, d.sq, true) }
  }

  _try (from, to, dropped) {
    const opts = (this._allow?.get(from) || []).filter(e => e.to === to)
    if (!opts.length) return
    if (opts.length > 1 || opts[0].promotion) return this._promote(from, to, opts, dropped)
    this._commit(from, to, opts[0], dropped)
  }

  _commit (from, to, entry, dropped) {
    const p = this._pieces.get(from)
    const cap = this._pieces.get(to)
    if (cap && cap !== p) { cap.el.classList.add('gone'); setTimeout(() => cap.el.remove(), 230) }
    if (p) {
      this._pieces.delete(from)
      this._pieces.set(to, p)
      this._move(p.el, to, !dropped)
    }
    this._sel = null
    this._last = [from, to]
    this._refresh()
    this.onMove({ from, to, promotion: entry.promotion, san: entry.san })
  }

  _promote (from, to, opts, dropped) {
    const p = this._pieces.get(from)
    const color = p ? p.code[0] : (to[1] === '8' ? 'w' : 'b')
    const v = this._vOf(to); const c = v & 7; const top = (v >> 3) === 0
    this.promo.replaceChildren()
    this.promo.hidden = false
    const order = ['q', 'n', 'r', 'b']
    const box = document.createElement('div')
    box.className = 'promo-col'
    box.style.left = (c * 12.5) + '%'
    box.style[top ? 'top' : 'bottom'] = '0'
    if (!top) box.style.flexDirection = 'column-reverse'
    const done = entry => {
      this.promo.hidden = true
      this.promo.replaceChildren()
      if (entry) this._commit(from, to, entry, dropped)
      else { if (p) this._move(p.el, from, true); this._select(null) }
    }
    for (const k of order) {
      const entry = opts.find(o => o.promotion === k); if (!entry) continue
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'promo-btn'
      b.setAttribute('aria-label', 'ترقية إلى ' + PIECE_AR[k])
      b.innerHTML = `<svg viewBox="0 0 40 40"><use href="#pc-${color}${k}"/></svg>`
      b.onclick = ev => { ev.stopPropagation(); done(entry) }
      box.append(b)
    }
    const shade = document.createElement('div')
    shade.className = 'promo-shade'
    shade.onclick = () => done(null)
    this.promo.append(shade, box)
    if (p && dropped) this._place(p.el, to)
    box.querySelector('button')?.focus()
    const esc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); done(null) } }
    box.addEventListener('keydown', esc)
  }

  _key (e) {
    const cell = e.target.closest?.('.sq')
    if (!cell) return
    const v = cell._v; let r = v >> 3; let c = v & 7
    const k = e.key
    if (k === 'ArrowUp') r = Math.max(0, r - 1)
    else if (k === 'ArrowDown') r = Math.min(7, r + 1)
    else if (k === 'ArrowLeft') c = Math.max(0, c - 1)
    else if (k === 'ArrowRight') c = Math.min(7, c + 1)
    else if (k === 'Home') c = 0
    else if (k === 'End') c = 7
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); this._tap(cell.dataset.sq); this._focusCell(cell.dataset.sq); return }
    else if (k === 'Escape') { if (this._sel) { e.preventDefault(); this._select(null) } return }
    else return
    e.preventDefault()
    this._focusCell(this._sqOf(r * 8 + c))
  }

  _focusCell (sq) {
    this._focus = sq
    for (const c of this.cells) c.tabIndex = c.dataset.sq === sq ? 0 : -1
    this._cell(sq)?.focus()
  }

  // ---- annotation overlay ------------------------------------------------------------------------
  _drawMarks () {
    const svg = this.svg
    svg.replaceChildren()
    let n = 0
    for (const [name, marks] of this._layers) {
      const g = document.createElementNS(NS, 'g')
      g.setAttribute('data-layer', name)
      for (const m of marks) {
        try {
          if (m.t === 'arrow') this._arrow(g, m, ++n)
          else if (m.t === 'sq') this._sqMark(g, m)
          else if (m.t === 'badge') this._badge(g, m)
        } catch { /* malformed mark: ignore */ }
      }
      svg.append(g)
    }
  }

  _el (tag, attrs, parent) {
    const e = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    parent?.append(e)
    return e
  }

  _glyph (g, x, y, k, text) {
    const K = KINDS[k] || KINDS.move
    this._el('circle', { cx: x, cy: y, r: 17, fill: '#14121f', stroke: K.c, 'stroke-width': 4 }, g)
    const t = this._el('text', { x, y: y + 1, fill: K.c, 'font-size': 22, 'font-weight': 800, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Arial, sans-serif' }, g)
    t.textContent = text ?? K.icon
  }

  _arrow (g, m, idx) {
    const k = KINDS[m.k] ? m.k : 'move'; const K = KINDS[k]
    const [x1, y1] = this._center(m.from); const [x2, y2] = this._center(m.to)
    const dx = x2 - x1; const dy = y2 - y1; const d = Math.hypot(dx, dy) || 1
    const ux = dx / d; const uy = dy / d; const px = -uy; const py = ux
    const head = 38; const hw = 24
    const sx = x1 + ux * 20; const sy = y1 + uy * 20
    const ex = x2 - ux * head; const ey = y2 - uy * head
    const grp = this._el('g', { class: 'mk mk-' + k, opacity: 0.92 }, g)
    const line = (o, w, extra = {}) => this._el('line', { x1: sx + px * o, y1: sy + py * o, x2: ex + px * o, y2: ey + py * o, stroke: K.c, 'stroke-width': w, 'stroke-linecap': 'round', ...extra }, grp)
    if (k === 'move') line(0, 15)
    else if (k === 'threat') line(0, 12, { 'stroke-dasharray': '22 13', 'stroke-linecap': 'butt' })
    else if (k === 'trap') {
      line(0, 12, { 'stroke-dasharray': '1 17' })
      this._el('circle', { cx: x2, cy: y2, r: 42, fill: 'none', stroke: K.c, 'stroke-width': 7, 'stroke-dasharray': '1 12', 'stroke-linecap': 'round' }, grp)
    } else if (k === 'guard') { line(-8, 4.5); line(8, 4.5) } else if (k === 'combo') line(0, 12)
    else line(0, 8, { 'stroke-dasharray': '30 6 4 6', 'stroke-linecap': 'butt' })
    const tip = [x2 - ux * 8, y2 - uy * 8]
    const pts = [[tip[0], tip[1]], [ex + px * hw, ey + py * hw], [ex - px * hw, ey - py * hw]].map(p => p.join(',')).join(' ')
    if (k === 'guard') this._el('polyline', { points: [[ex + px * hw, ey + py * hw], tip, [ex - px * hw, ey - py * hw]].map(p => p.join(',')).join(' '), fill: 'none', stroke: K.c, 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, grp)
    else this._el('polygon', { points: pts, fill: K.c, stroke: k === 'trap' ? '#14121f' : 'none', 'stroke-width': 3 }, grp)
    const label = k === 'combo' ? (m.text ?? String(m.n ?? idx)) : m.text
    this._glyph(grp, x1 + ux * 2, y1 + uy * 2 - 0, k, label ?? undefined)
  }

  _sqMark (g, m) {
    const k = KINDS[m.k] ? m.k : 'key'; const K = KINDS[k]
    const v = this._vOf(m.sq); const x = (v & 7) * 100; const y = (v >> 3) * 100
    const grp = this._el('g', { class: 'mk mk-' + k }, g)
    const rect = (i, w, extra = {}) => this._el('rect', { x: x + i, y: y + i, width: 100 - 2 * i, height: 100 - 2 * i, fill: 'none', stroke: K.c, 'stroke-width': w, ...extra }, grp)
    if (k === 'move') { this._el('rect', { x: x + 4, y: y + 4, width: 92, height: 92, fill: K.c, opacity: 0.22 }, grp); rect(4, 7) } else if (k === 'threat') rect(5, 7, { 'stroke-dasharray': '16 9' })
    else if (k === 'trap') this._el('circle', { cx: x + 50, cy: y + 50, r: 43, fill: 'none', stroke: K.c, 'stroke-width': 8, 'stroke-dasharray': '1 13', 'stroke-linecap': 'round' }, grp)
    else if (k === 'guard') { rect(4, 3.5); rect(12, 3.5) } else if (k === 'combo') rect(5, 6)
    else { rect(5, 9); this._el('rect', { x: x + 5, y: y + 5, width: 90, height: 90, fill: K.c, opacity: 0.16 }, grp) }
    this._glyph(grp, x + 80, y + 20, k, k === 'combo' ? (m.text ?? undefined) : undefined)
  }

  _badge (g, m) {
    const k = KINDS[m.k] ? m.k : 'key'
    const v = this._vOf(m.sq); const x = (v & 7) * 100; const y = (v >> 3) * 100
    this._glyph(this._el('g', { class: 'mk mk-badge mk-' + k }, g), x + 80, y + 20, k, m.text ?? undefined)
  }
}

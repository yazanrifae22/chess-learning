// التحليل — free board with live engine, stored knowledge and overlays (#/analysis). Namespace: an-
// Also exports the helpers shared with games.js and sections/games.js (css loader, PGN parsing, trap index, Replay board).
import { Chess } from '../../vendor/chess.js'
import { Board, KINDS } from '../core/board.js'
import { Game, START_FEN } from '../core/game.js'
import { manifest, course as loadCourse, stats as loadStats, traps as loadTraps, evalFor, statsFor, LOSS_AR } from '../core/data.js'
import { h, icon, chip, bdi, num, pct, toast, sheet, rich, clear } from '../core/ui.js'
import { store } from '../core/store.js'
import * as O from '../core/overlays.js'
import * as coach from '../core/coach.js'
import { engine } from '../core/engine.js'

// ---- shared helpers ---------------------------------------------------------------------------------------
export function loadCss () {
  const href = new URL('../../css/analysis.css', import.meta.url).href
  if (![...document.querySelectorAll('link[data-css]')].some(l => l.dataset.css === href)) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'; link.href = href; link.dataset.css = href
    document.head.append(link)
  }
}
export const fullFen = f => { const p = String(f || '').trim().split(/\s+/); while (p.length < 6) p.push(p.length === 4 ? '0' : '1'); return p.join(' ') }
export const COLOR_AR = { w: 'الأبيض', b: 'الأسود' }
export const slugOf = url => (/data\/course\/([a-z0-9-]+)\.json/.exec(url) || [])[1]

export class PgnError extends Error {
  constructor (msg, token = null, index = null) { super(msg); this.token = token; this.index = index }
}

/** Tokens of a movetext (comments, variations, NAGs, move numbers and results removed). */
export function movetextTokens (text) {
  let s = String(text || '')
  s = s.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ').replace(/%[^\n]*/g, ' ')
  let prev
  do { prev = s; s = s.replace(/\([^()]*\)/g, ' ') } while (s !== prev)
  s = s.replace(/\$\d+/g, ' ').replace(/\d+\s*\.+/g, ' ').replace(/,/g, ' ')
  return s.split(/\s+/).map(t => t.trim()).filter(Boolean)
    .filter(t => !/^(1-0|0-1|1\/2-1\/2|\*|½-½|…|\.\.\.)$/.test(t))
    .map(t => t.replace(/[!?]+$/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O')).filter(Boolean)
}

/** Plays tokens from `startFen`; returns canonical SANs or throws PgnError naming the first illegal token. */
export function playTokens (tokens, startFen = START_FEN) {
  const g = new Game(startFen)
  const out = []
  for (let i = 0; i < tokens.length; i++) {
    const m = g.move(tokens[i])
    if (!m) throw new PgnError('النقلة «' + tokens[i] + '» غير قانونية' + (i ? ' بعد النقلة ' + Math.ceil(i / 2) : ' من الوضع الأول'), tokens[i], i)
    out.push(m.san)
  }
  return out
}

const HDR = /^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/
/** One PGN game (or a bare SAN list) -> {headers, sans, startFen}. Throws PgnError with an Arabic message. */
export function parsePgnGame (text) {
  const headers = {}
  const body = []
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = HDR.exec(line)
    if (m) headers[m[1]] = m[2].replace(/\\(["\\])/g, '$1'); else body.push(line)
  }
  if (headers.Variant && !/^standard$/i.test(headers.Variant)) throw new PgnError('نوع لعبة غير مدعوم: ' + headers.Variant)
  const startFen = headers.FEN ? fullFen(headers.FEN) : START_FEN
  if (headers.FEN) { try { new Chess(startFen) } catch { throw new PgnError('وضع البداية (FEN) بالمباراة غير صالح') } }
  const movetext = body.join('\n')
  if (!movetext.trim()) throw new PgnError('ما لقينا نقلات بالنص')
  let sans = null
  try { const c = new Chess(startFen); c.loadPgn(text); sans = c.history() } catch { sans = null }
  if (!sans || !sans.length) sans = playTokens(movetextTokens(movetext), startFen)
  if (!sans.length) throw new PgnError('ما لقينا نقلات بالنص')
  return { headers, sans, startFen }
}

/** Splits a text with many games: a new game starts at the first header line that follows movetext. */
export function splitPgn (text) {
  const chunks = []
  let cur = []; let seenMoves = false
  for (const line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const isHdr = /^\s*\[\w+\s+"/.test(line)
    if (isHdr && seenMoves) { chunks.push(cur.join('\n')); cur = []; seenMoves = false }
    if (!isHdr && line.trim()) seenMoves = true
    cur.push(line)
  }
  chunks.push(cur.join('\n'))
  return chunks.filter(c => c.trim())
}

export const hashArg = sans => sans.map(encodeURIComponent).join(',')
export const analysisHref = (sans, fen) => '#/analysis?' + (fen && fullFen(fen) !== START_FEN ? 'fen=' + encodeURIComponent(fen) + '&' : '') + 'moves=' + hashArg(sans)

// ---- trap index ----------------------------------------------------------------------------------------------
let TI = null
export async function trapIndex () {
  if (TI) return TI
  const T = await loadTraps()
  const list = T.traps.filter(t => t.status !== 'unverified')
  const byId = new Map(); const before = new Map(); const trigger = new Map()
  const push = (m, k, t) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(t) }
  for (const t of list) { byId.set(t.id, t); push(before, t.before?.id, t); push(trigger, t.trigger?.id, t) }
  TI = { list, byId, before, trigger, version: T.version }
  return TI
}
export const trapWording = t => {
  const parts = []
  if (t.status === 'refuted') parts.push('مدحوض — للتوعية بس')
  else if (t.status === 'weak') parts.push('غلطة صغيرة')
  else if (t.size === 'mate' || t.size === 'winning') parts.push('ربح')
  else if (t.size === 'clear' || t.size === 'edge') parts.push('أفضلية')
  return parts.join(' · ')
}
export const TRAP_KIND_AR = { trap: 'فخ', counter: 'فخ مضاد', mistake: 'غلطة شائعة' }

let MAN = null
export async function courseName (slug) {
  MAN ||= await manifest()
  return MAN?.courses.find(c => c.slug === slug)?.name || slug
}
export async function courseMeta (slug) { MAN ||= await manifest(); return MAN?.courses.find(c => c.slug === slug) || null }

/** Slugs of courses already fetched by the page (resource timing) — free knowledge, nothing new is downloaded. */
export function fetchedSlugs () {
  try { return [...new Set(performance.getEntriesByType('resource').map(e => slugOf(e.name)).filter(Boolean))] } catch { return [] }
}
/** Courses whose trap lines share the longest opening prefix with `sans`: [{slug, k}] (data-derived routing, no hard-coded openings). */
export async function prefixCandidates (sans, { color = null, startFen = START_FEN } = {}) {
  if (startFen !== START_FEN) return []
  const ti = await trapIndex()
  const best = new Map()
  const need = Math.min(2, sans.length)
  for (const t of ti.list) {
    if (color && t.color !== color) continue
    const line = [...t.setup, t.mistake, ...t.punish]
    let k = 0
    while (k < sans.length && k < line.length && line[k] === sans[k]) k++
    if (k >= need && k > 0) best.set(t.course, Math.max(best.get(t.course) || 0, k))
  }
  return [...best].map(([slug, k]) => ({ slug, k })).sort((a, b) => b.k - a.k)
}

// ---- evaluation wording (White's point of view) ------------------------------------------------------------
export function whiteEval (e) {
  const ev = evalFor('w', e)
  let who
  if (ev.cp == null && ev.mate == null) who = 'غير معروف'
  else if (ev.mate != null) who = ev.mate > 0 ? 'كش مات لصالح الأبيض' : 'كش مات لصالح الأسود'
  else if (Math.abs(ev.cp) <= 30) who = 'متعادل تقريباً'
  else who = (Math.abs(ev.cp) >= 150 ? 'أفضلية واضحة ' : 'أفضلية بسيطة ') + (ev.cp > 0 ? 'للأبيض' : 'للأسود')
  const bar = ev.mate != null ? (ev.mate > 0 ? 100 : 0) : ev.cp == null ? 50 : 50 + 50 * Math.tanh(ev.cp / 400)
  return { ...ev, who, bar, side: ev.mate != null ? (ev.mate > 0 ? 'w' : 'b') : ev.cp == null ? null : ev.cp > 30 ? 'w' : ev.cp < -30 ? 'b' : null }
}

function copyText (text) {
  const fallback = () => {
    const ta = h('textarea', { style: { position: 'fixed', opacity: 0, top: 0 } }); ta.value = text
    document.body.append(ta); ta.select()
    let ok = false; try { ok = document.execCommand('copy') } catch { /* ignore */ }
    ta.remove(); return ok
  }
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).then(() => true, () => fallback())
  return Promise.resolve(fallback())
}
export const copy = async (text, what) => { const ok = await copyText(text); toast(ok ? 'تم نسخ ' + what : 'ما قدرنا ننسخ — انسخ يدوياً', ok ? 'ok' : 'bad'); return ok }

// ---- numbering helper ------------------------------------------------------------------------------------------
function numbering (startFen) {
  const p = fullFen(startFen).split(' ')
  const startTurn = p[1]; const startNum = +p[5] || 1
  return i => {
    const white = (startTurn === 'w') === (i % 2 === 0)
    const n = startNum + Math.floor((i + (startTurn === 'b' ? 1 : 0)) / 2)
    return { white, n, label: white ? n + '.' : (i === 0 ? n + '…' : null) }
  }
}
/** "12. Nf3 Nc6 13. Bc4" for a PV (array of SAN) starting from fen. */
export function pvText (fen, pv) {
  const p = fullFen(fen).split(' ')
  let n = +p[5] || 1; let white = p[1] === 'w'
  const out = []
  pv.forEach((s, i) => {
    if (white) out.push(n + '.'); else if (i === 0) out.push(n + '…')
    out.push(s)
    if (!white) n++
    white = !white
  })
  return out.join(' ')
}

// ---- Replay board (shared by games.js and sections/games.js) ---------------------------------------------------
export class Replay {
  /** opts: sans, startFen, orientation, plyMark(i)->{cls,badge,title}|null, onPly(p, ctx), globalKeys */
  constructor (host, opts) {
    this.opts = opts
    this.sans = []; this.steps = []
    const c = new Chess(fullFen(opts.startFen || START_FEN))
    this.startFen = c.fen()
    this.fens = [c.fen()]
    for (const s of opts.sans) {
      let m = null
      try { m = c.move(s) } catch { m = null }
      if (!m) break
      this.sans.push(m.san); this.steps.push({ san: m.san, from: m.from, to: m.to, before: this.fens[this.fens.length - 1] })
      this.fens.push(c.fen())
    }
    this.ply = 0; this.timer = null; this.speed = 1
    this.num = numbering(this.startFen)
    this.build(host)
    this.go(opts.startPly || 0, false)
  }

  build (host) {
    this.host = host
    const boardEl = h('div.an-rp-board')
    this.board = new Board(boardEl, { orientation: this.opts.orientation || 'w', interactive: false })
    const btn = (ic, label, fn, extra = '') => h('button.cbtn' + extra, { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic))
    this.bFirst = btn('restart', 'للبداية', () => { this.stop(); this.go(0) })
    this.bPrev = btn('right', 'النقلة السابقة', () => { this.stop(); this.go(this.ply - 1) })
    this.bPlay = h('button.cbtn.primary.wide', { type: 'button', onclick: () => this.toggle() }, icon('play'), h('span', 'شغّل'))
    this.bNext = btn('left', 'النقلة الجاية', () => { this.stop(); this.go(this.ply + 1) })
    this.bLast = btn('expand', 'للنهاية', () => { this.stop(); this.go(this.sans.length) })
    this.bFlip = btn('flip', 'اقلب الرقعة', () => this.board.flip())
    const speed = h('select.select', { 'aria-label': 'سرعة التشغيل', onchange: e => { this.speed = +e.target.value; if (this.timer) { this.stop(); this.toggle() } } },
      h('option', { value: '0.5' }, 'بطيء'), h('option', { value: '1', selected: true }, 'عادي'), h('option', { value: '2' }, 'سريع'))
    this.ctrl = h('div.an-rp-ctrl', this.bFirst, this.bPrev, this.bPlay, this.bNext, this.bLast, this.bFlip, speed)
    this.list = h('div.an-moves', { role: 'list', 'aria-label': 'نقلات المباراة' })
    this.info = h('div.an-rp-info', { 'aria-live': 'polite' })
    this.buttons = []
    this.sans.forEach((s, i) => {
      const nm = this.num(i)
      if (nm.label) this.list.append(h('span.an-mvn', nm.label))
      const mk = this.opts.plyMark?.(i) || null
      const b = h('button.an-mv' + (mk?.cls ? '.' + mk.cls : ''), { type: 'button', role: 'listitem', dataset: { ply: i + 1 }, title: mk?.title || null, onclick: () => { this.stop(); this.go(i + 1) } },
        bdi(s), mk?.badge ? h('span.bg.' + (mk.kind || ''), { 'aria-hidden': 'true' }, mk.badge) : null)
      if (mk?.title) b.setAttribute('aria-label', s + ' — ' + mk.title)
      this.buttons.push(b); this.list.append(b)
    })
    this.root = h('div.an-rp', { tabindex: '0', 'aria-label': 'مشغّل المباراة — الأسهم للتنقّل ومسافة للتشغيل' },
      h('div.an-rp-b', boardEl, this.ctrl),
      h('div.an-rp-side', this.info, this.list))
    host.append(this.root)
    this.key = e => {
      if (!this.root.isConnected) { document.removeEventListener('keydown', this.key); return }
      if (e.target.closest?.('input,textarea,select,dialog') || e.altKey || e.ctrlKey || e.metaKey) return
      if (!this.opts.globalKeys && !this.root.contains(e.target)) return
      const k = e.key
      if (k === 'ArrowLeft') { e.preventDefault(); this.stop(); this.go(this.ply + 1) } else if (k === 'ArrowRight') { e.preventDefault(); this.stop(); this.go(this.ply - 1) } else if (k === 'Home') { e.preventDefault(); this.stop(); this.go(0) } else if (k === 'End') { e.preventDefault(); this.stop(); this.go(this.sans.length) } else if (k === ' ' && !e.target.closest('button')) { e.preventDefault(); this.toggle() }
    }
    document.addEventListener('keydown', this.key)
  }

  go (p, animate = true) {
    p = Math.max(0, Math.min(this.sans.length, p))
    this.ply = p
    const st = this.steps[p - 1]
    this.board.set(this.fens[p], { last: st ? [st.from, st.to] : null, animate })
    this.buttons.forEach((b, i) => {
      b.classList.toggle('cur', i === p - 1); b.classList.toggle('fut', i >= p)
      if (i === p - 1) { b.setAttribute('aria-current', 'true'); const l = this.list; const top = b.offsetTop - l.offsetTop; if (top < l.scrollTop || top > l.scrollTop + l.clientHeight - 40) l.scrollTop = Math.max(0, top - 40) } else b.removeAttribute('aria-current')
    })
    this.bPrev.disabled = this.bFirst.disabled = p === 0
    this.bNext.disabled = this.bLast.disabled = p === this.sans.length
    this.root.dataset.ply = String(p)
    this.opts.onPly?.(p, { fen: this.fens[p], step: st || null, board: this.board, replay: this })
  }

  toggle () {
    if (this.timer) return this.stop()
    if (this.ply >= this.sans.length) this.go(0)
    this.bPlay.replaceChildren(icon('x'), h('span', 'وقّف'))
    this.timer = setInterval(() => {
      if (!this.root.isConnected) return this.destroy()
      if (this.ply >= this.sans.length) return this.stop()
      this.go(this.ply + 1)
    }, 1500 / this.speed)
  }

  stop () {
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    this.bPlay.replaceChildren(icon('play'), h('span', 'شغّل'))
  }

  destroy () {
    this.stop()
    document.removeEventListener('keydown', this.key)
    try { this.board.destroy() } catch { /* ignore */ }
    this.root.remove()
  }
}

// ---- overlay toggles ---------------------------------------------------------------------------------------------
const both = fn => fen => [...fn(fen, 'w'), ...fn(fen, 'b')]
export const TOGGLES = [
  { id: 'threat', label: 'تهديدات الخصم', ic: 'warn', k: 'threat', fn: fen => O.threatMarks(fen) },
  { id: 'hanging', label: 'قطع معلّقة', ic: 'target', k: 'threat', fn: fen => O.hanging(fen).map(x => ({ t: 'sq', sq: x.square, k: 'threat' })) },
  { id: 'pins', label: 'تثبيتات', ic: 'shield', k: 'combo', fn: fen => O.pinMarks(fen) },
  { id: 'files', label: 'أعمدة مفتوحة', ic: 'grid', k: 'key', fn: fen => O.fileMarks(fen) },
  { id: 'weak', label: 'مربعات ضعيفة', ic: 'info', k: 'key', fn: both((fen, c) => O.weakSquareMarks(fen, c)) },
  { id: 'king', label: 'منطقة الملك', ic: 'swords', k: 'key', fn: both((fen, c) => O.kingZoneMarks(fen, c)) },
  { id: 'best', label: 'أحسن نقلة للمحرك', ic: 'bolt', k: 'move', fn: null }
]

function legendBody (body) {
  const sample = k => {
    const K = KINDS[k]
    const line = { move: '<line x1="4" y1="15" x2="30" y2="15" stroke-width="6"/>', threat: '<line x1="4" y1="15" x2="30" y2="15" stroke-width="5" stroke-dasharray="7 5"/>',
      trap: '<line x1="4" y1="15" x2="30" y2="15" stroke-width="5" stroke-dasharray="1 7" stroke-linecap="round"/><circle cx="34" cy="15" r="7" fill="none" stroke-width="3" stroke-dasharray="1 5" stroke-linecap="round"/>',
      guard: '<line x1="4" y1="12" x2="30" y2="12" stroke-width="2"/><line x1="4" y1="18" x2="30" y2="18" stroke-width="2"/>', combo: '<line x1="4" y1="15" x2="30" y2="15" stroke-width="5"/>',
      key: '<rect x="12" y="4" width="22" height="22" fill="none" stroke-width="4"/>' }[k]
    const wrap = h('span'); wrap.innerHTML = '<svg class="sample" viewBox="0 0 44 30" aria-hidden="true"><g stroke="' + K.c + '" fill="' + (k === 'move' ? K.c : 'none') + '">' + line + '</g><text x="22" y="26" fill="' + K.c + '" font-size="11" text-anchor="middle" font-family="Arial" font-weight="800">' + K.icon + '</text></svg>'
    return wrap.firstChild
  }
  const meaning = {
    move: 'سهم أخضر مليان: النقلة يلي بنقترحها (المحرك أو قاعدة البيانات).',
    threat: 'سهم أحمر منقّط أو إطار أحمر منقّط: تهديد للخصم، أو قطعة معلّقة، أو تثبيت ضدك.',
    trap: 'سهم برتقالي منقّط مع حلقة: النقلة يلي بتفتح الفخ (شرارة الفخ).',
    guard: 'خطّين أزرقين: القطعة يلي بتحمي المربع.',
    combo: 'سهم بنفسجي مليان: خطوة بالكومبينيشن، أو تثبيت لصالحك.',
    key: 'إطار أصفر: مربع مهم (عمود مفتوح، مربع ضعيف، منطقة الملك).'
  }
  body.append(h('div.an-leg', h('ul', Object.keys(KINDS).map(k => h('li', sample(k), h('div', h('b', KINDS[k].icon + ' ' + KINDS[k].label), h('p', meaning[k]))))),
    h('div.an-legnote',
      h('b', 'الفرق بين «بيضرب المربع» و«بيقدر ياكل قانونياً»'),
      h('p', '«بيضرب المربع» = هندسياً القطعة بتوصل للمربع (الخطوط المسدودة بقطعة بتوقف عند أول قطعة). «بيقدر ياكل قانونياً» = القطعة فعلاً بتقدر تاخد هناك حسب القوانين. مثال: قطعة مثبّتة قدّام ملكها بتضرب المربع بس ما بتقدر ياكل عليه لأنها لو تحرّكت بيصير ملكها بكش. لهيك قائمة «قطع معلّقة» بتحسب الأكل القانوني بس.'))))
}
export const openLegend = () => sheet('شو معنى الرموز؟', legendBody)

// ---- position input helpers --------------------------------------------------------------------------------------
function validateFen (text) {
  const t = String(text || '').trim()
  if (!t) return { error: 'الصق FEN أول' }
  const parts = t.split(/\s+/)
  if (parts.length < 2) return { error: 'FEN ناقص: لازم على الأقل توزيع القطع ودور اللاعب (مثلاً w أو b).' }
  try { const c = new Chess(fullFen(t)); return { fen: c.fen() } } catch (e) { return { error: 'FEN غير صالح: ' + String(e.message || e).replace(/^Invalid FEN:\s*/i, '') } }
}

const factLines = F => {
  const out = []
  const sq = s => '<bdi dir="ltr">' + s + '</bdi>'
  const pn = (t, def = true) => coach.pieceName(t, { definite: def })
  if (F.mate) out.push('كش مات.')
  else if (F.check) out.push('النقلة عملت كش على الملك.')
  if (F.castles) out.push(F.castles === 'k' ? 'تبييت قصير: الملك صار بأمان والرخ دخل اللعب.' : 'تبييت طويل: الملك صار بأمان والرخ دخل على المركز.')
  if (F.promotion) out.push('ترقية البيدق إلى ' + pn(F.promotion, false) + '.')
  if (F.captures) {
    const c = F.captures
    out.push('أكلت ' + pn(c.type) + ' على ' + sq(c.square) + (c.free ? ' وما في قطعة بتقدر ترجّع الأكل.' : (c.recapturedBy?.length ? ' والخصم بيقدر يرجّع الأكل بـ' + coach.ad(c.recapturedBy.length) + ' ' + (c.recapturedBy.length === 1 ? 'قطعة.' : 'قطع.') : '.')))
  }
  if (F.fork) out.push('القطعة على ' + sq(F.fork.square) + ' صارت بتضرب ' + coach.ad(F.fork.targets.length) + ' أهداف بنفس الوقت (' + F.fork.targets.map(t => sq(t.square)).join('، ') + ').')
  if (F.pinCreated?.length) out.push('تثبيت: قطعة الخصم على ' + sq(F.pinCreated[0].pinned) + ' ما بتقدر تتحرّك بدون ما تكشف ' + sq(F.pinCreated[0].to) + '.')
  if (F.escapesAttack) out.push('القطعة هربت من ضربة كانت عليها.')
  if (F.develops) out.push('تطوير قطعة صغيرة من مكانها الأصلي.')
  if (F.leavesHanging?.length) out.push('انتبه: ' + F.leavesHanging.map(x => pn(x.type) + ' على ' + sq(x.square)).join('، ') + ' صارت معلّقة.')
  if (F.hangingEnemy?.length) out.push('قطع الخصم المعلّقة هلق: ' + F.hangingEnemy.map(x => pn(x.type) + ' على ' + sq(x.square)).join('، ') + '.')
  return out.slice(0, 4)
}

// ===========================================================================================================
export async function mount (el, params, query) {
  loadCss()
  await store.ready
  const A = new Analysis(el)
  await A.init(query)
  const un = () => A.destroy()
  un.update = (p, q) => { if (q.fen || q.moves || q.pgn) A.applyQuery(q); return true }
  return un
}

class Analysis {
  constructor (el) {
    this.el = el
    this.startFen = START_FEN
    this.line = []; this.cur = 0
    this.game = new Game(START_FEN)
    this.eng = { status: 'idle', res: null, token: 0, timer: null, pending: false }
    this.knTok = 0
    this.on = { ...(store.settings.analysis?.overlays || {}) }
    this.alive = true
  }

  async init (query) {
    this.build()
    this.applyQuery(query || {}, true)
    this.sync(false)
  }

  // ---- DOM ------------------------------------------------------------------------------------------------
  build () {
    const btn = (ic, label, fn, cls = '') => h('button.cbtn' + cls, { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic))
    this.boardEl = h('div.an-boardwrap')
    this.board = new Board(this.boardEl, { orientation: 'w', interactive: true })
    this.board.onMove = ({ san }) => this.play(san)
    this.board.onReject = () => { this.say('نقلة غير قانونية', 'bad'); this.board.say('نقلة غير قانونية') }
    this.bFirst = btn('restart', 'للبداية', () => this.jump(0))
    this.bUndo = btn('right', 'ارجع نقلة', () => this.jump(this.cur - 1))
    this.bRedo = btn('left', 'قدّم نقلة', () => this.jump(this.cur + 1))
    this.bLast = btn('expand', 'لآخر نقلة', () => this.jump(this.line.length))
    this.bReset = btn('undo', 'ابدأ من جديد (امسح الكل)', () => { this.startFen = START_FEN; this.line = []; this.cur = 0; this.say(''); this.sync(false) })
    this.bFlip = btn('flip', 'اقلب الرقعة', () => this.board.flip())
    this.msg = h('div.an-msg', { role: 'status', 'aria-live': 'polite' })
    this.fenOut = h('div.small.muted', { dir: 'ltr', style: { textAlign: 'left', wordBreak: 'break-all' } })
    this.boardCol = h('div.an-boardcol', this.boardEl,
      h('div.an-ctrl', this.bFirst, this.bUndo, this.bRedo, this.bLast, this.bReset, this.bFlip), this.msg)

    this.movesBox = h('div.an-moves', { role: 'list', 'aria-label': 'نقلات اللعبة' })
    this.hint = h('p.an-hint', 'ملاحظة: إذا لعبت نقلة مختلفة من نقطة قديمة، النقلات اللي بعدها بتنمسح (ما في تفريعات).')
    this.cMoves = h('section.an-card', h('h2', icon('list'), 'النقلات'), this.movesBox, this.hint, this.fenOut)

    this.coachBox = h('div.an-coach')
    this.cCoach = h('section.an-card', { hidden: true }, h('h2', icon('bulb'), 'آخر نقلة'), this.coachBox)

    // overlays
    this.tgBtns = TOGGLES.map(t => {
      const b = h('button.an-tg', { type: 'button', 'aria-pressed': String(!!this.on[t.id]), dataset: { tg: t.id }, onclick: () => this.toggle(t.id) },
        icon(t.ic), h('span.lg', { style: { color: KINDS[t.k].c }, 'aria-hidden': 'true' }, KINDS[t.k].icon), t.label)
      return b
    })
    this.cOver = h('section.an-card', h('h2', icon('layers'), 'طبقات الرقعة'),
      h('div.an-tgs', this.tgBtns),
      h('button.btn.sm', { type: 'button', onclick: openLegend }, icon('help'), 'شو معنى الرموز؟'))

    // engine
    this.engBody = h('div', { style: { display: 'contents' } })
    this.cEng = h('section.an-card.an-eng', h('h2', icon('gauge'), 'المحرك'), this.engBody)
    this.renderEngine()

    // knowledge
    this.knBody = h('div', { style: { display: 'contents' } })
    this.cKn = h('section.an-card.an-kn', h('h2', icon('book'), 'من قاعدة البيانات'), this.knBody)

    // input
    this.fenIn = h('input#an-fen', { type: 'text', placeholder: 'FEN — مثال: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'aria-label': 'FEN', spellcheck: 'false', autocomplete: 'off' })
    this.fenErr = h('div', { role: 'alert' })
    this.pgnIn = h('textarea#an-pgn', { placeholder: 'PGN أو قائمة نقلات: 1. e4 e5 2. Nf3 Nc6 …', 'aria-label': 'PGN أو قائمة نقلات', spellcheck: 'false', rows: 3 })
    this.pgnErr = h('div', { role: 'alert' })
    this.playHref = h('a.btn.primary', { href: '#/train/continue?fen=' + encodeURIComponent(START_FEN), id: 'an-vs-engine' }, icon('swords'), 'العب من هون ضد المحرك')
    this.cInput = h('section.an-card', h('h2', icon('clipboard'), 'حمّل أو شارك وضع'),
      h('div.an-fld', h('label.an-hint', { for: 'an-fen' }, 'الصق FEN'), h('div.an-row', h('div.grow', this.fenIn), h('button.btn#an-fen-go', { type: 'button', onclick: () => this.loadFen() }, icon('check'), 'حمّل FEN'))),
      this.fenErr,
      h('div.an-fld', h('label.an-hint', { for: 'an-pgn' }, 'الصق PGN أو نقلات'), this.pgnIn, h('div.an-row', h('button.btn#an-pgn-go', { type: 'button', onclick: () => this.loadPgn() }, icon('check'), 'حمّل النقلات'))),
      this.pgnErr,
      h('div.an-row',
        h('button.btn#an-copy-fen', { type: 'button', onclick: () => copy(this.game.fen, 'FEN') }, icon('clipboard'), 'انسخ FEN'),
        h('button.btn#an-copy-pgn', { type: 'button', onclick: () => copy(this.pgnText(), 'PGN') }, icon('clipboard'), 'انسخ PGN'),
        h('button.btn#an-share', { type: 'button', onclick: () => this.share() }, icon('branch'), 'شارك الرابط')),
      this.playHref)

    this.side = h('div.an-side', this.cMoves, this.cCoach, this.cOver, this.cEng, this.cKn, this.cInput)
    this.root = h('section.an.an-enter', { dataset: { view: 'analysis' } },
      h('header.an-head', h('div', h('h1', 'التحليل'), h('p.sub', 'رقعة حرّة: العب للطرفين، شغّل المحرك، وشوف شو بتعرف قاعدة البيانات عن الوضع.'))),
      h('div.an-main', this.boardCol, this.side))
    this.el.append(this.root)
    this.keyH = e => {
      if (e.target.closest?.('input,textarea,select,dialog')) return
      if (e.target.closest?.('.board') && ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
      if (e.key === 'ArrowLeft' && !e.target.closest?.('.board')) { this.jump(this.cur + 1) } else if (e.key === 'ArrowRight' && !e.target.closest?.('.board')) { this.jump(this.cur - 1) }
    }
    document.addEventListener('keydown', this.keyH)
  }

  say (text, kind = '') {
    this.msg.className = 'an-msg ' + kind
    this.msg.replaceChildren(...(text ? [kind === 'bad' ? icon('warn') : kind === 'ok' ? icon('check') : icon('info'), text] : []))
  }

  // ---- state ------------------------------------------------------------------------------------------------
  applyQuery (q, first = false) {
    try {
      if (q.pgn) {
        const r = parsePgnGame(q.pgn)
        this.setLine(r.sans, r.startFen)
      } else if (q.fen || q.moves) {
        let fen = START_FEN
        if (q.fen) { const v = validateFen(q.fen); if (v.error) { this.say(v.error, 'bad'); return } fen = v.fen }
        const sans = q.moves ? playTokens(movetextTokens(q.moves), fen) : []
        this.setLine(sans, fen)
      } else return
      if (!first) this.sync(false)
    } catch (e) {
      this.say(e.message || 'ما قدرنا نحمّل الرابط', 'bad')
      if (!first) this.sync(false)
    }
  }

  setLine (sans, startFen) { this.startFen = fullFen(startFen); this.line = sans.slice(); this.cur = sans.length }

  jump (p) {
    p = Math.max(0, Math.min(this.line.length, p))
    if (p === this.cur) return
    this.cur = p; this.say(''); this.sync(true)
  }

  play (san) {
    if (this.cur < this.line.length && this.line[this.cur] === san) this.cur++
    else {
      const cut = this.line.length - this.cur
      this.line.length = this.cur; this.line.push(san); this.cur++
      this.say(cut > 0 ? 'لعبت نقلة مختلفة، فانمسحت ' + coach.ad(cut) + ' نقلة كانت بعدها.' : '', cut > 0 ? 'info' : '')
      if (!cut) this.say('')
    }
    this.sync(true)
  }

  rebuildGame () {
    const g = new Game(this.startFen)
    for (let i = 0; i < this.cur; i++) g.move(this.line[i])
    this.game = g
  }

  pgnText () {
    const g = new Game(this.startFen)
    for (const s of this.line) g.move(s)
    return g.pgn({ Event: 'تحليل — أكاديمية نقلة' })
  }

  async share () {
    const url = location.origin + location.pathname + analysisHref(this.line, this.startFen)
    await copy(url, 'رابط المشاركة')
  }

  toggle (id) {
    this.on[id] = !this.on[id]
    const b = this.tgBtns.find(x => x.dataset.tg === id); b?.setAttribute('aria-pressed', String(!!this.on[id]))
    store.saveSettings({ analysis: { ...(store.settings.analysis || {}), overlays: { ...this.on } } })
    this.drawMarks()
  }

  sync (animate) {
    this.rebuildGame()
    const g = this.game
    const hist = g.history()
    const last = hist[hist.length - 1]
    this.board.set(g.fen, { last: last ? [last.from, last.to] : null, animate })
    this.board.allow(g.legal())
    this.root.dataset.fen = g.fen
    this.root.dataset.ply = String(this.cur)
    this.fenOut.replaceChildren(h('bdi', { dir: 'ltr' }, g.fen))
    this.playHref.href = '#/train/continue?fen=' + encodeURIComponent(g.fen)
    this.bUndo.disabled = this.bFirst.disabled = this.cur === 0
    this.bRedo.disabled = this.bLast.disabled = this.cur >= this.line.length
    this.renderMoves()
    this.renderCoach(hist)
    this.drawMarks()
    this.renderKnowledge()
    this.scheduleEngine()
    const st = g.status()
    if (st.over) this.say(st.checkmate ? 'كش مات' : st.stalemate ? 'تعادل بالجمود (ستيل ميت)' : 'تعادل', 'info')
  }

  renderMoves () {
    const nm = numbering(this.startFen)
    clear(this.movesBox)
    if (!this.line.length) this.movesBox.append(h('span.an-hint', 'ما في نقلات لسا — العب على الرقعة.'))
    this.line.forEach((s, i) => {
      const n = nm(i)
      if (n.label) this.movesBox.append(h('span.an-mvn', n.label))
      this.movesBox.append(h('button.an-mv' + (i === this.cur - 1 ? '.cur' : '') + (i >= this.cur ? '.fut' : ''), { type: 'button', role: 'listitem', dataset: { ply: i + 1 }, 'aria-current': i === this.cur - 1 ? 'true' : null, onclick: () => this.jump(i + 1) }, bdi(s)))
    })
    const cur = this.movesBox.querySelector('.cur'); if (cur) { const top = cur.offsetTop - this.movesBox.offsetTop; if (top > this.movesBox.clientHeight - 40) this.movesBox.scrollTop = top - 40 }
  }

  renderCoach (hist) {
    const last = hist[hist.length - 1]
    this.cCoach.hidden = !last
    if (!last) return
    clear(this.coachBox)
    try {
      const before = last.before
      const phys = coach.describeMove(before, last.san, { orientation: this.board.orientation })
      const F = coach.facts(before, last.san)
      this.coachBox.append(h('p', rich(phys || ''), ' '), h('p', bdi(last.san)))
      const lines = factLines(F)
      if (lines.length) this.coachBox.append(h('ul', lines.map(l => h('li', rich(l)))))
    } catch (e) { this.cCoach.hidden = true }
  }

  // ---- overlays -----------------------------------------------------------------------------------------------
  drawMarks () {
    const fen = this.game.fen
    for (const t of TOGGLES) {
      let marks = []
      if (this.on[t.id]) {
        try {
          if (t.id === 'best') marks = this.bestMarks()
          else marks = t.fn(fen) || []
        } catch (e) { marks = [] }
      }
      this.board.mark('an-' + t.id, marks)
    }
  }

  bestMarks () {
    const r = this.eng.res
    if (r && r.fen === this.game.fen && r.lines?.[0]?.uci) { const u = r.lines[0].uci; return [{ t: 'arrow', from: u.slice(0, 2), to: u.slice(2, 4), k: 'move' }] }
    const s = this.storedBest
    return s ? O.moveMarks(this.game.fen, s) : []
  }

  // ---- engine ----------------------------------------------------------------------------------------------------
  async startEngine () {
    if (this.eng.status === 'loading' || this.eng.status === 'ready') return
    this.eng.status = 'loading'; this.renderEngine()
    const ok = await engine.load()
    if (!this.alive) return
    this.eng.status = ok ? 'ready' : 'failed'
    this.renderEngine()
    if (ok) this.scheduleEngine(0)
  }

  scheduleEngine (delay = 400) {
    if (this.eng.status !== 'ready') return
    clearTimeout(this.eng.timer)
    this.eng.token++
    engine.stop()
    this.eng.res = null; this.eng.running = false
    this.renderEngine()
    if (this.game.status().over) return
    this.eng.timer = setTimeout(() => this.runEngine(), delay)
  }

  async runEngine () {
    if (!this.alive || this.eng.status !== 'ready') return
    const my = ++this.eng.token
    const fen = this.game.fen
    this.eng.running = true; this.renderEngine()
    const tick = s => { if (my === this.eng.token && this.alive) { this.eng.res = { ...s, fen }; this.renderEngineSoon() } }
    let r = null
    try { r = await engine.analyse(fen, { depth: 18, multipv: 3, onInfo: tick }) } catch { r = null }
    if (my !== this.eng.token || !this.alive) return
    this.eng.running = false
    if (r && r.lines?.length) this.eng.res = { ...r, fen }
    this.renderEngine()
    if (this.on.best) this.drawMarks()
  }

  renderEngineSoon () {
    if (this._raf) return
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.renderEngine(); if (this.on.best) this.drawMarks() })
  }

  renderEngine () {
    const e = this.eng; const box = this.engBody
    clear(box)
    const label = d => 'Stockfish 18 بالمتصفح — عمق ' + (d ?? '…') + ' — تحليل سريع مو نهائي'
    if (e.status === 'idle') {
      box.append(h('p.small', 'المحرك بيشتغل كله على جهازك. تحميله حوالي 7 ميغا، فما بنحمّله إلا لما تطلب.'),
        h('button.btn.primary#an-engine-go', { type: 'button', onclick: () => this.startEngine() }, icon('bolt'), 'شغّل المحرك'))
      return
    }
    if (e.status === 'loading') { box.append(h('p', h('span.an-spin'), ' عم نحمّل المحرك… (ممكن ياخد لحظات)')); return }
    if (e.status === 'failed') {
      box.append(h('div.banner.muted', icon('info'), h('p', 'المحرك ما اشتغل عندك (يمكن المتصفح ما بيدعم WebAssembly أو التحميل تعثّر). ما في مشكلة: الرقعة والطبقات وقاعدة البيانات شغّالة عادي.')),
        h('button.btn#an-engine-retry', { type: 'button', onclick: () => { engine.quit(); this.eng.status = 'idle'; this.startEngine() } }, icon('restart'), 'جرّب مرة ثانية'))
      return
    }
    if (this.game.status().over) { box.append(h('p.small', 'الدور منتهي (' + (this.game.status().checkmate ? 'كش مات' : 'تعادل') + ') — ما في شي يتحلّل.')); return }
    const r = e.res
    if (!r || !r.lines?.length) { box.append(h('p', h('span.an-spin'), ' عم نحلّل الوضع…')); return }
    const top = r.lines[0]
    const ev = whiteEval({ cpW: top.cpW, mateW: top.mateW })
    box.append(h('div.an-eng-top',
      h('div.an-evnum' + (ev.side ? '.' + ev.side : ''), { 'aria-label': 'التقييم من وجهة نظر الأبيض' }, ev.text),
      h('div.an-evtxt', h('b', ev.who), h('small', 'التقييم دايماً من جهة الأبيض (+ للأبيض، − للأسود)')),
      h('div.an-evbar', { role: 'img', 'aria-label': 'شريط التقييم: ' + ev.who }, h('i', { style: { width: ev.bar + '%' } }))))
    box.append(h('ol.an-lines', r.lines.slice(0, 3).map(l => {
      const lv = whiteEval({ cpW: l.cpW, mateW: l.mateW })
      const n = fullFen(r.fen).split(' ')
      let turnW = n[1] === 'w'; let mn = +n[5] || 1
      const nodes = []
      l.pv.slice(0, 8).forEach((s, i) => {
        if (turnW) nodes.push(h('span.san', mn + '. ')); else if (i === 0) nodes.push(h('span.san', mn + '… '))
        nodes.push(i === 0 ? h('button', { type: 'button', title: 'العب هالنقلة', 'aria-label': 'العب ' + s, onclick: () => this.tryPlay(s) }, s) : h('span.san', s), ' ')
        if (!turnW) mn++
        turnW = !turnW
      })
      return h('li', h('span.v', lv.text), h('span.pv', nodes))
    })))
    box.append(h('p.small.muted', { dataset: { depth: r.depth } }, label(r.depth), e.running ? ' · عم يكمّل…' : ''))
  }

  tryPlay (san) { const m = this.game.peek(san); if (m) this.play(m.san) }

  // ---- stored knowledge ---------------------------------------------------------------------------------------
  async renderKnowledge () {
    const my = ++this.knTok
    const id = this.game.id; const sans = this.line.slice(0, this.cur); const startFen = this.startFen
    const box = this.knBody
    this.storedBest = null
    if (!box.childNodes.length) box.append(h('p.small.muted', 'عم نفتّش…'))
    let hits = []
    try {
      const rep = store.settings.repertoire || {}
      const slugs = new Set([...(rep.w || []), ...(rep.b || []), ...fetchedSlugs()])
      for (const c of (await prefixCandidates(sans, { startFen })).slice(0, 3)) slugs.add(c.slug)
      const courses = await Promise.all([...slugs].map(s => loadCourse(s)))
      if (my !== this.knTok) return
      for (const c of courses) { const pos = c?.pos?.[id]; if (pos) hits.push({ c, pos }) }
    } catch { hits = [] }
    if (my !== this.knTok) return
    hits = hits.slice(0, 4)
    this.storedBest = hits.find(x => x.pos.b?.[0])?.pos.b[0].s || null
    if (this.on.best) this.drawMarks()
    const ti = await trapIndex()
    const band = store.settings.band || 1400
    const nodes = []
    for (const { c, pos } of hits) {
      if (my !== this.knTok) return
      const st = await loadStats(c.slug)
      if (my !== this.knTok) return
      nodes.push(this.knCard(c, pos, id, st, ti, band))
    }
    if (my !== this.knTok) return
    clear(box)
    this.root.dataset.knowledge = hits.map(x => x.c.slug).join(',')
    if (!nodes.length) {
      box.append(h('p.small', sans.length || startFen !== START_FEN ? 'هالوضع مو محفوظ بأي افتتاح محمّل عندنا. جرّب تلعب من خطوط الافتتاحيات، أو فتّش بـ' : 'العب نقلة وبنفتّش لك بقاعدة البيانات.', sans.length ? h('a', { href: '#/openings' }, ' مكتبة الافتتاحيات') : null))
      return
    }
    box.append(...nodes)
  }

  knCard (c, pos, id, st, ti, band) {
    const lines = c.linesThrough(id)
    const ev = pos.e ? whiteEval(pos.e) : null
    const moves = Object.entries(pos.m || {}).filter(([, m]) => !m.x).sort((a, b) => (b[1].n || 0) - (a[1].n || 0)).slice(0, 5)
    const sf = statsFor(st, id, band)
    const trapIds = [...new Set([...(pos.tb || []), ...(pos.tr || [])])]
    const traps = trapIds.map(t => ti.byId.get(t)).filter(Boolean)
    return h('div.an-kn-c', { dataset: { course: c.slug } },
      h('h4', icon('book'), h('a', { href: '#/openings/' + c.slug }, c.name), chip(c.color === 'w' ? 'منهج الأبيض' : 'منهج الأسود', 'side-' + c.color)),
      lines.length ? h('div.small', 'مسارات بتمرّ هون: ', ...lines.slice(0, 4).flatMap(({ line }) => [h('a', { href: '#/lesson/' + c.slug + '/' + line.id }, line.name), ' · ']), lines.length > 4 ? '+' + num(lines.length - 4) : null) : h('div.small.muted', 'الوضع محفوظ بس ما في مسار كامل بيمرّ منه.'),
      ev ? h('div.small', h('b', 'حكم المحرك المخزّن: '), h('bdi', { dir: 'ltr' }, ev.text), ' — ', ev.who, h('span.muted', ' (من قاعدة البيانات — عمق ' + (ev.depth ?? 'غير معروف') + ')')) : h('div.small.muted', 'حكم المحرك: غير معروف'),
      pos.note ? h('div.small', pos.note) : null,
      moves.length ? h('ul', moves.map(([san, m]) => h('li', bdi(san), chip(m.r === 's' ? 'نقلتك بالمنهج' : 'ردّ الخصم بالمنهج', m.r === 's' ? 'purple' : 'muted'),
        m.g ? chip(LOSS_AR[m.g] || m.g, 'g-' + m.g) : null, m.l != null && m.l > 0 ? h('small.muted', 'خسارة ' + (m.l / 100).toFixed(1) + ' بيدق') : null))) : null,
      pos.b?.[0] ? h('div.small', 'أول اختيار للمحرك: ', bdi(pos.b[0].s), ' ', h('span.muted', '(' + whiteEval({ c: pos.b[0].c, q: pos.b[0].q }).text + ' للأبيض)')) : null,
      sf ? h('div', h('div.small', h('b', 'اللي لعبوه فعلاً عند مستوى ' + num(band) + ': '), h('span.muted', num(sf.games) + ' مباراة' + (sf.small ? ' — عيّنة صغيرة' : ''))),
        h('ul', sf.moves.slice(0, 5).map(m => h('li', bdi(m.san), m.n >= 30 ? [h('span.an-bar', { style: { width: Math.max(3, m.share * 100) * 0.9 + 'px' } }), h('b', pct(m.share)), h('small.muted', ' (' + num(m.n) + ' مباراة)')] : h('small.muted', 'التكرار غير معروف'))))) : h('div.small.muted', 'إحصائيات المباريات لمستوى ' + num(band) + ': غير معروف'),
      traps.length ? h('div.an-tr', h('b.small', 'فخاخ مرتبطة: '), ...traps.map(t => h('a.chip.trap', { href: '#/traps/' + t.id, dataset: { trap: t.id } }, icon('trap'), t.name, ' · ', TRAP_KIND_AR[t.kind] || t.kind, trapWording(t) ? ' · ' + trapWording(t) : ''))) : null)
  }

  destroy () {
    this.alive = false
    clearTimeout(this.eng.timer)
    this.eng.token++
    try { engine.stop() } catch { /* ignore */ }
    document.removeEventListener('keydown', this.keyH)
    cancelAnimationFrame(this._raf)
    try { this.board.destroy() } catch { /* ignore */ }
  }

  // ---- input --------------------------------------------------------------------------------------------------------
  loadFen () {
    clear(this.fenErr)
    const v = validateFen(this.fenIn.value)
    if (v.error) { this.fenErr.append(h('div.an-err', icon('warn'), v.error)); return }
    this.setLine([], v.fen); this.say('تم تحميل الوضع', 'ok'); this.sync(false)
    this.fenErr.append(h('div.an-okmsg', icon('check'), 'تم تحميل الوضع من الـ FEN.'))
  }

  loadPgn () {
    clear(this.pgnErr)
    const text = this.pgnIn.value
    try {
      const r = parsePgnGame(text)
      this.setLine(r.sans, r.startFen); this.say(''); this.sync(false)
      this.pgnErr.append(h('div.an-okmsg', icon('check'), 'تم تحميل ' + coach.ad(r.sans.length) + ' نقلة.'))
    } catch (e) {
      this.pgnErr.append(h('div.an-err', icon('warn'), e.message || 'النص غير صالح'))
    }
  }
}

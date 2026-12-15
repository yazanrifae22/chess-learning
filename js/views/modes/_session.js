// Shared exercise-session shell for the training modes (#/train/:mode).
// ======================================================================================================================
// MODE MODULE CONTRACT  (js/views/modes/<mode>.js, loaded by js/views/train.js through optional())
//
//   export const meta = { id, title, desc, icon, skill, needsEngine:false }
//   export function mount (host, query) -> unmount        // query = parsed hash query (?trap=&slug=&n=…)
//   export async function available (scope, set) -> number|null   // optional: hub counter (null = unknown)
//
// A mode normally just calls createSession():
//
//   import { createSession, … } from './_session.js'
//   export function mount (host, query) {
//     return createSession(host, {
//       meta, query,
//       sticky: true,                       // board column sticks under the header on phones (default true)
//       tagTitle: 'حسب النمط',              // title of the per-tag breakdown in the summary (optional)
//       items: async S => [{ trap, … }],    // build the exercises (see S.pool / S.sample); must carry `trap` (a traps.json entry)
//       play: (item, S) => {…}              // set the exercise up and finally call S.done({...})
//     })
//   }
//
// SESSION API (S) — everything a mode needs:
//   S.board              Board (orientation: S.orient('w'|'b'))        S.scope {slugs, band, n, mode, courses}
//   S.set                loaded traps.json ({traps, mechanisms})        S.courseName(slug)  S.mech(key) -> Arabic label
//   S.pool(kinds)        -> {list, single}   verified traps of the given kinds in scope; `?trap=` narrows to that trap
//   S.sample(list, n?)   -> shuffled copy, limited to scope.n
//   S.prompt(text, sub?, kind?)            the big "your turn" line      kind: ''|'wait'|'alert'
//   S.say(kind, title, ...body)            feedback banner (aria-live) kind: ok|bad|warn|info|alt
//   S.illegal()                            «نقلة غير قانونية» — never counts as an answer
//   S.note(...nodes)                       extra lines under the banner (cleared per exercise)
//   S.setCtrl(...nodes)                    buttons under the board       S.btn(label, iconName, fn, cls)
//   S.nextMove(game) -> Promise<{from,to,san}|null>  unlocks the board with the game's legal moves; null = cancelled
//   S.show(game, last?, animate?)          draws a Game on the board     S.playSan(game, san) -> chess.js move
//   S.playout(game, sans, {every, mark})   animates a list of SAN moves  -> Promise
//   S.setHintSource(fn|null)               fn() -> {fen, san}: enables the 3-level hint button (S.hintBtn)
//   S.wait(ms) / S.later(fn, ms)           timers that die with the session
//   S.course(slug) -> course json          S.moveInfo(trap, fen, san, list?) -> {loss, g, known}
//   S.ms()                                 ms since the exercise started        S.rng() = Math.random
//   S.done({ ok, skill, hints?, ms?, tag?, attempts?, full?, events?, itemId?, card? })
//        records mastery (item = itemId || 'trap:'+trap.id; `events` = several records for one exercise, each {skill, ok, …}),
//        shows the "what was it" card and the next button. Call it exactly once per exercise.
//
// Reusable flows exported below: punishLine(S, opts) — the "find the punishing moves" loop used by punish/hunter/setup.
// Helpers: pickTraps, filterFromQuery, loadScope, saveScope, recordResult, trapCard, val, lossIn, lossAr, freqAt, countFor, shuffle.
// ======================================================================================================================
import { Game } from '../../core/game.js'
import { Board } from '../../core/board.js'
import { posId } from '../../core/ids.js'
import { manifest, traps as loadTraps, course as loadCourse, evalFor } from '../../core/data.js'
import { h, icon, chip, bdi, num, pct, rich } from '../../core/ui.js'
import { store } from '../../core/store.js'
import * as mastery from '../../core/mastery.js'
import { PIECE_AR_DEF } from '../../core/pieces.js'

export const BANDS = [1000, 1200, 1400, 1600, 1800, 2000]
export const SIZES = [5, 10, 20]
export const MIN_N = 30 // fewer games than this = «التكرار غير معروف»
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- css ---------------------------------------------------------------------------------------------------------
export function loadCss (file = 'css/train.css') {
  const href = new URL('../../../' + file, import.meta.url).href
  let link = [...document.querySelectorAll('link[data-css]')].find(l => l.dataset.css === href)
  if (!link) {
    link = document.createElement('link')
    link.rel = 'stylesheet'; link.href = href; link.dataset.css = href
    link.loaded = new Promise(r => { link.onload = link.onerror = r; setTimeout(r, 1500) })
    document.head.append(link)
  }
  return link.loaded || Promise.resolve()
}

// ---- small pure helpers ------------------------------------------------------------------------------------------
export function shuffle (a, rnd = Math.random) {
  const r = a.slice()
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] }
  return r
}
/** Student-relative number from a White-relative engine value {c,q}|[c,q,d]; mate = ±10000; null when unknown. */
export function val (color, e) {
  const ev = evalFor(color, e)
  if (ev.mate != null) return ev.mate > 0 ? 10000 - Math.min(99, Math.abs(ev.mate)) : -10000 + Math.min(99, Math.abs(ev.mate))
  return ev.cp
}
/** Loss of `san` inside a list of engine candidates [{s,c,q}] (White-relative) for the side `color`. */
export function lossIn (list, color, san) {
  if (!list?.length) return { known: false, loss: null }
  const vs = list.map(e => [e.s, val(color, e)]).filter(x => x[1] != null)
  if (!vs.length) return { known: false, loss: null }
  const best = Math.max(...vs.map(x => x[1]))
  const mine = vs.find(x => x[0] === san)
  return mine ? { known: true, loss: Math.max(0, best - mine[1]), best } : { known: false, loss: null, best }
}
export const lossAr = loss => (loss == null ? 'ما عنا تحليل لهالنقلة' : loss >= 5000 ? 'بتضيّع المات الجاهز' : loss < 15 ? 'الفرق صغير جداً' : 'بتضيّع حوالي ' + (loss / 100).toFixed(1) + ' بيدق')
/** [n, k] measured at a band, only when n >= 30 (else null = «التكرار غير معروف»). */
export function freqAt (t, band) {
  const f = t?.freq?.[String(band)]
  if (!f || f[0] < MIN_N) return null
  return { n: f[0], k: f[1], p: f[1] / f[0] }
}
export const decoyOf = t => (t?.avoided?.decoy?.san && t.avoided.fen ? t.avoided : null)
export const sideToMove = fen => fen.split(' ')[1]
export const moveOf = (fen, san) => new Game(fen).peek(san)
export const SIZE_AR = { mate: 'ربح', winning: 'ربح', clear: 'أفضلية', edge: 'أفضلية' }
const KINDS_AR = { trap: 'فخ', counter: 'فخ مضاد', mistake: 'غلطة شائعة' }

/** «الحصان من g1 إلى f3 وبياكل البيدق» */
export function physical (fen, san) {
  const mv = moveOf(fen, san)
  if (!mv) return ''
  const f = document.createDocumentFragment()
  if (mv.san.startsWith('O-O')) { f.append('تبييت ' + (mv.san.startsWith('O-O-O') ? 'طويل' : 'قصير')); return f }
  f.append(PIECE_AR_DEF[mv.piece] + ' من ', bdi(mv.from), ' إلى ', bdi(mv.to))
  if (mv.captured) f.append(' وبياكل ' + PIECE_AR_DEF[mv.captured])
  if (mv.promotion) f.append(' وبيترقّى لـ' + PIECE_AR_DEF[mv.promotion])
  return f
}
export const arrowOf = (fen, san, k = 'move', extra = {}) => { const m = moveOf(fen, san); return m ? { t: 'arrow', from: m.from, to: m.to, k, ...extra } : null }

// ---- scope (courses · band · n) -----------------------------------------------------------------------------------
export function resolveSlugs (mode, custom, rep, courses) {
  const all = courses.map(c => c.slug)
  const core = courses.filter(c => c.core).map(c => c.slug)
  if (mode === 'all') return all
  if (mode === 'custom') { const s = (custom || []).filter(x => all.includes(x)); return s.length ? s : core }
  const r = (rep || []).filter(x => all.includes(x))
  return r.length ? r : core
}
/** Scope persisted in store.settings.train = {scope:'repertoire'|'all'|'custom', slugs:[], n} + settings.band. */
export async function loadScope (query = {}) {
  await store.ready
  const m = await manifest()
  const courses = m?.courses || []
  const st = store.settings || {}
  const tr = st.train || {}
  const rep = [...(st.repertoire?.w || []), ...(st.repertoire?.b || [])]
  const mode = ['repertoire', 'all', 'custom'].includes(tr.scope) ? tr.scope : 'repertoire'
  let slugs = resolveSlugs(mode, tr.slugs, rep, courses)
  const f = filterFromQuery(query)
  if (f.slug && courses.some(c => c.slug === f.slug)) slugs = [f.slug]
  const band = BANDS.includes(+st.band) ? +st.band : 1400
  const n = f.n || (SIZES.includes(+tr.n) ? +tr.n : 10)
  return { mode, custom: tr.slugs || [], slugs, band, n, courses, fromQuery: !!(f.slug || f.n), hasRepertoire: rep.length > 0 }
}
export async function saveScope (patch) {
  await store.ready
  const { band, ...train } = patch
  const cur = store.settings?.train || {}
  const next = {}
  if (Object.keys(train).length) next.train = { ...cur, ...train }
  if (band != null) next.band = band
  return store.saveSettings(next)
}
/** ?trap=<id> ?slug=<course> ?n=10 ?mech=<mechanism tag> */
export function filterFromQuery (q = {}) {
  const n = parseInt(q.n, 10)
  return { trap: q.trap && /^[\w-]+$/.test(q.trap) ? q.trap : null, slug: q.slug && /^[a-z0-9-]+$/.test(q.slug) ? q.slug : null, n: n >= 1 && n <= 50 ? n : null, mech: q.mech && /^[\w-]+$/.test(q.mech) ? q.mech : null }
}
/** Verified (default) traps filtered by kind / course / ids. `band` + measuredOnly keeps only traps measured at that band. */
export async function pickTraps ({ kind, slugs, status = 'verified', band, measuredOnly = false, ids, set } = {}) {
  set ||= await loadTraps()
  const kinds = kind ? [].concat(kind) : null
  return set.traps.filter(t => t.status === status && (!kinds || kinds.includes(t.kind)) && (!slugs || slugs.includes(t.course)) &&
    (!ids || ids.includes(t.id)) && (!measuredOnly || freqAt(t, band)))
}
/** Number of exercises a mode offers for a list of verified in-scope traps (used by the hub and by the tests). */
export function countFor (modeId, list) {
  const two = list.filter(t => t.kind === 'trap' || t.kind === 'mistake')
  switch (modeId) {
    case 'punish': case 'setup': return two.filter(t => modeId !== 'setup' || t.setup?.length).length
    case 'hunter': return two.length + two.filter(decoyOf).length
    case 'escape': return list.filter(t => t.kind === 'counter').length
    case 'radar': return list.length + list.filter(decoyOf).length
    default: return null
  }
}
/** mastery.record wrapper — never throws. */
export function recordResult (ev) {
  return Promise.resolve().then(() => mastery.record({ at: new Date().toISOString(), hints: 0, ms: 0, ...ev }))
    .catch(e => { console.warn('[naqla] mastery', e) })
}

// ---- "what was it" card -------------------------------------------------------------------------------------------
export function trapCard (t, { band = 1400, mech = {}, courseName = '' } = {}) {
  const f = freqAt(t, band)
  const size = SIZE_AR[t.size]
  const card = h('div.tn-card', { dataset: { trap: t.id } },
    h('div.tn-card-h',
      h('a.tn-card-name', { href: '#/traps/' + t.id }, icon('trap'), t.name || t.id),
      h('div.tn-card-chips',
        chip(KINDS_AR[t.kind] || t.kind, 'purple'),
        t.tier ? chip('فئة ' + t.tier, 'tier-' + t.tier, 'star', { title: t.tierWhy || '' }) : null,
        size ? chip(size + (t.mateIn ? ' · مات بـ ' + num(t.mateIn) : ''), 'ok') : null,
        courseName ? h('a.chip.fam', { href: '#/openings/' + t.course }, icon('book'), courseName) : null)),
    h('p.tn-card-f', f
      ? ['بمستوى ', h('b', String(band)), ': ', h('b', num(f.k)), ' من ', h('b', num(f.n)), ' لعبوا الغلطة هون (', pct(f.p, 1), ')']
      : ['التكرار غير معروف', h('small', ' — عيّنة أقل من ' + MIN_N + ' مباراة بمستوى ' + band)]),
    t.mech?.length ? h('div.tn-card-m', t.mech.map(k => chip(mech[k] || k, 'cls'))) : null,
    t.coop?.length ? h('p.tn-card-coop', icon('info'), 'هالخط بيحتاج غلطة إضافية من الخصم: خصم أقوى بيلعب ' + t.coop.map(c => c.better).join(' / ') + ' بدل ' + t.coop.map(c => c.san).join(' / ') + '.') : null,
    h('p.tn-card-l', h('span', 'الخط: '), bdi(t.punish.slice(0, 7).join(' ') + (t.punish.length > 7 ? ' …' : ''))),
    t.recover && typeof t.recover === 'string' ? h('p.tn-card-r', icon('shield'), t.recover) : null)
  return card
}

// ---- the session --------------------------------------------------------------------------------------------------
const FB_ICON = { ok: 'check', bad: 'x', warn: 'warn', info: 'info', alt: 'star' }
const SKILL_AR = Object.fromEntries(mastery.SKILLS.map((k, i) => [k, mastery.SKILLS_AR[i]]))

class Session {
  constructor (host, cfg) {
    this.host = host; this.cfg = cfg; this.meta = cfg.meta; this.query = cfg.query || {}
    this.timers = new Set(); this.pending = []; this.results = []
    this.streak = 0; this.best = 0; this.idx = 0; this.alive = true
    this.hintLevel = 0; this.hintsMax = 0; this.courses = new Map()
    this.rng = () => Math.random()
    this.build()
  }

  // -- layout --
  build () {
    this.fb = h('div.tn-fbwrap', { 'aria-live': 'polite', 'aria-atomic': 'true' })
    this.promptEl = h('div.tn-prompt')
    this.noteEl = h('div.tn-notes')
    this.hintBox = h('div.tn-hintbox', { hidden: true })
    this.bodyEl = h('div.tn-body')
    this.cardEl = h('div.tn-cardwrap')
    this.ctrl = h('div.tn-ctrl')
    this.boardHost = h('div.tn-board')
    this.covers = h('div.tn-cover', { hidden: true })
    this.hintBtn = this.btn('تلميح', 'bulb', () => this.giveHint(), 'hint')
    this.hintBtn.disabled = true
    this.progEl = h('div.tn-prog')
    this.streakEl = h('span.tn-streak', { hidden: true })
    this.quitBtn = h('button.tn-quit', { type: 'button', 'aria-label': 'خروج من التمرين', onclick: () => this.quit() }, icon('close'), h('span', 'خروج'))
    this.head = h('header.tn-head',
      h('a.tn-back', { href: '#/train', 'aria-label': 'رجوع للتدريب' }, icon('right')),
      h('h1.tn-title', icon(this.meta.icon || 'dumbbell'), h('span', this.meta.title)),
      this.progEl, this.streakEl, this.quitBtn)
    this.boardCol = h('div.tn-boardcol', h('div.tn-boardwrap', this.boardHost, this.covers), this.ctrl)
    this.panel = h('div.tn-panel', this.promptEl, this.fb, this.noteEl, this.hintBox, this.bodyEl, this.cardEl)
    this.main = h('div.tn-main', this.boardCol, this.panel)
    this.root = h('section.tn-sess', { dataset: { mode: this.meta.id, sticky: this.cfg.sticky === false ? '0' : '1' } }, this.head, this.main)
    this.root.__session = this // test/debug hook
    this.host.append(this.root)
    this.board = new Board(this.boardHost, { orientation: 'w' })
    this.board.onMove = mv => { const r = this._mv; if (!r) return; this._mv = null; this.board.allow(null); r(mv) }
    this.board.onReject = () => { if (this._mv) this.illegal() }
    this.board.allow(null)
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.root.style.setProperty('--tn-bc', this.boardCol.offsetHeight + 'px'))
      this.ro.observe(this.boardCol)
    }
  }

  btn (label, ic, fn, cls = '') {
    return h('button.tn-btn' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick: fn }, ic ? icon(ic) : null, h('span', label))
  }
  setCtrl (...nodes) { this.ctrl.replaceChildren(...nodes.flat().filter(Boolean)) }
  later (fn, ms) { const t = setTimeout(() => { this.timers.delete(t); if (this.alive) fn() }, ms); this.timers.add(t); return t }
  wait (ms) { return new Promise(r => this.later(r, reduced() ? Math.min(ms, 60) : ms)) }
  ms () { return Date.now() - (this.t0 || Date.now()) }
  orient (c) { this.board.orient(c, false); this.color = c }
  courseName (slug) { return this.scope?.courses.find(c => c.slug === slug)?.name || '' }
  mech (k) { return this.set?.mechanisms?.[k] || k }
  async course (slug) { if (!this.courses.has(slug)) this.courses.set(slug, loadCourse(slug)); return this.courses.get(slug) }

  // -- feedback --
  prompt (text, sub = '', kind = '') {
    this.promptEl.className = 'tn-prompt' + (kind ? ' ' + kind : '')
    this.promptEl.replaceChildren(...[h('span.pulse', { 'aria-hidden': 'true' }), h('b', text), sub ? h('small', sub) : null].filter(Boolean))
  }
  say (kind, title, ...body) {
    const el = h('div.tn-fb.' + kind, h('h4', icon(FB_ICON[kind] || 'info'), title), body.flat().length ? h('div.tn-fb-b', body.map(b => (b instanceof Node || typeof b !== 'string' ? b : h('p', b)))) : null)
    this.fb.replaceChildren(el)
    this.board.say(title)
    this.reveal(el)
    return el
  }
  illegal () {
    this.say('warn', 'نقلة غير قانونية', 'القطعة هاي ما بتتحرّك هيك بقواعد الشطرنج. جرّب نقلة تانية — ما انحسبت عليك.')
  }
  note (...nodes) { this.noteEl.append(h('p.tn-note', icon('info'), h('span', nodes))); this.reveal(this.noteEl.lastChild) }
  reveal (el) {
    if (!el?.scrollIntoView || !matchMedia('(max-width: 959px)').matches) return
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }))
  }
  shake () { if (reduced()) return; this.boardHost.classList.remove('tn-shake'); void this.boardHost.offsetWidth; this.boardHost.classList.add('tn-shake'); this.later(() => this.boardHost.classList.remove('tn-shake'), 650) }

  // -- board helpers --
  show (game, last = null, animate = true) {
    const hist = game.history(); const l = hist[hist.length - 1]
    this.board.set(game.fen, { last: last || (l ? [l.from, l.to] : null), animate })
  }
  playSan (game, san, animate = true) {
    const mv = game.move(san)
    if (mv) this.board.set(game.fen, { last: [mv.from, mv.to], animate })
    return mv
  }
  nextMove (game) {
    this.cancelMove()
    this.board.allow(game.legal())
    return new Promise(res => { this._mv = res })
  }
  cancelMove () { const r = this._mv; this._mv = null; this.board.allow(null); r?.(null) }
  /** Animate `sans` from `game` (mutated). mark(mv, i, game) -> mark|null is appended to layer `layer`. */
  async playout (game, sans, { every = 780, layer = 'combo', mark = null } = {}) {
    const marks = []
    for (let i = 0; i < sans.length; i++) {
      const mv = this.playSan(game, sans[i])
      if (!mv) break
      const m = mark?.(mv, i, game)
      if (m) { marks.push(m); this.board.mark(layer, marks.slice()) }
      if (game.status().over) break
      await this.wait(every)
    }
    return marks
  }

  async moveInfo (trap, fen, san, list) {
    if (list?.length) {
      const r = lossIn(list, this.color || trap.color, san)
      if (r.known) return { loss: r.loss, known: true, g: null }
    }
    const c = await this.course(trap.course)
    const m = c?.pos?.[posId(fen)]?.m?.[san]
    if (m && m.l != null) return { loss: m.l, g: m.g, known: true }
    return { loss: null, g: null, known: false }
  }

  // -- hints (3 levels) --
  setHintSource (fn) {
    this.hintSrc = fn; this.hintLevel = 0
    this.hintBox.hidden = true; this.hintBox.replaceChildren()
    this.board.mark('hint', [])
    this.syncHint()
  }
  syncHint () {
    const sp = this.hintBtn.querySelector('span')
    sp.textContent = !this.hintSrc ? 'تلميح' : this.hintLevel >= 3 ? 'التلميح كامل' : 'تلميح ' + num(this.hintLevel + 1) + '/3'
    this.hintBtn.disabled = !this.hintSrc || this.hintLevel >= 3
  }
  giveHint () {
    const src = this.hintSrc?.(); if (!src) return
    const mv = moveOf(src.fen, src.san); if (!mv) return
    this.hintLevel = Math.min(3, this.hintLevel + 1)
    this.hintsMax = Math.max(this.hintsMax, this.hintLevel)
    let marks; let text
    if (this.hintLevel === 1) { marks = [{ t: 'sq', sq: mv.from, k: 'key' }]; text = ['فكّر بـ', PIECE_AR_DEF[mv.piece], ' — معلَّمة بإطار أصفر.'] } else if (this.hintLevel === 2) {
      marks = [{ t: 'sq', sq: mv.from, k: 'key' }, { t: 'sq', sq: mv.to, k: 'move' }]; text = ['المربع المطلوب هو ', bdi(mv.to), ' (أخضر).']
    } else { marks = [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }]; text = ['النقلة: ', bdi(mv.san), ' — العبها على الرقعة.'] }
    this.board.mark('hint', marks)
    this.hintBox.hidden = false
    this.hintBox.replaceChildren(icon('bulb'), h('p', text))
    this.syncHint()
    this.reveal(this.hintBox)
  }

  // -- flow --
  async start () {
    this.bodyEl.append(h('div.loading', 'عم نجهّز التمارين…'))
    try {
      const [scope, set] = await Promise.all([loadScope(this.query), loadTraps()])
      this.scope = scope; this.set = set
      this.items = await this.cfg.items(this)
    } catch (e) { console.error('[naqla] train', e); this.empty('صار خطأ وقت تجهيز التمارين. جرّب تحدّث الصفحة.'); return }
    if (!this.alive) return
    this.bodyEl.replaceChildren()
    if (!this.items?.length) { this.empty(this.cfg.emptyText || 'ما في تمارين متاحة بهالنطاق لهالوضع.'); return }
    this.all = this.items.slice()
    this.begin()
  }
  empty (msg) {
    this.main.hidden = true; this.head.querySelector('.tn-prog').hidden = true
    this.root.append(h('div.tn-empty', icon('layers'), h('h2', 'ما في تمارين'), h('p', msg),
      h('div.tn-actions',
        h('button.btn.primary', { type: 'button', onclick: async () => { await saveScope({ scope: 'all' }); location.hash = '#/train/' + this.meta.id + '?r=' + Date.now() } }, icon('book'), 'جرّب كل الافتتاحيات'),
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب'))))
  }
  /** Verified traps of `kinds` in scope; `?trap=<id>` narrows to one trap when it is eligible. */
  async pool (kinds) {
    const f = filterFromQuery(this.query)
    if (f.trap) {
      const t = this.set.traps.find(x => x.id === f.trap)
      if (t && t.status === 'verified' && (!kinds || [].concat(kinds).includes(t.kind))) { this.deep = t; return { list: [t], single: true } }
      this.deepMissing = f.trap
    }
    let list = await pickTraps({ kind: kinds, slugs: this.scope.slugs, set: this.set })
    if (f.mech) { // "train this pattern" links: narrow to the mechanism, looking outside the scope when the scope has none
      const has = t => (t.mech || []).includes(f.mech)
      let m = list.filter(has)
      if (!m.length) m = (await pickTraps({ kind: kinds, set: this.set })).filter(has)
      if (m.length) list = m
    }
    return { list, single: false }
  }
  sample (list, n = this.scope.n) { return shuffle(list, this.rng).slice(0, n) }

  begin () {
    this.cancelMove()
    this.finished = false
    this.item = this.items[this.idx]
    this.t0 = Date.now(); this.hintsMax = 0
    this.fb.replaceChildren(); this.noteEl.replaceChildren(); this.cardEl.replaceChildren(); this.bodyEl.replaceChildren()
    this.covers.hidden = true; this.covers.replaceChildren()
    this.board.clearMarks()
    this.setHintSource(null)
    this.setCtrl()
    this.renderProgress()
    if (this.idx === 0 && this.deepMissing) this.note('الفخ المطلوب (', bdi(this.deepMissing), ') مو متاح بهالوضع، فعملنا جلسة عادية.')
    window.scrollTo({ top: 0, behavior: 'instant' })
    this.focusBoard()
    const fail = e => { console.error('[naqla] play', e); this.say('warn', 'صار خطأ بهالتمرين', 'جرّب التمرين التالي.'); this.setCtrl(this.nextBtn()) }
    try { const r = this.cfg.play(this.item, this); if (r && r.catch) r.catch(fail) } catch (e) { fail(e) }
  }
  /** Phones: the board + its buttons must be fully visible above the tab bar when an exercise starts. */
  focusBoard () {
    if (!matchMedia('(max-width: 959px)').matches || this.root.dataset.sticky === '0') return
    requestAnimationFrame(() => {
      const r = this.boardCol.getBoundingClientRect()
      if (r.bottom > innerHeight - 70) window.scrollTo({ top: Math.max(0, r.top + scrollY - 2), behavior: 'instant' })
    })
  }
  renderProgress () {
    const N = this.items?.length || 0; const d = this.results.length
    this.progEl.replaceChildren(
      h('span.tn-count', { 'aria-label': 'التمرين ' + (this.idx + 1) + ' من ' + N }, num(Math.min(this.idx + 1, N)), ' / ', num(N)),
      h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': N, 'aria-valuenow': d, 'aria-label': 'التقدّم' }, h('i', { style: { width: (N ? d / N * 100 : 0) + '%' } })))
    this.streakEl.hidden = this.streak < 2
    this.streakEl.replaceChildren(icon('bolt'), ' ', num(this.streak))
    this.streakEl.title = 'صح ورا بعض'
  }

  nextBtn () {
    const last = this.idx + 1 >= this.items.length
    return this.btn(last ? 'شوف النتيجة' : 'التالي', last ? 'trophy' : 'left', () => this.next(), 'primary next')
  }
  next () {
    if (this.idx + 1 >= this.items.length) return this.summary()
    this.idx++; this.begin()
  }
  async done (r) {
    if (this.finished || !this.alive) return
    this.finished = true
    this.cancelMove(); this.setHintSource(null)
    const trap = this.item.trap
    const ms = r.ms ?? this.ms()
    const hints = r.hints ?? this.hintsMax
    const res = { item: this.item, trap, trapId: trap?.id, ok: !!r.ok, skill: r.skill, tag: r.tag || null, hints, ms }
    this.results.push(res)
    this.streak = r.ok ? this.streak + 1 : 0; this.best = Math.max(this.best, this.streak)
    const id = r.itemId || this.item.itemId || (trap ? 'trap:' + trap.id : null)
    if (id) {
      for (const ev of (r.events || [{ skill: r.skill, ok: r.ok }])) {
        this.pending.push(recordResult({ item: id, skill: r.skill, ok: r.ok, hints, ms, mode: this.meta.id, attempts: r.attempts || 0, full: r.full, tags: r.tags, ...ev }))
      }
    }
    this.renderProgress()
    if (r.card !== false && trap) {
      const card = r.card instanceof Node ? r.card : trapCard(trap, { band: this.scope.band, mech: this.set.mechanisms, courseName: this.courseName(trap.course) })
      this.cardEl.replaceChildren(card)
      this.reveal(card)
    }
    this.setCtrl(this.nextBtn())
    this.ctrl.querySelector('.next')?.focus({ preventScroll: true })
  }
  async flush () { await Promise.all(this.pending.splice(0)) }

  quit () {
    if (this.results.length && !this.sumShown) return this.summary(true)
    location.hash = '#/train'
  }

  // -- summary --
  async summary (early = false) {
    this.cancelMove(); this.setHintSource(null)
    this.sumShown = true
    await this.flush()
    const R = this.results; const N = R.length; const okN = R.filter(r => r.ok).length
    const acc = N ? okN / N : 0
    const secs = Math.round(R.reduce((s, r) => s + Math.min(r.ms, 120000), 0) / 1000)
    const hintsN = R.reduce((s, r) => s + (r.hints ? 1 : 0), 0)
    const rows = (groups, label) => h('div.tn-sum-g', h('h3.mini', label),
      [...groups].map(([k, g]) => h('div.tn-row', h('span.tn-row-k', k), h('div.bar', h('i', { style: { width: (g.n ? g.ok / g.n * 100 : 0) + '%' } })), h('span.tn-row-v', num(g.ok), ' / ', num(g.n)))))
    const group = key => { const m = new Map(); for (const r of R) { const k = key(r); if (!k) continue; const g = m.get(k) || { ok: 0, n: 0 }; g.n++; if (r.ok) g.ok++; m.set(k, g) } return m }
    const skills = group(r => SKILL_AR[r.skill] || r.skill)
    const tags = group(r => r.tag)
    const missed = []; const seen = new Set()
    for (const r of R) if (!r.ok && !seen.has(r.item)) { seen.add(r.item); missed.push(r) }
    const ring = h('div.tn-ring', { style: { '--p': Math.round(acc * 100) }, role: 'img', 'aria-label': 'النتيجة ' + okN + ' من ' + N }, h('b', num(okN), '/', num(N)), h('small', pct(acc)))
    const head = acc >= 0.8 ? 'ممتاز!' : acc >= 0.5 ? 'منيح، كمّل' : 'بدّك شوية تدريب كمان'
    const sum = h('div.tn-sum', { dataset: { early: String(early) } },
      h('div.tn-sum-h', ring, h('div', h('h2', icon(acc >= 0.8 ? 'trophy' : 'check'), early ? 'خلّصنا الجلسة بدري' : head), h('p.muted', this.meta.title, ' · ', num(N), ' تمرين'))),
      h('div.kpis',
        h('div.kpi', h('b', num(okN)), h('small', 'صح')),
        h('div.kpi', h('b', num(N - okN)), h('small', 'غلط')),
        h('div.kpi', h('b', num(this.best)), h('small', 'أطول سلسلة صح')),
        h('div.kpi', h('b', num(hintsN)), h('small', 'تمارين بتلميح')),
        h('div.kpi', h('b', num(secs) + ' ث'), h('small', 'الوقت'))),
      h('div.tn-sum-cols', rows(skills, 'حسب المهارة'), tags.size ? rows(tags, this.cfg.tagTitle || 'حسب النوع') : null),
      this.cfg.summaryExtra?.(R, this) || null,
      missed.length
        ? h('div.tn-missed', h('h3.mini', 'الغلطات (' + num(missed.length) + ')'),
          h('ul', missed.map(r => h('li', r.trapId ? h('a', { href: '#/traps/' + r.trapId }, icon('trap'), r.trap?.name || r.trapId) : h('span', icon('bolt'), r.item.label || r.item.itemId || ''),
            r.tag ? h('small', r.tag) : null,
            r.trap ? h('a.sm', { href: '#/openings/' + r.trap.course }, icon('book'), this.courseName(r.trap.course) || 'الافتتاح') : null))))
        : h('p.tn-clean', icon('check'), 'ما في غلطات بهالجلسة.'),
      h('div.tn-actions',
        missed.length ? h('button.btn.primary.again', { type: 'button', onclick: () => this.restart(missed.map(m => m.item)) }, icon('restart'), 'عيد الغلطات') : null,
        h('button.btn' + (missed.length ? '' : '.primary'), { type: 'button', onclick: () => this.restart(null) }, icon('shuffle'), 'جلسة جديدة'),
        this.deep ? h('a.btn', { href: '#/train/' + this.meta.id + '?slug=' + this.deep.course }, icon('book'), 'كمان تمارين من نفس الافتتاح') : null,
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب')))
    this.main.hidden = true
    this.root.querySelector('.tn-sum')?.remove()
    this.root.append(sum)
    this.progEl.hidden = true; this.quitBtn.hidden = true
    window.scrollTo({ top: 0, behavior: 'instant' })
    sum.querySelector('h2')?.setAttribute('tabindex', '-1')
    sum.querySelector('h2')?.focus({ preventScroll: true })
  }
  async restart (only) {
    this.root.querySelector('.tn-sum')?.remove()
    this.main.hidden = false; this.progEl.hidden = false; this.quitBtn.hidden = false
    this.sumShown = false
    this.results = []; this.streak = 0; this.best = 0; this.idx = 0; this.deepMissing = null
    if (only) this.items = only
    else { this.deep = null; this.query = { ...this.query, trap: undefined }; this.items = await this.cfg.items(this); if (!this.items.length) return this.empty('ما في تمارين.') }
    this.begin()
  }

  destroy () {
    this.alive = false
    this.cancelMove()
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    this.ro?.disconnect()
    try { this.board.destroy() } catch { /* already gone */ }
  }
}

export function createSession (host, cfg) {
  const S = new Session(host, cfg)
  loadCss().then(() => S.start())
  const un = () => S.destroy()
  un.session = S
  return un
}

// ---- shared flow: find the punishing moves ------------------------------------------------------------------------
/** The student (trapper) must find `line[0]`, the opponent answers `line[1]`, … until the line ends, mate, or `maxStudent`
 *  student moves. Every wrong legal move gets feedback and a retry (2 tries per move, then the move is revealed and must be
 *  played). Illegal attempts never count. opts: {trap, game (at the position the student moves from), line, color,
 *  maxStudent=4, replies (engine list at the first position, enables equally-good alternatives), start=0}.
 *  Resolves {ok, alt, revealed, wrong, completed, studentMoves, mate} or null when cancelled. */
export async function punishLine (S, o) {
  const { trap, game, line, color } = o
  const maxS = o.maxStudent ?? 4
  let idx = o.start ?? 0; let sMoves = 0; let wrong = 0; let revealed = false; let alt = false; let mate = false
  const finish = extra => ({ ok: !revealed, alt, revealed, wrong, studentMoves: sMoves, mate, completed: idx >= line.length || mate, ...extra })
  while (idx < line.length && sMoves < maxS && !game.status().over) {
    const expected = line[idx]
    S.setHintSource(() => ({ fen: game.fen, san: expected }))
    S.prompt(sMoves === 0 && idx === (o.start ?? 0) ? (o.firstPrompt || 'دورك — لاقي الضربة') : 'كمّل — لاقي الضربة اللي بعدها', 'اسحب القطعة أو اضغط عليها وبعدين على المربع')
    let attempts = 0; let forced = false
    for (;;) {
      const fenBefore = game.fen
      const mv = await S.nextMove(game)
      if (!mv) return null
      const peek = game.peek(mv.san)
      if (mv.san === expected) { S.playSan(game, mv.san); S.board.flash(mv.to, 'ok'); break }
      if (!forced && peek?.san.endsWith('#')) { S.playSan(game, mv.san); S.board.flash(mv.to, 'ok'); mate = true; S.say('ok', 'كش مات!', 'نقلة أقوى حتى من نقلة الفخ المخزّنة.'); break }
      if (!forced && idx === (o.start ?? 0) && o.replies && lossIn(o.replies, color, mv.san).loss != null && lossIn(o.replies, color, mv.san).loss <= 50) {
        S.playSan(game, mv.san); S.board.flash(mv.to, 'ok'); alt = true
        S.say('alt', 'نقلة بنفس القوة!', h('p', 'نقلتك ', bdi(mv.san), ' بتعطي تقريباً نفس النتيجة (الفرق أقل من نص بيدق) متل ', bdi(expected), '. الخط المخزّن بيلعب ', bdi(expected), '.'))
        S.setHintSource(null)
        return finish({ ok: !revealed, completed: false })
      }
      // a legal move that is not the punishment: feedback, back to the position, retry once, then reveal
      const info = await S.moveInfo(trap, fenBefore, mv.san, idx === (o.start ?? 0) ? o.replies : null)
      S.board.flash(mv.to, 'bad'); S.shake()
      S.board.set(fenBefore, { last: game.history().at(-1) ? [game.history().at(-1).from, game.history().at(-1).to] : null, animate: true })
      attempts++; wrong++
      if (forced) { S.say('warn', 'العب النقلة المعلّمة', 'ما رح نكمّل غير بنقلة الفخ — السهم الأخضر بيدلّك.'); continue }
      if (attempts >= 2) {
        revealed = true; forced = true
        S.board.mark('hint', [arrowOf(fenBefore, expected, 'move')].filter(Boolean))
        S.say('warn', 'هي نقلة الفخ', h('p', 'النقلة المطلوبة: ', bdi(expected), ' — ', physical(fenBefore, expected), '. العبها لنكمّل الخط.'))
        continue
      }
      S.say('bad', 'مو هيك', h('p', 'نقلتك ', bdi(mv.san), ' — ', info.known ? lossAr(info.loss) + ' من الفرصة.' : 'ما عنا تحليل جاهز إلها، بس مو نقلة الفخ.'), h('p.small', 'جرّب مرة تانية (فيك تاخد تلميح).'))
    }
    S.board.mark('hint', []); S.hintBox.hidden = true
    sMoves++; idx++
    if (game.status().over) { mate = mate || game.status().checkmate; if (!alt) S.say('ok', game.status().checkmate ? 'كش مات!' : 'خلص الخط', 'المهمة انتهت.'); break }
    if (idx >= line.length) break
    if (sMoves >= maxS) { S.say('info', 'ممتاز — كملنا ' + num(maxS) + ' نقلات صح', 'الخط بيكمل أكتر، بس هيك كفاية للتمرين.'); break }
    S.prompt('الخصم عم يردّ…', '', 'wait')
    S.board.allow(null)
    await S.wait(620)
    const reply = line[idx]
    const rm = S.playSan(game, reply)
    if (!rm) break
    const c = trap.coop?.find(x => x.i === idx)
    if (c) S.note('الخصم لعب ', bdi(reply), ' وهي غلطة تانية. خصم أقوى بيلعب ', bdi(c.better), ' — وقتها الخط بيحتاج حساب أكتر.')
    idx++
  }
  S.setHintSource(null)
  S.board.allow(null)
  return finish()
}

/** The student must play ONE sound move (loss <= 50 cp) in a position whose engine candidates are `list` ([{s,c,q}], White-relative).
 *  Used after a correct «no strike» answer (hunter), after the opponent avoided the trap (setup) and for «yes» on a decoy
 *  (single:true = any one move ends it). `decoy` = {san, loss, refute[]}: playing it shows the refutation and what it loses.
 *  Resolves {ok, san, wrong, revealed, decoyPlayed} or null when cancelled. */
export async function soundMove (S, o) {
  const { trap, game, list, color, decoy } = o
  const best = list?.[0]?.s
  S.setHintSource(best && !o.single ? () => ({ fen: game.fen, san: best }) : null)
  let wrong = 0; let revealed = false
  for (;;) {
    const fenBefore = game.fen
    const last = game.history().at(-1)
    const mv = await S.nextMove(game)
    if (!mv) return null
    const l = lossIn(list, color, mv.san)
    let good = l.known ? l.loss <= 50 : false
    let info = null
    if (!l.known) { info = await S.moveInfo(trap, fenBefore, mv.san); good = info.known ? info.loss <= 50 : !list?.length } // no engine data at all → accept any legal move
    if (decoy && mv.san === decoy.san) {
      S.playSan(game, mv.san); S.board.flash(mv.to, 'bad'); S.shake()
      S.board.mark('hint', [arrowOf(fenBefore, mv.san, 'trap')].filter(Boolean))
      S.say('bad', 'وقعت بالخدعة!', h('p', 'الضربة المغرية ', bdi(decoy.san), ' ', decoy.loss != null ? lossAr(decoy.loss) + ' — ' : '', 'الخصم بيردّ عليها بـ ', bdi((decoy.refute || []).slice(0, 4).join(' ')), '.'))
      await S.wait(900)
      await S.playout(game, (decoy.refute || []).slice(0, 4), { every: 800, layer: 'refute', mark: (m) => ({ t: 'arrow', from: m.from, to: m.to, k: 'threat' }) })
      S.setHintSource(null)
      return { ok: false, san: mv.san, wrong: wrong + 1, revealed, decoyPlayed: true }
    }
    if (good) {
      S.playSan(game, mv.san); S.board.flash(mv.to, 'ok'); S.setHintSource(null)
      return { ok: !revealed, san: mv.san, wrong, revealed, decoyPlayed: false }
    }
    if (o.single) {
      S.playSan(game, mv.san); S.setHintSource(null)
      S.say('info', 'نقلة منيحة بس ما كان في ضربة', h('p', 'نقلتك ', bdi(mv.san), ' ', l.known ? '(' + lossAr(l.loss) + ')' : '(ما عنا تحليل إلها)', ' — بس هالوضعية ما فيها ضربة رابحة.'))
      return { ok: false, san: mv.san, wrong: wrong + 1, revealed, decoyPlayed: false }
    }
    S.board.flash(mv.to, 'bad')
    S.board.set(fenBefore, { last: last ? [last.from, last.to] : null, animate: true })
    wrong++
    const txt = l.known ? lossAr(l.loss) : info?.known ? lossAr(info.loss) : 'ما عنا تحليل جاهز لهالنقلة'
    if (wrong >= 2 && !revealed) {
      revealed = true
      if (best) S.board.mark('hint', [arrowOf(fenBefore, best, 'move')].filter(Boolean))
      S.say('warn', 'هاي النقلة السليمة', h('p', 'جرّب ', bdi(best || '—'), ' — ', best ? physical(fenBefore, best) : '', '.'))
    } else S.say('bad', 'مو نقلة سليمة', h('p', 'نقلتك ', bdi(mv.san), ' — ', txt, '.'), h('p.small', 'جرّب مرة تانية.'))
  }
}

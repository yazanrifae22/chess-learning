// خصم عشوائي — the student plays the repertoire from memory against an opponent whose replies come from measured move
// distributions (opponent.chooseReply). Also hosts the shared "play" shell + engine room used by survival.js, understand.js
// and continue.js (namespace pl-). Layout classes of the training hub (tn-*) are reused; extras live in css/play.css.
import { Game } from '../../core/game.js'
import { Board } from '../../core/board.js'
import { posId } from '../../core/ids.js'
import { manifest, course as loadCourse, stats as loadStats, traps as loadTraps, studentMoves } from '../../core/data.js'
import { h, icon, chip, bdi, num, pct, rich } from '../../core/ui.js'
import { store } from '../../core/store.js'
import { chooseReply, PROFILES, describeChoice, DISCLAIMER_AR } from '../../core/opponent.js'
import { engine } from '../../core/engine.js'
import * as coach from '../../core/coach.js'
import { loadCss, loadScope, recordResult, lossAr, val, arrowOf } from './_session.js'

export const meta = { id: 'opponent', title: 'خصم عشوائي', desc: 'العب ضد خصم بيردّ متل لاعبين حقيقيين بمستواك.', icon: 'shuffle', skill: 'recognition', needsEngine: false }

/** Hub counter: verified lines of the courses in scope (manifest only — nothing heavy is loaded). */
export async function available (scope) {
  const m = await manifest()
  return (m?.courses || []).filter(c => scope.slugs.includes(c.slug)).reduce((s, c) => s + (c.verified || 0), 0)
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const loadPlayCss = () => loadCss('css/play.css')
export const turnOf = fen => fen.split(' ')[1]
export const moveNo = ply => Math.ceil(ply / 2)
export const fenParam = fen => encodeURIComponent(fen)
export const analysisHref = fen => '#/analysis?fen=' + fenParam(fen)
export const continueHref = (fen, slug) => '#/train/continue?fen=' + fenParam(fen) + (slug ? '&slug=' + slug : '')
export const COLOR_AR = { w: 'الأبيض', b: 'الأسود' }

/** «الحصان من g1 إلى f3 …» + the SAN in <bdi>. Falls back to the bare SAN. */
export function phys (fen, san, orientation = 'w') {
  let t = ''
  try { t = coach.describeMove(fen, san, { orientation }) } catch { /* ignore */ }
  const f = document.createDocumentFragment()
  if (t) { f.append(rich(t)) } else f.append(bdi(san))
  return f
}

// ---- the shell (board column + panel), same look as the training sessions -------------------------------------------
export function makeShell (host, meta, { sticky = true, onQuit } = {}) {
  const S = { alive: true, timers: new Set(), _mv: null }
  S.fb = h('div.tn-fbwrap', { 'aria-live': 'polite', 'aria-atomic': 'true' })
  S.promptEl = h('div.tn-prompt')
  S.noteEl = h('div.tn-notes')
  S.body = h('div.tn-body')
  S.cardEl = h('div.tn-cardwrap')
  S.ctrl = h('div.tn-ctrl')
  S.boardHost = h('div.tn-board')
  S.stat = h('div.tn-prog.pl-stat')
  S.quitBtn = h('button.tn-quit', { type: 'button', 'aria-label': 'خروج', onclick: () => (onQuit ? onQuit() : (location.hash = '#/train')) }, icon('close'), h('span', 'خروج'))
  S.head = h('header.tn-head', h('a.tn-back', { href: '#/train', 'aria-label': 'رجوع للتدريب' }, icon('right')),
    h('h1.tn-title', icon(meta.icon || 'dumbbell'), h('span', meta.title)), S.stat, S.quitBtn)
  S.boardCol = h('div.tn-boardcol', h('div.tn-boardwrap', S.boardHost), S.ctrl)
  S.panel = h('div.tn-panel', S.promptEl, S.fb, S.noteEl, S.body, S.cardEl)
  S.main = h('div.tn-main', S.boardCol, S.panel)
  S.root = h('section.tn-sess.pl-sess', { dataset: { mode: meta.id, sticky: sticky ? '1' : '0' } }, S.head, S.main)
  host.append(S.root)
  S.board = new Board(S.boardHost, { orientation: 'w' })
  S.board.onMove = mv => { const r = S._mv; if (!r) return; S._mv = null; S.board.allow(null); r(mv) }
  S.board.onReject = () => { if (S._mv) S.illegal() }
  S.board.allow(null)
  if (typeof ResizeObserver !== 'undefined') {
    S.ro = new ResizeObserver(() => S.root.style.setProperty('--tn-bc', S.boardCol.offsetHeight + 'px'))
    S.ro.observe(S.boardCol)
  }
  S.btn = (label, ic, fn, cls = '') => h('button.tn-btn' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', onclick: fn }, ic ? icon(ic) : null, h('span', label))
  S.setCtrl = (...nodes) => S.ctrl.replaceChildren(...nodes.flat().filter(Boolean))
  S.later = (fn, ms) => { const t = setTimeout(() => { S.timers.delete(t); if (S.alive) fn() }, ms); S.timers.add(t); return t }
  S.wait = ms => new Promise(r => S.later(r, reduced() ? Math.min(ms, 60) : ms))
  S.sticky = on => { S.root.dataset.sticky = on ? '1' : '0' }
  S.orient = c => { S.board.orient(c, false); S.color = c }
  S.prompt = (text, sub = '', kind = '') => {
    S.promptEl.className = 'tn-prompt' + (kind ? ' ' + kind : '')
    S.promptEl.replaceChildren(...[h('span.pulse', { 'aria-hidden': 'true' }), h('b', text), sub ? h('small', sub) : null].filter(Boolean))
  }
  const FB_ICON = { ok: 'check', bad: 'x', warn: 'warn', info: 'info', alt: 'star' }
  S.say = (kind, title, ...body) => {
    const kids = body.flat().filter(Boolean)
    const el = h('div.tn-fb.' + kind, h('h4', icon(FB_ICON[kind] || 'info'), title), kids.length ? h('div.tn-fb-b', kids.map(b => (b instanceof Node ? b : h('p', b)))) : null)
    S.fb.replaceChildren(el)
    S.board.say(title)
    S.reveal(el)
    return el
  }
  S.note = (...nodes) => { const p = h('p.tn-note', icon('info'), h('span', nodes)); S.noteEl.append(p); S.reveal(p); return p }
  S.reveal = el => {
    if (!el?.scrollIntoView || !matchMedia('(max-width: 959px)').matches) return
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }))
  }
  S.illegal = () => S.say('warn', 'نقلة غير قانونية', 'القطعة هاي ما بتتحرّك هيك بقواعد الشطرنج. جرّب نقلة تانية — ما انحسبت عليك.')
  S.shake = () => { if (reduced()) return; S.boardHost.classList.remove('tn-shake'); void S.boardHost.offsetWidth; S.boardHost.classList.add('tn-shake'); S.later(() => S.boardHost.classList.remove('tn-shake'), 650) }
  S.show = (game, last = null, animate = true) => {
    const hist = game.history(); const l = hist[hist.length - 1]
    S.board.set(game.fen, { last: last || (l ? [l.from, l.to] : null), animate })
  }
  S.playSan = (game, san, animate = true) => {
    const mv = game.move(san)
    if (mv) S.board.set(game.fen, { last: [mv.from, mv.to], animate })
    return mv
  }
  S.nextMove = game => {
    S.cancelMove()
    S.board.allow(game.legal())
    return new Promise(res => { S._mv = res })
  }
  S.cancelMove = () => { const r = S._mv; S._mv = null; S.board.allow(null); r?.(null) }
  S.clearPanel = () => { S.fb.replaceChildren(); S.noteEl.replaceChildren(); S.cardEl.replaceChildren(); S.body.replaceChildren(); S.board.clearMarks() }
  S.focusBoard = () => {
    if (!matchMedia('(max-width: 959px)').matches || S.root.dataset.sticky === '0') return
    requestAnimationFrame(() => { const r = S.boardCol.getBoundingClientRect(); if (r.bottom > innerHeight - 70) window.scrollTo({ top: Math.max(0, r.top + scrollY - 2), behavior: 'instant' }) })
  }
  S.destroy = () => {
    S.alive = false
    S.cancelMove()
    for (const t of S.timers) clearTimeout(t)
    S.timers.clear(); S.ro?.disconnect()
    try { S.board.destroy() } catch { /* gone */ }
  }
  return S
}

/** Result ring + kpi block shared by the summaries. */
export const ring = (ok, n, label) => {
  const p = n ? Math.round(ok / n * 100) : 0
  return h('div.tn-ring', { style: { '--p': p }, role: 'img', 'aria-label': label || 'النتيجة ' + ok + ' من ' + n }, h('b', num(ok), '/', num(n)), h('small', n ? pct(ok / n) : '—'))
}
export const kpi = (v, label, k = '') => h('div.kpi' + (k ? '.' + k : ''), h('b', v), h('small', label))

// ---- judging a student move against the stored position --------------------------------------------------------------
/** -> {kind:'course'|'alt'|'weak'|'unknown', loss|null}. course = stored repertoire move; alt = analysed within 50 cp;
 *  weak = loss > 50 cp; unknown = no analysis for this move. node = course.pos[posId]; color = the student's colour. */
export function judgeMove (node, color, san) {
  const m = node?.m?.[san]
  if (m && m.r === 's' && !m.x) return { kind: 'course', loss: m.l ?? 0 }
  let loss = null
  if (m && m.l != null) loss = m.l
  else if (node?.b?.length) {
    const mine = node.b.find(x => x.s === san)
    const bv = val(color, node.b[0]); const mv = mine ? val(color, mine) : null
    if (bv != null && mv != null) loss = Math.max(0, bv - mv)
  }
  if (loss == null && m && (m.g === 'best' || m.g === 'ok')) return { kind: 'alt', loss: null }
  if (loss == null) return { kind: 'unknown', loss: null }
  return { kind: loss <= 50 ? 'alt' : 'weak', loss }
}

export const lineThrough = (course, pid) => course?.linesThrough?.(pid)?.[0]?.line || null
const lessonHref = (slug, line, mode = 'guided') => '#/lesson/' + slug + (line ? '/' + line.id : '') + '?mode=' + mode

// ---- the play app (opponent + survival) ------------------------------------------------------------------------------
export class PlayApp {
  /** cfg: {meta, kind:'opponent'|'survival', retry, mode (mastery mode)} */
  constructor (host, query, cfg) {
    this.cfg = cfg; this.query = query || {}; this.alive = true
    this.sh = makeShell(host, cfg.meta, { onQuit: () => this.quit() })
    this.sh.root.__pl = this
    this.sh.root.dataset.kind = cfg.kind
    this.profile = 'club'
    this.results = []
    this.pending = []
    this.init().catch(e => { console.error('[naqla] play', e); this.fatal('صار خطأ وقت تجهيز اللعبة. جرّب تحدّث الصفحة.') })
  }

  fatal (msg) {
    this.sh.main.hidden = true
    this.sh.root.append(h('div.tn-empty', icon('layers'), h('h2', 'ما قدرنا نبدأ'), h('p', msg), h('div.tn-actions', h('a.btn.primary', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب'))))
  }

  async init () {
    await Promise.all([loadCss(), loadPlayCss()])
    const [scope, set] = await Promise.all([loadScope(this.query), loadTraps()])
    await store.ready
    if (!this.alive) return
    this.scope = scope; this.set = set
    this.trapMap = new Map(set.traps.map(t => [t.id, t]))
    this.courses = scope.courses.filter(c => scope.slugs.includes(c.slug) && (c.verified || 0) > 0)
    if (!this.courses.length) { this.fatal('ما في مسارات موثّقة بالنطاق المختار. جرّب «كل الافتتاحيات» من صفحة التدريب.'); return }
    this.slug = this.courses.some(c => c.slug === this.query.slug) ? this.query.slug : this.courses[0].slug
    if (this.cfg.kind === 'survival') this.best = (await store.get('meta', 'survival-best'))?.best || 0
    this.setup()
  }

  async courseData (slug) {
    this.cache ||= new Map()
    if (!this.cache.has(slug)) this.cache.set(slug, Promise.all([loadCourse(slug), loadStats(slug)]).then(([course, stats]) => ({ course, stats })))
    return this.cache.get(slug)
  }

  // ---- setup screen ----------------------------------------------------------------------------------------------
  setup () {
    const sh = this.sh; const surv = this.cfg.kind === 'survival'
    sh.clearPanel(); sh.setCtrl(); sh.stat.replaceChildren(); sh.sticky(false)
    sh.board.set('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { animate: false })
    const meta0 = this.courses.find(c => c.slug === this.slug)
    sh.orient(meta0?.color || 'w')
    sh.prompt(surv ? 'ثلاث أرواح — كل غلطة بتكلّفك روح' : 'اختار الافتتاح والخصم وابدأ', surv ? 'ما في إعادة محاولة: النقلة الغلط بتنلعب عنك' : 'بتلعب من الذاكرة وبتبلّش من أول الرقعة', 'wait')
    const courseSel = h('select.select.pl-course', { 'aria-label': 'الافتتاح', onchange: e => { this.slug = e.target.value; const c = this.courses.find(x => x.slug === this.slug); sh.orient(c?.color || 'w') } },
      this.courses.map(c => h('option', { value: c.slug, selected: c.slug === this.slug }, c.name + ' — ' + (c.color === 'w' ? 'أبيض' : 'أسود'))))
    const keys = ['beginner', 'club', 'trapaware', 'advanced', 'engine']
    const seg = h('div.seg.sm.pl-profiles', { role: 'radiogroup', 'aria-label': 'مستوى الخصم' }, keys.map(k => h('button', {
      type: 'button', role: 'radio', dataset: { v: k }, 'aria-checked': String(k === this.profile), title: PROFILES[k].note,
      onclick: () => { this.profile = k; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === k))); noteEl.textContent = PROFILES[k].note + (k === 'engine' ? ' — بيحتاج تشغيل المحرك (حوالي 7 ميغابايت).' : '') }
    }, PROFILES[k].ar.replace('خصم ', ''))))
    const noteEl = h('p.small.muted.pl-pnote', PROFILES[this.profile].note)
    this.startBtn = h('button.tn-btn.primary.big.pl-start', { type: 'button', onclick: () => this.begin() }, icon('play'), h('span', surv ? 'ابدأ النجاة' : 'ابدأ اللعبة'))
    sh.body.append(h('div.pl-setup',
      surv ? null : h('label.fld', h('span', 'الافتتاح'), courseSel),
      surv ? h('div.pl-rules', h('p', icon('heart'), ' ثلاث أرواح. كل خط بتكمله بسلام بيخلّي الخصم أصعب: نادي ← بيعرف الفخاخ ← متقدّم.'),
        h('p', icon('bolt'), ' النتيجة = أكبر عدد قرارات صح ورا بعض. أحسن نتيجة عندك: ', h('b.pl-best', num(this.best))),
        h('p', icon('shield'), ' الخصم أحياناً بيوجّهك لفخ مضاد — انتبه.')) : h('div.fld', h('span', 'مستوى الخصم'), seg, noteEl),
      h('p.small.muted.pl-disc', icon('info'), ' ', DISCLAIMER_AR)))
    sh.setCtrl(this.startBtn)
    this.focus = () => sh.focusBoard()
  }

  async begin () {
    const sh = this.sh
    this.startBtn.disabled = true
    if (this.cfg.kind === 'opponent' && this.profile === 'engine') {
      sh.say('info', 'عم نشغّل المحرك…', 'بيحمّل مرة وحدة (حوالي 7 ميغابايت).')
      const ok = await engine.load()
      if (!this.alive) return
      if (!ok) { sh.say('warn', 'المحرك ما اشتغل', 'جرّب خصم تاني، أو افتح لوحة التحليل.'); this.startBtn.disabled = false; return }
    }
    sh.clearPanel()
    this.results = []
    if (this.cfg.kind === 'survival') await this.survivalLoop(); else await this.opponentGame()
  }

  // ---- opponent mode ---------------------------------------------------------------------------------------------
  async opponentGame () {
    const { course, stats } = await this.courseData(this.slug)
    if (!course) return this.fatal('ما قدرنا نحمّل الافتتاح.')
    const R = await this.playRound({ slug: this.slug, course, stats, profile: this.profile, retry: 1 })
    if (!R || !this.alive) return
    this.results.push(R)
    await Promise.all(this.pending.splice(0))
    this.opponentSummary(R)
  }

  // ---- one game from the initial position (shared) ----------------------------------------------------------------
  async playRound ({ slug, course, stats, profile, retry, line = null, steer = null, onMiss = null, onOk = null }) {
    const sh = this.sh; const color = course.color
    const game = new Game()
    const R = { slug, course, stats, color, profile, game, line, decisions: [], traps: [], bookPlies: 0, end: null, moves: [], pendingTrap: null, retry, lastReply: null, hooks: { onOk, onMiss } }
    this.R = R
    sh.clearPanel(); sh.sticky(true); sh.orient(color); sh.show(game, null, false)
    sh.focusBoard()
    this.renderStat()
    this.stopFlag = false; this.active = true
    sh.setCtrl(sh.btn('وقّف وشوف النتيجة', 'trophy', () => this.stopNow(), 'stop'))
    for (;;) {
      if (!this.alive) return null
      if (this.stopFlag) { R.end = { reason: 'stopped', n: moveNo(game.history().length || 1) }; break }
      const st = game.status()
      if (st.over) { R.end = { reason: st.checkmate ? 'mate' : 'draw', n: moveNo(game.history().length) }; break }
      const node = course.pos[game.id]
      if (!node) { R.end = { reason: 'left', n: moveNo(game.history().length) }; break }
      let r
      if (game.turn === color) r = await this.studentTurn(R, node, { onMiss, onOk })
      else r = await this.opponentTurn(R, node, steer)
      if (!r) {
        if (this.stopFlag && this.alive) { R.end = { reason: 'stopped', n: moveNo(game.history().length || 1) }; break }
        this.active = false; return null
      }
      if (r.end) { R.end = { ...r.end, n: moveNo(game.history().length || 1) }; break }
    }
    this.active = false
    sh.board.allow(null)
    return R
  }

  renderStat () {
    const R = this.R; const sh = this.sh
    if (this.cfg.kind === 'survival') {
      const lost = this.lostIdx; const pop = this.popRun
      this.lostIdx = null; this.popRun = false
      sh.stat.replaceChildren(
        h('span.pl-hearts', { role: 'img', 'aria-label': 'الأرواح ' + this.lives + ' من 3' }, [0, 1, 2].map(i => h('i.pl-heart' + (i < this.lives ? '' : '.off') + (i === lost ? '.lost' : ''), icon('heart')))),
        h('span.tn-streak.pl-run' + (pop ? '.pop' : ''), { title: 'قرارات صح ورا بعض' }, icon('bolt'), ' ', num(this.run)),
        h('span.pl-pf', PROFILES[R?.profile || this.profile].ar.replace('خصم ', '')))
      return
    }
    const d = R?.decisions || []
    sh.stat.replaceChildren(h('span.pl-pf', PROFILES[this.profile].ar), h('span.tn-count', { title: 'قرارات صح' }, num(d.filter(x => x.ok).length), ' / ', num(d.length)))
  }

  async studentTurn (R, node, hooks) {
    const { game, course, color } = R; const sh = this.sh
    const pid = game.id; const fen0 = game.fen
    const trap = R.pendingTrap; R.pendingTrap = null
    const reps = studentMoves(course, pid).sort((a, b) => (b.n || 0) - (a.n || 0))
    const expected = trap ? trap.punish[0] : reps[0]?.san
    if (!expected) return { end: { reason: 'lineEnd' } }
    const counters = (node.tb || []).map(id => this.trapMap.get(id)).filter(t => t && t.kind === 'counter' && t.status === 'verified' && t.color === color)
    const lastMv = game.history().at(-1)
    sh.prompt('دورك', trap ? 'اسحب القطعة أو اضغط عليها وبعدين على المربع' : 'العب من الذاكرة — اسحب القطعة أو اضغط عليها وبعدين على المربع')
    const t0 = Date.now(); let tries = 0; let first = true
    for (;;) {
      const mv = await sh.nextMove(game)
      if (!mv) return null
      if (trap) return this.trapDecision(R, trap, node, mv, fen0)
      const j = judgeMove(node, color, mv.san)
      if (j.kind === 'course' || j.kind === 'alt') {
        sh.playSan(game, mv.san); sh.board.flash(mv.to, 'ok'); sh.board.mark('hint', [])
        const ok = first
        const d = { pid, ply: game.history().length, san: mv.san, expected, ok, kind: j.kind, loss: j.loss, tries: tries + 1 }
        R.decisions.push(d); R.bookPlies++
        this.recordPos(pid, ok, tries + 1, Date.now() - t0)
        for (const c of counters) this.recordTrap(c, 'defense', true)
        if (j.kind === 'alt') sh.say('alt', 'بديل منيح', h('p', 'نقلتك ', bdi(mv.san), ' بتعطي تقريباً نفس القوة (الفرق أقل من نص بيدق).'), h('p', 'نقلة التحضير: ', bdi(expected), ' — ', phys(fen0, expected, color)))
        else sh.say('ok', ok ? 'صح!' : 'صح — بعد محاولة تانية', h('p', phys(fen0, mv.san, color)))
        hooks.onOk?.(d)
        this.renderStat()
        return {}
      }
      // weaker or unanalysed legal move: feedback, back to the position
      first = false; tries++
      sh.board.flash(mv.to, 'bad'); sh.shake()
      sh.board.set(fen0, { last: lastMv ? [lastMv.from, lastMv.to] : null, animate: true })
      const hit = counters.find(t => t.mistake === mv.san)
      const lossTxt = j.kind === 'weak' ? lossAr(j.loss) + ' حسب تحليل المحرك' : 'ما عنا تحليل جاهز لهالنقلة، وهي مو من التحضير'
      const body = [h('p', 'نقلتك ', bdi(mv.san), ' — ', lossTxt, '.'),
        hit ? h('p', icon('trap'), ' وهي فخ مضاد: ', h('a', { href: '#/traps/' + hit.id }, hit.name)) : null]
      if (tries > R.retry) {
        sh.board.mark('hint', [arrowOf(fen0, expected, 'move')].filter(Boolean))
        sh.playSan(game, expected); sh.board.flash(game.history().at(-1).to, 'info')
        const d = { pid, ply: game.history().length, san: mv.san, expected, ok: false, kind: j.kind, loss: j.loss, tries, revealed: true }
        R.decisions.push(d); R.bookPlies++
        this.recordPos(pid, false, tries, Date.now() - t0)
        if (hit) this.recordTrap(hit, 'defense', false)
        for (const c of counters.filter(c => c !== hit)) this.recordTrap(c, 'defense', true)
        sh.say('warn', 'لعبناها عنك', ...body, h('p', 'نقلة التحضير: ', bdi(expected), ' — ', phys(fen0, expected, color), '.'))
        hooks.onMiss?.(d)
        this.renderStat()
        await sh.wait(this.cfg.kind === 'survival' ? 1100 : 800)
        return {}
      }
      sh.say('bad', 'مو هيك', ...body, h('p', 'نقلة التحضير: ', bdi(expected), ' — ', phys(fen0, expected, color), '.'), h('p.small', 'جرّب مرة تانية (محاولة وحدة إضافية).'))
    }
  }

  /** The opponent has just played a trap mistake: the student must punish it (one attempt, no retry). */
  async trapDecision (R, trap, node, mv, fen0) {
    const { game, color } = R; const sh = this.sh
    const l = (trap.replies || []).map(x => [x.s, val(color, { c: x.c, q: x.q })]).filter(x => x[1] != null)
    const best = l.length ? Math.max(...l.map(x => x[1])) : null
    const mine = l.find(x => x[0] === mv.san)
    const sprung = mv.san === trap.punish[0] || (mine && best != null && best - mine[1] <= 50)
    sh.playSan(game, mv.san)
    sh.board.flash(mv.to, sprung ? 'ok' : 'bad')
    R.bookPlies++
    R.traps.push({ id: trap.id, name: trap.name, ok: !!sprung, played: mv.san, punish: trap.punish[0], pid: posId(fen0) })
    this.recordTrap(trap, 'execution', !!sprung, mv.san)
    const head = h('p', 'الخصم لعب ', bdi(trap.mistake), ' — وهي غلطة موثّقة بالمحرك: ', h('a', { href: '#/traps/' + trap.id }, trap.name), '.')
    if (sprung) {
      sh.say('ok', 'الخصم غلط وإنت عاقبته!', head, h('p', 'نقلتك ', bdi(mv.san), ' هي الضربة الصح.'))
      sh.board.mark('hint', [arrowOf(fen0, mv.san, 'trap')].filter(Boolean))
    } else {
      sh.say('warn', 'الخصم غلط — وفاتتك الضربة', head, h('p', 'الضربة كانت ', bdi(trap.punish[0]), ' — ', phys(fen0, trap.punish[0], color), '. لعبناها عنك.'))
      sh.board.set(fen0, { animate: true })
      await sh.wait(500)
      sh.board.mark('hint', [arrowOf(fen0, trap.punish[0], 'move')].filter(Boolean))
      sh.playSan(game, trap.punish[0])
    }
    R.lastTrap = { id: trap.id, sprung: !!sprung }
    if (sprung) R.hooks.onOk?.({ trap: true, ok: true }); else R.hooks.onMiss?.({ trap: true, ok: false, trapId: trap.id, pid: posId(fen0), expected: trap.punish[0], san: mv.san })
    this.renderStat()
    await sh.wait(sprung ? 600 : 800)
    return {}
  }

  async opponentTurn (R, node, steer) {
    const { game, course, color } = R; const sh = this.sh
    const pid = game.id; const fen0 = game.fen
    sh.board.allow(null)
    sh.prompt('الخصم عم يفكّر…', '', 'wait')
    await sh.wait(560)
    if (!this.alive) return null
    let res = null
    const forced = steer?.(R, node)
    if (forced && game.peek(forced)) res = { san: forced, source: 'book', info: {}, known: true }
    if (!res) {
      const profile = R.profile
      res = await chooseReply({ fen: fen0, posId: pid, course, stats: R.stats, profile, rng: () => Math.random(), engine: profile === 'engine' ? engine : undefined })
    }
    if (!this.alive) return null
    if (!res?.san) return { end: { reason: 'lineEnd' } }
    const mv = sh.playSan(game, res.san)
    if (!mv) return { end: { reason: 'lineEnd' } }
    R.lastReply = { san: mv.san, source: res.source, info: res.info, fen: fen0 }
    R.moves.push(mv.san); R.bookPlies++
    const m = node.m?.[mv.san]
    const dev = !m || !!m.x
    const hit = (node.tb || []).map(id => this.trapMap.get(id)).find(t => t && (t.kind === 'trap' || t.kind === 'mistake') && t.status === 'verified' && t.color === color && t.mistake === mv.san)
    const line = describeChoice(res, R.profile)
    const nextNode = course.pos[game.id]
    const body = [h('p', 'الخصم لعب ', bdi(mv.san), ' — ', phys(fen0, mv.san, color), '.'), line ? h('p.small.pl-ochoice', icon('chart'), ' ', line) : null]
    if (hit) {
      R.pendingTrap = hit; R.trapArmed = hit.id
      sh.say('info', 'ردّ الخصم', ...body)
    } else if (dev && nextNode) {
      const rec = nextNode.b?.[0]?.s
      sh.say('info', 'الخصم طلع عن المنهج', ...body, h('p', icon('info'), ' هاد انحراف حقيقي بيصير بالمباريات الفعلية (مو من خطوط المنهج).',
        rec ? ['الداتا بتنصحك هلق بـ ', bdi(rec), ' — ', phys(game.fen, rec, color), '.'] : ''))
    } else sh.say('info', 'ردّ الخصم', ...body)
    sh.board.flash(mv.to, 'info')
    return {}
  }

  // ---- mastery -----------------------------------------------------------------------------------------------------
  recordPos (pid, ok, attempts, ms) {
    this.pending.push(recordResult({ item: 'pos:' + pid, skill: 'recall', ok, hints: 0, ms, attempts, mode: this.cfg.mode }))
  }

  recordTrap (trap, skill, ok, played) {
    this.pending.push(recordResult({ item: 'trap:' + trap.id, skill, ok, hints: 0, ms: 0, mode: this.cfg.mode, played: ok ? undefined : played }))
  }

  // ---- opponent summary --------------------------------------------------------------------------------------------
  opponentSummary (R) {
    const sh = this.sh; const d = R.decisions
    const okN = d.filter(x => x.ok).length
    const miss = d.filter(x => !x.ok)
    const sprung = R.traps.filter(t => t.ok).length; const missedTraps = R.traps.filter(t => !t.ok)
    const fen = R.game.fen
    const E = R.end || {}
    const endTitle = E.reason === 'stopped' ? 'وقّفت اللعبة بالنقلة ' + num(E.n)
      : E.reason === 'left' ? 'طلعنا من التحضير بالنقلة ' + num(E.n)
      : E.reason === 'lineEnd' ? 'خلص التحضير بالنقلة ' + num(E.n)
        : E.reason === 'mate' ? 'خلصت اللعبة بكش مات' : 'خلصت اللعبة بتعادل'
    const endSub = E.reason === 'left' ? 'الخصم لعب نقلة ما عندنا بياناتها — هاد اللي بيصير بالمباريات الحقيقية. كمّل ضد المحرك أو حلّل الموقف.'
      : E.reason === 'lineEnd' ? 'وصلت لنهاية الخط المخزّن بالدورة.' : 'اللعبة انتهت بقواعد الشطرنج.'
    const reviewRow = x => {
      const ln = lineThrough(R.course, x.pid)
      return h('li', { dataset: { pos: x.pid } },
        h('span.pl-rv', h('b', 'النقلة ' + num(moveNo(x.ply))), ' — لعبت ', bdi(x.san), ', والتحضير ', bdi(x.expected), x.loss != null && x.kind === 'weak' ? h('small', ' (' + lossAr(x.loss) + ')') : null),
        h('a.sm', { href: lessonHref(R.slug, ln) }, icon('book'), 'ادرسها'))
    }
    const sum = h('div.tn-sum.pl-sum', { dataset: { end: E.reason || '', plies: String(R.bookPlies), decisions: String(d.length), ok: String(okN), sprung: String(sprung), missedTraps: String(missedTraps.length) } },
      h('div.tn-sum-h', ring(okN, d.length), h('div', h('h2', icon(E.reason === 'left' ? 'map' : 'check'), endTitle), h('p.muted', endSub))),
      h('div.kpis',
        kpi(num(R.bookPlies), 'نقلة بالتحضير'),
        kpi(d.length ? pct(okN / d.length) : '—', 'دقتك بقراراتك'),
        kpi(num(sprung), 'فخاخ عاقبتها', sprung ? 'ok' : ''),
        kpi(num(missedTraps.length), 'فخاخ فاتتك')),
      R.traps.length ? h('div.pl-traps', h('h3.mini', 'الفخاخ يلي ظهرت'), h('ul', R.traps.map(t => h('li', icon(t.ok ? 'check' : 'x'), h('a', { href: '#/traps/' + t.id }, t.name), h('small', t.ok ? 'عاقبتها' : 'فاتتك — الضربة ' + t.punish))))) : null,
      miss.length ? h('div.tn-missed.pl-review', h('h3.mini', 'مواقف للمراجعة (' + num(miss.length) + ')'), h('ul', miss.map(reviewRow))) : h('p.tn-clean', icon('check'), 'كل قراراتك كانت منيحة.'),
      h('div.tn-actions',
        h('a.btn.primary.pl-to-engine', { href: continueHref(fen, R.slug) }, icon('swords'), 'كمّل ضد المحرك'),
        h('a.btn.pl-to-analysis', { href: analysisHref(fen) }, icon('search'), 'حلّل الموقف'),
        h('button.btn.pl-again', { type: 'button', onclick: () => { this.root?.remove(); sh.main.hidden = false; sh.stat.hidden = false; sh.quitBtn.hidden = false; this.setup() } }, icon('restart'), 'لعبة جديدة'),
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب')))
    sh.cancelMove(); sh.main.hidden = true
    sh.root.querySelector('.pl-sum')?.remove()
    sh.root.append(sum)
    this.root = sum
    window.scrollTo({ top: 0, behavior: 'instant' })
    const h2 = sum.querySelector('h2'); h2.tabIndex = -1; h2.focus({ preventScroll: true })
  }

  // ---- survival (implemented here to share the round engine; survival.js configures it) ------------------------------
  async survivalLoop () { throw new Error('survival loop is provided by survival.js') }

  stopNow () { this.stopFlag = true; this.sh.cancelMove() }

  quit () {
    if (this.active && this.R?.decisions.length) { this.stopNow(); return }
    location.hash = '#/train'
  }

  destroy () { this.alive = false; this.sh.destroy(); try { engine.stop() } catch { /* ignore */ } }
}

export function mount (host, query) {
  const app = new PlayApp(host, query, { meta, kind: 'opponent', retry: 1, mode: 'random' })
  const un = () => app.destroy()
  un.app = app
  return un
}

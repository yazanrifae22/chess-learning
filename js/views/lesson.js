// #/lesson/:slug/:lineId?mode=learn|guided|exam — Learn / Guided practice / Memory exam.
// Optional modules (feature-detected, the lesson works without them): core/coach.js, core/mastery.js,
// core/overlays.js, core/store.js, views/sections/ending.js.
import { Game } from '../core/game.js'
import { Board } from '../core/board.js'
import {
  manifest, course as loadCourse, stats as loadStats, traps as loadTraps, evalFor, classify, lineTraps,
  statsFor, STATUS_AR, CLS_AR, LOSS_AR
} from '../core/data.js'
import { h, icon, chip, bdi, num, pct, pawns, toast, sheet, optional, clear, dots, movesCount, rich } from '../core/ui.js'
import { PIECE_AR_DEF } from '../core/pieces.js'

const opt = p => optional(new URL(p, import.meta.url).href)
const MODES = [['learn', 'تعلّم', 'book'], ['guided', 'تدرّب', 'target'], ['exam', 'اختبار حفظ', 'medal']]
const COACH_HEADS = [
  ['what', 'شو تعمل؟'], ['why', 'ليش عم نعمل هيك؟'], ['threat', 'شو عم يحاول الخصم يعمل؟'], ['trap', 'وين الفخ؟'],
  ['careful', 'شو لازم تنتبه عليه؟'], ['alt', 'شو بصير إذا لعبت غيرها؟'], ['next', 'شو بصير بعد هالحركة؟'], ['memo', 'كيف تحفظها؟']
]
const href = (slug, id, mode) => '#/lesson/' + slug + (id ? '/' + id : '') + (mode && mode !== 'learn' ? '?mode=' + mode : '')
const moveNo = ply => Math.floor(ply / 2) + 1 + (ply % 2 ? '…' : '.')

export async function mount (el, params, query) {
  const L = new Lesson(el)
  await L.open(params.slug, params.lineId, query.mode)
  const un = () => L.destroy()
  un.update = (p, q) => L.update(p, q)
  return un
}

class Lesson {
  constructor (el) {
    this.el = el
    this.timers = new Set()
    this.evalOn = false
    this.threatOn = false
    this.band = 1400
    this.token = 0
    this.onKey = e => this.key(e)
    this.onEsc = e => { if (e.key === 'Escape' && this.full) this.toggleFull(false) }
  }

  // ---- lifecycle ---------------------------------------------------------------------------------
  async open (slug, lineId, mode) {
    this.el.append(h('div.loading', 'عم نحمّل الدرس…'))
    const [m, c, M, coach, overlays, store, trapSet] = await Promise.all([
      manifest(), loadCourse(slug), opt('../core/mastery.js'), opt('../core/coach.js'), opt('../core/overlays.js'), opt('../core/store.js'), loadTraps()])
    clear(this.el)
    if (!c) {
      this.el.append(h('section.empty', h('h1', 'الافتتاح مو موجود'), h('a.btn.primary', { href: '#/openings' }, 'رجوع للافتتاحيات')))
      return
    }
    const pick = (mod, fn) => (mod?.[fn] ? mod : mod?.default?.[fn] ? mod.default : null)
    Object.assign(this, { m, c, M: pick(M, 'record') || pick(M, 'lineMastery'), coach: pick(coach, 'explain'), overlays: pick(overlays, 'threatMarks'), store: store?.store || pick(store, 'get'), trapSet })
    try { await this.store?.ready; this.band = this.store?.settings?.band || 1400 } catch { /* no store */ }
    this.done = await this.loadDone()
    this.st = null
    loadStats(slug).then(st => { this.st = st; if (this.mode === 'learn') this.renderStats() })
    this.build()
    this.setLine(lineId, mode)
    this.focusBoard()
    document.addEventListener('keydown', this.onKey)
    document.addEventListener('keydown', this.onEsc)
  }

  // ---- completed lines (meta/doneLines) ---------------------------------------------------------------
  async loadDone () { try { return (await this.M?.doneLines?.()) || {} } catch { return {} } }
  doneHere () { return Object.values(this.done || {}).filter(e => e && e.slug === this.c.slug).length }
  /** ✓ prefix on done lines + the «المكتملة: X من N» counter; cheap, no rebuild of the select. */
  renderDone () {
    const c = this.c; const n = this.doneHere()
    c.lines.forEach((l, i) => { const o = this.lineSel.querySelector('option[value="' + l.id + '"]'); if (o) o.textContent = this.lineLabel(l, i) })
    if (this.doneCtr) {
      this.doneCtr.dataset.done = String(n); this.doneCtr.dataset.total = String(c.lines.length)
      this.doneCtr.textContent = 'المكتملة: ' + num(n) + ' من ' + num(c.lines.length)
      this.doneCtr.classList.toggle('on', n > 0)
    }
  }

  /** On phones the selectors sit above a sticky board: start with the board fully in view. */
  focusBoard () {
    if (!matchMedia('(max-width: 959px)').matches) return
    requestAnimationFrame(() => {
      const top = this.boardCol.getBoundingClientRect().top + scrollY
      const r = this.boardCol.getBoundingClientRect()
      if (r.bottom > innerHeight - 70) window.scrollTo({ top: Math.max(0, top - 2), behavior: 'instant' })
    })
  }

  update (params, query) {
    if (!this.c || params.slug !== this.c.slug) return false
    this.setLine(params.lineId, query.mode, true)
    this.focusBoard()
    return true
  }

  destroy () {
    this.clearTimers()
    document.removeEventListener('keydown', this.onKey)
    document.removeEventListener('keydown', this.onEsc)
    document.body.classList.remove('board-full')
  }

  later (fn, ms) { const t = setTimeout(() => { this.timers.delete(t); fn() }, ms); this.timers.add(t) }
  clearTimers () { for (const t of this.timers) clearTimeout(t); this.timers.clear() }
  get color () { return this.c.color }
  isStudent (ply) { return (ply % 2 === 0) === (this.c.color === 'w') }
  posAt (ply) { return this.c.pos[this.line.keys[ply]] || null }

  // ---- static layout -----------------------------------------------------------------------------
  build () {
    const c = this.c
    this.courseSel = h('select.select', { 'aria-label': 'الافتتاح', onchange: e => { location.hash = href(e.target.value, null, this.mode) } })
    const groups = [['المنهج الأساسي · بالأبيض', x => x.order <= 4], ['المنهج الأساسي · بالأسود', x => x.order >= 5 && x.order <= 9], ['مكتبة إضافية', x => x.order >= 10]]
    for (const [label, test] of groups) {
      this.courseSel.append(h('optgroup', { label }, (this.m?.courses || []).filter(test).map(x => h('option', { value: x.slug, selected: x.slug === c.slug }, x.name))))
    }
    if (!this.m) this.courseSel.append(h('option', { value: c.slug, selected: true }, c.name))
    this.lineSel = h('select.select.line-sel', { 'aria-label': 'المسار', onchange: e => this.go(e.target.value) })
    this.favBtn = h('button.iconbtn.fav', { type: 'button', 'aria-label': 'أضف للمفضّلة', 'aria-pressed': 'false', onclick: () => this.toggleFav() }, icon('star'))
    this.modeSeg = h('div.seg.modes', { role: 'tablist', 'aria-label': 'طريقة الدرس' },
      MODES.map(([k, t, ic]) => h('button', { type: 'button', role: 'tab', dataset: { mode: k }, 'aria-selected': 'false', onclick: () => { if (k !== this.mode) location.hash = href(c.slug, this.line.id, k) } }, icon(ic), t)))

    this.doneCtr = h('span.done-ctr', { title: 'مسارات لعبتها باختبار حفظ بلا ولا غلطة' })
    const bar = h('div.ls-bar',
      h('div.ls-sel',
        h('label.fld', h('span', 'الافتتاح'), this.courseSel),
        h('label.fld.grow', h('span', 'المسار'), this.lineSel)),
      h('div.ls-nav',
        h('button.iconbtn', { type: 'button', 'aria-label': 'المسار السابق', title: 'المسار السابق', onclick: () => this.stepLine(-1) }, icon('right')),
        h('button.iconbtn', { type: 'button', 'aria-label': 'المسار التالي', title: 'المسار التالي', onclick: () => this.stepLine(1) }, icon('left')),
        h('button.iconbtn', { type: 'button', 'aria-label': 'مسار عشوائي', title: 'مسار عشوائي', onclick: () => this.randomLine() }, icon('shuffle')),
        h('button.iconbtn', { type: 'button', 'aria-label': 'بحث في المسارات', title: 'بحث', onclick: () => this.searchLines() }, icon('search')),
        this.favBtn, this.doneCtr),
      this.modeSeg)
    this.info = h('div.ls-info')
    this.banner = h('div.ls-banner')

    // board column
    this.boardHost = h('div.ls-board')
    this.board = new Board(this.boardHost, { orientation: c.color })
    this.board.onMove = mv => this.userMove(mv)
    this.board.onReject = () => this.say('هالنقلة مو قانونية.', 'bad')
    this.ctrl = h('div.ls-ctrl')
    this.boardCol = h('div.ls-boardcol', h('div.ls-boardwrap', this.boardHost), this.ctrl)

    // panel
    this.evalBtn = h('button.tool', { type: 'button', 'aria-pressed': 'false', onclick: () => { this.evalOn = !this.evalOn; this.renderEval() } }, icon('gauge'), 'التقييم')
    this.threatBtn = this.overlays?.threatMarks ? h('button.tool', { type: 'button', 'aria-pressed': 'false', onclick: () => { this.threatOn = !this.threatOn; this.renderThreats() } }, icon('warn'), 'التهديدات') : null
    this.playFrom = h('a.tool', { href: '#/analysis' }, icon('play'), 'العب من هذا الوضع')
    this.tools = h('div.ls-tools', this.evalBtn, this.threatBtn, this.playFrom)
    this.status = h('div.ls-status')
    this.content = h('div.ls-content', { 'aria-live': 'polite' })
    this.evalBox = h('div.ls-eval', { hidden: true })
    this.movesBox = h('div.ls-moves', { dir: 'ltr' })
    this.statsBox = h('div.ls-stats')
    this.panel = h('div.ls-panel', this.status, this.content, this.evalBox, this.tools, h('div.ls-movewrap', h('h3.mini', 'تسلسل النقلات'), this.movesBox), this.statsBox)

    this.root = h('section.lesson', bar, this.info, this.banner, h('div.ls-main', this.boardCol, this.panel))
    this.el.append(this.root)
  }

  // ---- line & mode selection ---------------------------------------------------------------------
  setLine (lineId, mode, first = false) {
    const initial = !this.line
    const c = this.c
    mode = MODES.some(([k]) => k === mode) ? mode : 'learn'
    const l = (lineId && c.line(lineId)) || c.lines.find(x => x.mandatory) || c.lines[0]
    this.line = l
    this.mode = mode
    this.root.dataset.mode = mode
    if (mode !== 'learn') this.evalOn = false
    if (lineId !== l.id) history.replaceState(null, '', href(c.slug, l.id, mode))
    this.session = { decisions: 0, firstTry: 0, errors: 0, offbook: 0, unknown: 0, misses: 0, hints: 0, branch: 0, t0: Date.now() }
    this.decision = null
    this.full && this.toggleFull(false)
    this.board.orient(c.color, !initial)
    this.board.clearMarks()
    this.renderBar()
    this.renderInfo()
    this.renderBanner()
    this.renderCtrl()
    this.goto(0, false)
    this.renderStats()
    this.oppMsg = null
    if (mode !== 'learn') this.flow()
  }

  go (id, mode = this.mode) { location.hash = href(this.c.slug, id, mode) }
  stepLine (d) {
    const ls = this.c.lines; const i = ls.indexOf(this.line)
    this.go(ls[(i + d + ls.length) % ls.length].id)
  }

  randomLine () {
    const ls = this.c.lines.filter(l => l !== this.line)
    if (ls.length) this.go(ls[Math.floor(Math.random() * ls.length)].id)
  }

  lineLabel (l, i) { return (this.done?.[l.id] ? '✓ ' : '') + (this.mode === 'exam' ? 'مسار رقم ' + num(i + 1) + ' · ' + movesCount(l.moves.length) : l.name) }

  renderBar () {
    const c = this.c
    clear(this.lineSel)
    const byGroup = new Map()
    c.lines.forEach((l, i) => { const g = this.mode === 'exam' ? 'المسارات' : (l.group || 'مسارات'); if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push([l, i]) })
    for (const [g, ls] of byGroup) {
      this.lineSel.append(h('optgroup', { label: g }, ls.map(([l, i]) => h('option', { value: l.id, selected: l === this.line }, this.lineLabel(l, i)))))
    }
    this.lineSel.value = this.line.id
    this.renderDone()
    this.modeSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === this.mode)))
    this.isFav().then(on => { this.favBtn.setAttribute('aria-pressed', String(on)); this.favBtn.classList.toggle('on', on); this.favBtn.setAttribute('aria-label', on ? 'شيل من المفضّلة' : 'أضف للمفضّلة') })
  }

  renderInfo () {
    const c = this.c; const l = this.line; const exam = this.mode === 'exam'
    clear(this.info)
    const statusK = { verified: 'ok', review: 'warn', unverified: 'muted' }[l.status] || 'muted'
    const traps = lineTraps(c, l)
    const lvChip = chip('جديد', 'lvl0', null, { title: 'مستوى الإتقان' })
    masteryInto(lvChip, this.M, l, c.color)
    put(this.info,
      chip(STATUS_AR[l.status] || l.status, statusK + ' status', l.status === 'verified' ? 'check' : l.status === 'review' ? 'warn' : 'info'),
      lvChip,
      !exam && l.group ? chip(l.group, 'fam', 'layers') : null,
      !exam && l.cls ? chip(CLS_AR[l.cls] || l.cls, 'cls') : null,
      h('span.meta', 'الصعوبة', dots(Math.max(1, 6 - (c.rating?.[0] ?? 3)), 5, 'الصعوبة')),
      !exam && traps.any ? h('a.chip.trap', { href: '#/traps/' + (traps.tr[0] || traps.tb[0]) }, icon('trap'), 'فيه فخ بهالمسار') : null,
      !exam && l.opp?.length ? chip('فيه غلطة للخصم', 'opp', 'bolt') : null,
      chip(c.color === 'w' ? 'تلعب بالأبيض' : 'تلعب بالأسود', 'side-' + c.color))
  }

  renderBanner () {
    const l = this.line; const exam = this.mode === 'exam'
    clear(this.banner)
    if (l.mandatory) return
    if (l.status === 'unverified') {
      this.banner.append(h('div.banner.muted', icon('info'), h('div', h('b', 'هذا المسار غير موثّق بعد'),
        h('p', 'لسا ما انفحص بالمحرك، فممكن يكون فيه نقلات مو دقيقة. بتقدر تتعلّمه، بس ما بيدخل بالمراجعة الإجبارية.'))))
    } else if (l.status === 'review') {
      const issues = exam ? [] : (l.issues || [])
      this.banner.append(h('div.banner.warn', icon('warn'), h('div', h('b', 'قيد المراجعة: في نقلة من نقلاتك بهالمسار مو دقيقة'),
        issues.length
          ? h('ul.issues', issues.map(is => h('li',
            'النقلة ', bdi(moveNo(is.ply) + is.san), ' بتخسر تقريباً ', h('b', pawns(is.loss) + ' بيدق'),
            is.better ? ['، والمحرك بيفضّل ', bdi(is.better), ' (', evalFor(this.color, [is.betterCp, is.betterMate]).text, ')'] : null)))
          : h('p', exam ? 'التفاصيل مخفية بالاختبار.' : 'ما في تفاصيل.'))))
    } else if (l.status === 'verified') {
      this.banner.append(h('div.banner.info', icon('info'), h('div', h('b', 'مسار موثّق من المكتبة الإضافية'), h('p', 'اختياري — مو جزء من المنهج الإجباري.'))))
    }
  }

  renderCtrl () {
    const b = (ic, label, fn, cls = '') => h('button.cbtn' + cls, { type: 'button', 'aria-label': label, title: label, onclick: fn }, icon(ic))
    const wide = (ic, text, fn, cls = '') => h('button.cbtn.wide' + cls, { type: 'button', onclick: fn }, icon(ic), h('span', text))
    clear(this.ctrl)
    const flip = b('flip', 'اقلب الرقعة', () => this.board.flip())
    this.fullBtn = b('expand', 'ملء الشاشة', () => this.toggleFull())
    const restart = b('restart', 'من البداية', () => this.restart())
    if (this.mode === 'learn') {
      this.prevBtn = b('right', 'النقلة السابقة', () => this.step(-1))
      this.nextBtn = wide('left', 'التالي', () => (this.ply >= this.line.moves.length ? this.stepLine(1) : this.step(1)), '.primary')
      this.ctrl.append(restart, this.prevBtn, this.nextBtn, flip, this.fullBtn)
    } else {
      this.undoBtn = b('undo', 'ارجع خطوة', () => this.undoDecision())
      this.hintBtn = this.mode === 'guided'
        ? wide('bulb', 'تلميح', () => this.hint(), '.hint')
        : wide('eye', 'ما بعرف — فرجيني', () => this.reveal(), '.hint')
      this.ctrl.append(restart, this.undoBtn, this.hintBtn, flip, this.fullBtn)
    }
  }

  // ---- position --------------------------------------------------------------------------------
  goto (ply, animate = true) {
    const l = this.line
    ply = Math.max(0, Math.min(l.moves.length, ply))
    this.clearTimers()
    this.ply = ply
    this.game = Game.fromMoves(l.moves.slice(0, ply))
    const h1 = this.game.history(); const last = h1[h1.length - 1]
    this.lastSq = last ? [last.from, last.to] : null
    this.board.set(this.game.fen, { last: this.lastSq, animate })
    this.board.allow(null)
    this.board.mark('hint', [])
    this.board.mark('move', [])
    this.board.mark('fb', [])
    this.playFrom.href = '#/analysis?fen=' + encodeURIComponent(this.game.fen)
    this.renderMoves()
    this.renderEval()
    this.renderThreats()
    if (this.mode === 'learn') this.renderLearn()
  }

  step (d) {
    if (this.mode !== 'learn') return
    const p = this.ply + d
    if (p < 0 || p > this.line.moves.length) return
    this.goto(p, Math.abs(d) === 1)
  }

  restart () {
    this.session = { decisions: 0, firstTry: 0, errors: 0, offbook: 0, unknown: 0, misses: 0, hints: 0, branch: 0, t0: Date.now() }
    this.goto(0, true)
    if (this.mode !== 'learn') this.flow()
  }

  renderMoves () {
    const l = this.line; const box = this.movesBox
    clear(box)
    const upto = this.mode === 'learn' ? l.moves.length : this.ply
    for (let i = 0; i < upto; i++) {
      if (i % 2 === 0) box.append(h('span.mn', (i / 2 + 1) + '.'))
      const cls = i === this.ply - 1 ? 'cur' : i >= this.ply ? 'fut' : ''
      const b = h('button.mv', { type: 'button', class: cls, disabled: this.mode !== 'learn', 'aria-label': 'روح على النقلة ' + (i + 1) + ': ' + l.moves[i], onclick: () => this.goto(i + 1, Math.abs(i + 1 - this.ply) === 1) }, l.moves[i])
      box.append(b)
    }
    if (!upto) box.append(h('span.mn', '—'))
    const cur = box.querySelector('.cur')
    if (cur) box.scrollTop = cur.offsetTop - box.offsetTop - 30
  }

  say (text, kind = 'info') { this.board.say(text); if (kind === 'bad') toast(text, 'bad', 1600) }

  // ---- learn mode ------------------------------------------------------------------------------
  async renderLearn () {
    const my = ++this.token
    const l = this.line; const p = this.ply; const len = l.moves.length
    clear(this.content); clear(this.status)
    this.prevBtn && (this.prevBtn.disabled = p === 0)
    if (this.nextBtn) this.nextBtn.querySelector('span').textContent = p >= len ? 'المسار التالي' : 'التالي'
    this.status.append(this.progressBar(p, len, p >= len ? 'خلص المسار' : (this.isStudent(p) ? 'دورك' : 'دور الخصم') + ' · النقلة ' + num(Math.floor(p / 2) + 1)))
    if (p >= len) { this.renderStats(); return this.finish() }

    const san = l.moves[p]
    const mv = this.game.peek(san)
    if (mv) this.board.mark('move', [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }])
    const pos = this.posAt(p); const nextPos = this.posAt(p + 1)
    if (this.isStudent(p)) quiet(() => this.M?.view?.('pos:' + l.keys[p]))

    const card = h('div.move-card' + (this.isStudent(p) ? '.mine' : '.theirs'),
      h('div.mc-head', h('span.who', this.isStudent(p) ? 'نقلتك' : 'نقلة الخصم'), h('span.big-san', bdi(moveNo(p) + ' ' + san))),
      h('p.phys', physical(mv)))
    const g = pos?.m?.[san]?.g
    if (g) card.append(h('div.mc-eval', chip(LOSS_AR[g] || g, 'g-' + g), ' ', h('small', 'تقييم بعد النقلة: ', h('b', evalFor(this.color, { c: pos.m[san].c, q: pos.m[san].q }).text))))
    this.content.append(card)
    if (p === 0 && (l.story || l.plan)) this.content.append(h('details.story', { open: !!l.story }, h('summary', 'قصة المسار'), h('p', l.story || l.plan)))
    const coachBox = h('div.coach')
    this.content.append(coachBox)
    if (l.reasons?.[p]) coachBox.append(h('div.coach-own', icon('bulb'), h('p', rich(l.reasons[p]))))
    if (pos?.note) coachBox.append(h('div.coach-own', icon('info'), h('p', pos.note)))
    this.renderStats()
    const ex = await this.explain(p)
    if (my !== this.token) return
    let any = false
    if (ex) {
      for (const [k, t] of COACH_HEADS) {
        if (!ex[k]) continue
        any = true
        coachBox.append(h('section.coach-sec', { dataset: { k } }, h('h4', t), h('p', rich(ex[k]))))
      }
    }
    if (!any && !l.reasons?.[p]) {
      coachBox.append(h('section.coach-sec', h('h4', 'شو تعمل؟'), h('p', physical(mv))))
      const memo = p >= len - 2 ? (l.plan || l.hint || this.c.cue) : null
      if (memo) coachBox.append(h('section.coach-sec', h('h4', 'كيف تحفظها؟'), h('p', memo)))
    }
  }

  async explain (p) {
    if (!this.coach?.explain) return null
    const l = this.line
    const pos = this.posAt(p)
    const ids = [...(pos?.tr || []), ...(pos?.tb || [])]
    const ctx = {
      fen: this.game.fen, san: l.moves[p], ply: p, orientation: this.board.orientation, color: this.c.color, line: l,
      pos, nextPos: this.posAt(p + 1), stats: statsFor(this.st, l.keys[p], this.band), band: this.band,
      course: this.c, getPos: id => this.c.pos[id],
      traps: this.trapSet.traps.filter(t => ids.includes(t.id))
    }
    try { return await this.coach.explain(ctx) } catch (e) { console.warn('[naqla] coach', e); return null }
  }

  progressBar (p, len, label) {
    return h('div.prog-row', h('b', label), h('span.cnt', num(p) + ' / ' + num(len)),
      h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': len, 'aria-valuenow': p, 'aria-label': 'التقدّم بالمسار' }, h('i', { style: { width: (len ? p / len * 100 : 0) + '%' } })))
  }

  renderStats () {
    const box = this.statsBox
    clear(box)
    if (this.mode !== 'learn' || !this.st) return
    const key = this.line.keys[this.ply]
    const s = statsFor(this.st, key, this.band)
    const bands = (this.m?.bands || [1000, 1200, 1400, 1600, 1800, 2000]).filter(b => this.st[key]?.[String(b)])
    if (!bands.length) return
    const seg = h('div.seg.sm.bands', { role: 'radiogroup', 'aria-label': 'مستوى اللاعبين' },
      bands.map(b => h('button', { type: 'button', role: 'radio', 'aria-checked': String(b === this.band), onclick: () => { this.band = b; quiet(() => this.store?.saveSettings?.({ band: b })); this.renderStats() } }, String(b))))
    const head = h('div.st-head', h('h3.mini', 'شو بيلعبوا اللاعبين بمستواك هون'), seg)
    box.append(head)
    if (!s) { box.append(h('p.muted', 'ما في بيانات كافية لمستوى ' + this.band + '. اختار مستوى تاني.')); return }
    const lineMove = this.line.moves[this.ply]
    box.append(h('p.st-sub', 'من ' + num(s.games) + ' مباراة على Lichess (تصنيف ' + s.band + '–' + (s.band + 199) + ')', s.small ? chip('عيّنة صغيرة', 'warn') : null))
    const list = h('ol.st-list')
    for (const mv of s.moves.slice(0, 6)) {
      const tot = mv.w + mv.d + mv.b || 1
      list.append(h('li', { class: mv.san === lineMove ? 'is-line' : '' },
        h('span.st-san', bdi(mv.san)),
        h('span.st-bar', h('i', { style: { width: Math.max(2, mv.share * 100) + '%' } })),
        h('span.st-pct', pct(mv.share)),
        h('span.wdl', { title: 'فوز الأبيض / تعادل / فوز الأسود', dir: 'ltr' },
          h('i.w', { style: { flexGrow: mv.w / tot } }), h('i.d', { style: { flexGrow: mv.d / tot } }), h('i.b', { style: { flexGrow: mv.b / tot } }))))
    }
    box.append(list, h('p.legend', h('span.lg.lw', 'فوز الأبيض'), h('span.lg.ld', 'تعادل'), h('span.lg.lb', 'فوز الأسود'), lineMove ? h('span.lg.ll', 'نقلة المسار') : null))
  }

  // ---- eval & threats --------------------------------------------------------------------------
  renderEval () {
    this.evalBtn.setAttribute('aria-pressed', String(this.evalOn))
    this.evalBtn.hidden = this.mode === 'exam'
    const box = this.evalBox
    clear(box)
    box.hidden = !this.evalOn || this.mode === 'exam'
    if (box.hidden) return
    const pos = this.posAt(this.ply)
    const ev = evalFor(this.color, pos?.e)
    const cpBar = ev.mate != null ? (ev.mate > 0 ? 100 : 0) : ev.cp == null ? 50 : 50 + 50 * Math.tanh(ev.cp / 400)
    box.append(h('div.ev-top',
      h('div.ev-num', { class: ev.good === true ? 'good' : ev.good === false ? 'bad' : '' }, h('bdi', { dir: 'ltr' }, ev.text)),
      h('div.ev-txt', h('b', ev.who), h('small', ev.depth ? 'محرك Stockfish · العمق ' + ev.depth : 'العمق: غير معروف', ' · من جهتك')),
      h('div.ev-bar', { 'aria-hidden': 'true' }, h('i', { style: { width: cpBar + '%' } }))))
    if (pos?.u) box.append(h('p.muted.small', 'تنبيه: تقييم هالوضع ما كان ثابت بين أعماق التحليل.'))
    const best = pos?.b || []
    if (!best.length) { box.append(h('p.muted', 'أفضل نقلات المحرك: غير معروف')); return }
    box.append(h('ol.ev-lines', best.map(b => h('li', h('span.ev-s', bdi(b.s)), h('span.ev-v', h('bdi', { dir: 'ltr' }, evalFor(this.color, { c: b.c, q: b.q }).text)), h('span.ev-pv', bdi((b.pv || []).slice(0, 6).join(' ')))))))
  }

  renderThreats () {
    if (!this.threatBtn) return
    this.threatBtn.setAttribute('aria-pressed', String(this.threatOn))
    let marks = []
    if (this.threatOn) { try { marks = this.overlays.threatMarks(this.game.raw) || [] } catch (e) { console.warn(e) } }
    this.board.mark('threats', marks)
  }

  // ---- guided / exam flow ----------------------------------------------------------------------
  flow () {
    const l = this.line; const p = this.ply
    if (p >= l.moves.length) return this.finish()
    if (!this.isStudent(p)) {
      this.board.allow(null)
      this.prompt('الخصم عم يفكّر…', 'wait')
      this.later(() => this.opponentMove(), p === 0 ? 650 : 480)
      return
    }
    this.decision = { ply: p, t0: Date.now(), hint: 0, counted: false, fenBefore: this.game.fen, lastBefore: this.lastSq }
    this.board.allow(this.game.legal())
    this.renderDecision()
  }

  opponentMove () {
    const p = this.ply; const san = this.line.moves[p]
    this.goto(p + 1, true)
    this.oppMsg = san
    this.flow()
  }

  renderDecision (feedback = null) {
    const l = this.line; const p = this.ply; const exam = this.mode === 'exam'
    clear(this.status); clear(this.content)
    const done = l.moves.slice(0, p).filter((_, i) => this.isStudent(i)).length
    const total = l.moves.filter((_, i) => this.isStudent(i)).length
    this.status.append(this.progressBar(done, total, exam ? 'اختبار حفظ' : 'تدريب موجّه'))
    if (exam) this.content.append(h('div.banner.exam', icon('medal'), h('p', 'اختبار حفظ: المطلوب نقلة المنهج بالضبط. في نقلات تانية سليمة شطرنجياً وما بتنحسب عليك غلط شطرنج')))
    const side = this.c.color === 'w' ? 'الأبيض' : 'الأسود'
    if (this.oppMsg && p > 0) this.content.append(h('p.opp-said', 'الخصم لعب ', bdi(moveNo(p - 1) + ' ' + this.oppMsg)))
    this.content.append(h('div.prompt', h('span.pulse', { 'aria-hidden': 'true' }), h('b', 'دورك: العب نقلة ' + side), h('small', 'اسحب القطعة أو اضغط عليها وبعدين على المربع')))
    if (feedback) { this.content.append(feedback); this.reveal2(feedback) }
    if (this.decision?.hintText) this.content.append(h('div.hint-box', icon('bulb'), h('p', rich(this.decision.hintText))))
    if (this.hintBtn) {
      const lvl = this.decision?.hint || 0
      const sp = this.hintBtn.querySelector('span')
      if (this.mode === 'guided') sp.textContent = lvl >= 3 ? 'التلميح كامل' : 'تلميح ' + (lvl + 1) + '/3'
      this.hintBtn.disabled = this.mode === 'guided' && lvl >= 3
    }
    if (this.undoBtn) this.undoBtn.disabled = this.prevStudentPly(p) == null
  }

  /** Phones: the panel scrolls under the sticky board — bring new feedback into the visible strip. */
  reveal2 (el) {
    if (!matchMedia('(max-width: 959px)').matches) return
    requestAnimationFrame(() => {
      const bc = this.boardCol.getBoundingClientRect(); const r = el.getBoundingClientRect()
      const visTop = bc.height + 6 // the board column sticks at top:0 once scrolled
      if (r.top < visTop || r.top > innerHeight - 140) window.scrollBy({ top: r.top - visTop, behavior: 'smooth' })
    })
  }

  prompt (text, kind) {
    clear(this.content)
    if (this.mode === 'exam') this.content.append(h('div.banner.exam', icon('medal'), h('p', 'اختبار حفظ: المطلوب نقلة المنهج بالضبط. في نقلات تانية سليمة شطرنجياً وما بتنحسب عليك غلط شطرنج')))
    this.content.append(h('div.prompt.' + kind, h('span.pulse', { 'aria-hidden': 'true' }), h('b', text)))
  }

  prevStudentPly (p) {
    for (let i = p - 1; i >= 0; i--) if (this.isStudent(i)) return i
    return null
  }

  undoDecision () {
    const q = this.prevStudentPly(this.ply)
    if (q == null) return
    this.oppMsg = null
    this.goto(q, true)
    this.flow()
  }

  record (ok, verdict, played) {
    const d = this.decision
    if (!d || d.counted) return
    d.counted = true
    this.session.decisions++
    if (ok && !d.hint) this.session.firstTry++
    const ev = { item: 'pos:' + this.line.keys[d.ply], skill: 'recall', ok, hints: d.hint, ms: Date.now() - d.t0, mode: this.mode, expected: this.line.moves[d.ply], played, verdict, line: this.line.id, at: new Date().toISOString() }
    quiet(() => this.M?.record?.(ev))
  }

  userMove ({ san }) {
    const d = this.decision
    if (!d || this.mode === 'learn') return
    this.board.allow(null)
    const l = this.line; const p = this.ply; const exam = this.mode === 'exam'
    const expected = l.moves[p]
    const pos = this.posAt(p)
    const after = this.game.peek(san)
    if (san === expected) {
      this.record(!d.missed, 'line', san)
      return this.accept(p, null)
    }
    const cl = classify(pos, san)
    if (cl.kind === 'repertoire') {
      const alt = this.c.linesThrough(l.keys[p]).find(x => x.line.moves[x.ply] === san && x.line.keys[x.ply] === l.keys[p])
      if (alt) {
        this.record(!d.missed, 'branch', san)
        this.session.branch++
        return this.accept(alt.ply, alt.line)
      }
    }
    // not accepted: show the played move, then explain
    const afterGame = new Game(this.game.fen); afterGame.move(san)
    this.board.mark('hint', [])
    this.board.set(afterGame.fen, { last: after ? [after.from, after.to] : null, animate: false })
    const fb = h('div.fb')
    const m = cl.m
    const evMine = m ? evalFor(this.color, { c: m.c, q: m.q }) : null
    const expM = pos?.m?.[expected]
    const evExp = expM ? evalFor(this.color, { c: expM.c, q: expM.q }) : null
    if (exam) {
      d.missed = true
      this.session.misses++
      this.record(false, cl.kind, san)
      fb.classList.add('miss')
      put(fb, h('h4', icon('x'), 'مو نقلة المنهج'),
        h('p', 'نقلتك ', bdi(san), cl.kind === 'error'
          ? [' — وكمان شطرنجياً هي ', h('b', LOSS_AR[m.g]), ' (بتخسر تقريباً ', pawns(m.l), ' بيدق).']
          : cl.kind === 'sound' ? ' سليمة شطرنجياً، بس المطلوب هون نقلة المنهج بالضبط. ما بتنحسب غلط شطرنج.' : ' ما عنا تحليل إلها. المطلوب نقلة المنهج.'),
        h('p', 'نقلة المنهج: ', bdi(expected), ' — شوف السهم وارجع العبها.'))
      this.later(() => { this.revert(); this.showExpected(); this.renderDecision(fb) }, 900)
      this.renderDecision(fb)
      return
    }
    if (cl.kind === 'sound') {
      this.session.offbook++
      this.record(false, 'sound', san)
      d.missed = true
      const loss = m.l != null && expM?.l != null ? Math.max(0, m.l - expM.l) : null
      const pv = pos?.b?.find(b => b.s === san)?.pv
      fb.classList.add('sound')
      put(fb, h('h4', icon('check'), 'نقلة سليمة، بس مو نقلة منهجنا'),
        h('p', 'نقلتك ', bdi(san), ' (', h('b', LOSS_AR[m.g]), ') — تقييمها ', h('b', h('bdi', { dir: 'ltr' }, evMine.text)),
          evExp ? [' ، ونقلة المنهج ', bdi(expected), ' تقييمها ', h('b', h('bdi', { dir: 'ltr' }, evExp.text))] : null, '.'),
        loss != null ? h('p', loss <= 10 ? 'الفرق تقريباً ما في.' : ['الفرق تقريباً ', h('b', pawns(loss) + ' بيدق'), ' لصالح نقلة المنهج.']) : null,
        pv ? h('p.small', 'خط المحرك بعد نقلتك: ', bdi(pv.join(' '))) : null,
        h('p.muted.small', 'هي مو غلطة شطرنج وما رح تنحسب عليك غلط. بس منهجنا بيلعب غيرها لأن الخطة مبنية عليها.'),
        this.choiceRow())
    } else if (cl.kind === 'error') {
      this.session.errors++
      this.record(false, 'error', san)
      d.missed = true
      const nextPos = m.t ? this.c.pos[m.t] : null
      const ref = nextPos?.b?.[0]
      fb.classList.add('error')
      put(fb, h('h4', icon('x'), 'هي ' + (LOSS_AR[m.g] || 'غلطة')),
        h('p', 'نقلتك ', bdi(san), ' بتخسر تقريباً ', h('b', pawns(m.l) + ' بيدق'), ' — التقييم صار ', h('b', h('bdi', { dir: 'ltr' }, evMine.text)), ' (', evMine.who, ').'),
        ref ? h('p', 'ردّ المحرك عليها: ', bdi(ref.s), ref.pv?.length > 1 ? [' — ', bdi(ref.pv.slice(0, 5).join(' '))] : null) : h('p.muted', 'ردّ المحرك: غير معروف'),
        h('p', 'نقلة المنهج: ', bdi(expected), evExp ? [' (', h('bdi', { dir: 'ltr' }, evExp.text), ')'] : null),
        this.choiceRow())
      if (ref) {
        const g2 = new Game(afterGame.fen); const rm = g2.peek(ref.s)
        if (rm) this.board.mark('fb', [{ t: 'arrow', from: rm.from, to: rm.to, k: 'threat' }])
      }
    } else {
      this.session.unknown++
      this.record(false, 'unknown', san)
      d.missed = true
      fb.classList.add('unknown')
      put(fb, h('h4', icon('info'), 'ما عنا تحليل جاهز لهالنقلة'),
        h('p', 'نقلتك ', bdi(san), ' برّا المنهج وما انحلّلت مسبقاً. ما منحسبها غلطة كبيرة، بس منحسبها «برّا المنهج».'),
        h('a.btn.sm', { href: '#/analysis?fen=' + encodeURIComponent(afterGame.fen) }, icon('board'), 'حلّلها بالمحرك'),
        this.choiceRow())
    }
    this.renderDecision(fb)
  }

  choiceRow () {
    return h('div.fb-act',
      h('button.btn.sm.primary', { type: 'button', onclick: () => { this.revert(); this.renderDecision() } }, icon('restart'), 'جرّب مرة تانية'),
      h('button.btn.sm', { type: 'button', onclick: () => { this.revert(); this.showExpected(); this.renderDecision() } }, icon('eye'), 'فرجيني نقلة المنهج'))
  }

  revert () {
    const d = this.decision
    this.board.set(d.fenBefore, { last: d.lastBefore, animate: true })
    this.board.mark('fb', [])
    this.board.mark('hint', d.hintMarks || [])
    this.board.allow(this.game.legal())
  }

  showExpected () {
    const d = this.decision
    const mv = this.game.peek(this.line.moves[this.ply])
    const marks = mv ? [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }] : []
    this.board.mark('hint', marks)
    if (d) d.hintMarks = marks
    if (d && this.mode === 'guided' && d.hint < 3) { d.hint = 3; this.session.hints++ }
  }

  accept (ply, newLine) {
    const d = this.decision
    if (newLine && newLine !== this.line) {
      this.line = newLine
      history.replaceState(null, '', href(this.c.slug, newLine.id, this.mode))
      this.renderBar(); this.renderInfo(); this.renderBanner()
      toast(this.mode === 'exam' ? 'نقلة من المنهج — فرع تاني. كمّلنا عليه.' : 'هي كمان نقلة من منهجنا، بس من فرع تاني. كمّلنا على: ' + newLine.name, 'ok', 3200)
    }
    this.board.flash(this.game.peek(this.line.moves[ply])?.to || 'e4', 'ok')
    this.goto(ply + 1, true)
    this.oppMsg = null
    this.decision = null
    if (d) this.later(() => this.flow(), 30)
    else this.flow()
  }

  hint () {
    const d = this.decision
    if (!d || this.mode !== 'guided') return
    d.hint = Math.min(3, d.hint + 1)
    this.session.hints++
    const san = this.line.moves[this.ply]
    const mv = this.game.peek(san)
    if (d.hint === 1) {
      d.hintText = '…'
      this.explain(this.ply).then(ex => {
        const generic = mv ? 'فكّر بـ' + PIECE_AR_DEF[mv.piece] + ': وين بيشتغل أحسن هلق؟' : 'فكّر بالخطة الأساسية للافتتاح.'
        // level 1 = the objective only: hide the move itself (SAN, from/to squares) from the coach's sentence
        const masked = mask(ex?.why, [san, san.replace(/[+#]/g, ''), mv?.to, mv?.from])
        d.hintText = this.line.hint || masked || generic
        if (this.decision === d) this.renderDecision()
      })
    } else if (d.hint === 2 && mv) {
      this.board.mark('hint', d.hintMarks = [{ t: 'sq', sq: mv.from, k: 'key' }])
      d.hintText = 'القطعة يلي لازم تتحرّك معلَّمة بإطار أصفر.'
    } else if (d.hint === 3 && mv) {
      this.board.mark('hint', d.hintMarks = [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }])
      d.hintText = 'النقلة: ' + san + ' — العبها على الرقعة.'
    }
    this.renderDecision()
  }

  reveal () {
    const d = this.decision
    if (!d) return
    if (!d.missed) { d.missed = true; this.session.misses++; this.record(false, 'reveal', null) }
    this.showExpected()
    this.renderDecision(h('div.fb.miss', h('h4', icon('eye'), 'نقلة المنهج'), h('p', bdi(this.line.moves[this.ply]), ' — العبها على الرقعة لتكمل.')))
  }

  doneNoteEl (n) {
    const c = this.c
    if (n.k === 'earned') return h('p.done-note.earned', { role: 'status', dataset: { done: 'earned' } }, icon('check'), 'انضاف المسار للمكتملة — صار عندك ' + num(this.doneHere()) + ' من ' + num(c.lines.length) + ' بهالافتتاح')
    if (n.k === 'again') return h('p.done-note.again', { role: 'status', dataset: { done: 'again' } }, icon('check'), 'المسار مكتمل من قبل — ثبّتّه مرة تانية (' + num(n.clean) + ' مرات)')
    if (n.k === 'review') return h('p.done-note.no', { dataset: { done: 'review' } }, 'هالمسار قيد المراجعة — ما بينحسب مع المكتملة.')
    return h('p.done-note.no', { dataset: { done: 'notclean' } }, 'لينحسب المسار مكتمل لازم كل نقلاتك تكون صح من أول مرة.')
  }

  // ---- end of line -----------------------------------------------------------------------------
  async finish () {
    const l = this.line; const s = this.session; const c = this.c
    this.board.allow(null)
    // completed lines: only the memory exam, only a verified line, only when every move was right first time
    let doneNote = null
    if (this.mode === 'exam') {
      const tot = l.moves.filter((_, i) => this.isStudent(i)).length
      const clean = s.firstTry === tot && s.misses === 0 && s.errors === 0 && s.unknown === 0 && s.hints === 0
      if (l.status !== 'verified') doneNote = { k: 'review' }
      else if (!clean) doneNote = { k: 'notclean' }
      else if (s.doneRes) doneNote = s.doneRes
      else if (!s.doneBusy && this.M?.markLineDone) {
        s.doneBusy = true
        try {
          const r = await this.M.markLineDone(l.id, c.slug)
          this.done = await this.loadDone()
          this.renderDone()
          s.doneRes = doneNote = { k: r.first ? 'earned' : 'again', clean: r.clean }
        } catch { doneNote = null }
      } else if (s.doneBusy) return
      if (this.session !== s) return
    }
    clear(this.status); clear(this.content)
    const total = l.moves.filter((_, i) => this.isStudent(i)).length
    this.status.append(this.progressBar(l.moves.length, l.moves.length, 'خلص المسار'))
    const sum = h('div.summary')
    if (this.mode === 'learn') {
      sum.append(h('h3', icon('check'), 'خلصت قراءة المسار'), h('p', 'هلق جرّب تلعبه بنفسك بوضع التدريب، وبعدين اختبر حفظك.'))
    } else {
      const ok = s.decisions - s.misses - s.errors - s.offbook - s.unknown
      sum.append(h('h3', icon(s.firstTry === total ? 'trophy' : 'check'), s.firstTry === total ? 'ممتاز! المسار كامل بلا أخطاء' : 'خلصت المسار'),
        h('div.kpis',
          kpi(num(s.firstTry) + '/' + num(total), 'صح من أول مرة'),
          this.mode === 'exam' ? kpi(num(s.misses), 'مو نقلة المنهج') : kpi(num(s.errors), 'أخطاء شطرنج'),
          this.mode === 'guided' ? kpi(num(s.offbook), 'نقلات سليمة برّا المنهج') : null,
          this.mode === 'guided' ? kpi(num(s.hints), 'تلميحات') : null,
          s.unknown ? kpi(num(s.unknown), 'برّا المنهج (بلا تحليل)') : null,
          s.branch ? kpi(num(s.branch), 'فروع تانية من المنهج') : null,
          kpi(Math.round((Date.now() - s.t0) / 1000) + ' ث', 'الوقت')))
      void ok
      if (doneNote) sum.append(this.doneNoteEl(doneNote))
    }
    const i = c.lines.indexOf(l); const next = c.lines[(i + 1) % c.lines.length]
    sum.append(h('div.fb-act',
      h('a.btn.primary', { href: href(c.slug, next.id, this.mode) }, icon('left'), 'المسار التالي'),
      h('button.btn', { type: 'button', onclick: () => this.restart() }, icon('restart'), 'عيد'),
      h('a.btn', { href: '#/train/continue?slug=' + c.slug + '&line=' + l.id }, icon('swords'), 'كمّل اللعب ضد المحرك'),
      this.mode === 'learn' ? h('a.btn', { href: href(c.slug, l.id, 'guided') }, icon('target'), 'تدرّب عليه') : null,
      this.mode === 'exam' && this.doneHere() > 0 ? h('a.btn.done-exam', { href: '#/exam?scope=done&slug=' + c.slug }, icon('medal'), 'اختبار من مساراتي المكتملة') : null))
    this.content.append(sum)
    const endBox = h('div.ending')
    this.content.append(endBox)
    const lastKey = l.keys[l.moves.length]
    const mod = await opt('./sections/ending.js')
    if (mod?.renderEnding && c.ends?.[lastKey]) {
      try { await mod.renderEnding(endBox, c, lastKey, { board: this.board }); return } catch (e) { console.warn(e); clear(endBox) }
    }
    const pos = c.pos[lastKey]; const end = c.ends?.[lastKey]
    const ev = evalFor(this.color, end?.e || pos?.e)
    endBox.append(h('h3.mini', 'بعد الافتتاح'),
      h('p', 'التقييم بنهاية المسار: ', h('b', h('bdi', { dir: 'ltr' }, ev.text)), ' — ', ev.who, ev.depth ? ' (العمق ' + ev.depth + ')' : ''))
    const cands = end?.cands || pos?.b || []
    const studentToMove = this.isStudent(l.moves.length)
    if (cands.length) endBox.append(h('p.small', studentToMove ? 'أقوى نقلاتك هون (دورك):' : 'أقوى ردود الخصم هون (دوره):'), h('ol.ev-lines', cands.slice(0, 3).map(b => h('li', h('span.ev-s', bdi(b.s)), h('span.ev-v', h('bdi', { dir: 'ltr' }, evalFor(this.color, { c: b.c, q: b.q }).text)), h('span.ev-pv', bdi((b.pv || []).slice(0, 6).join(' ')))))))
    else endBox.append(h('p.muted', 'أقوى النقلات: غير معروف'))
    const plan = end?.plan?.[c.color]
    if (plan?.length) endBox.append(h('ul.plan', plan.map(t => h('li', t))))
    else if (l.plan) endBox.append(h('p', l.plan))
  }

  // ---- misc ------------------------------------------------------------------------------------
  toggleFull (on = !this.full) {
    this.full = on
    this.boardCol.classList.toggle('full', on)
    document.body.classList.toggle('board-full', on)
    if (this.fullBtn) { this.fullBtn.replaceChildren(icon(on ? 'shrink' : 'expand')); this.fullBtn.setAttribute('aria-label', on ? 'اطلع من ملء الشاشة' : 'ملء الشاشة'); this.fullBtn.title = this.fullBtn.getAttribute('aria-label') }
  }

  key (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
    const t = e.target
    if (t.closest?.('input,select,textarea,.board,dialog,[role=tablist]')) return
    if (this.mode === 'learn' && e.key === 'ArrowLeft') { e.preventDefault(); this.step(1) } else if (this.mode === 'learn' && e.key === 'ArrowRight') { e.preventDefault(); this.step(-1) } else if (e.key === 'f' || e.key === 'F') this.board.flip()
  }

  searchLines () {
    sheet('دوّر على مسار', body => {
      const list = h('ol.search-list')
      const inp = h('input.input', { type: 'search', placeholder: 'اسم المسار أو نقلة…', 'aria-label': 'بحث', oninput: () => draw() })
      const draw = () => {
        clear(list)
        const q = inp.value.trim().toLowerCase()
        this.c.lines.forEach((l, i) => {
          const name = this.lineLabel(l, i)
          const hay = (this.mode === 'exam' ? name : name + ' ' + (l.group || '') + ' ' + l.moves.join(' ')).toLowerCase()
          if (q && !hay.includes(q)) return
          list.append(h('li', h('a', { href: href(this.c.slug, l.id, this.mode), onclick: () => body.closest('dialog')?.close() }, name, h('small', STATUS_AR[l.status]))))
        })
      }
      body.append(inp, list); draw(); setTimeout(() => inp.focus(), 50)
    })
  }

  async isFav () {
    const id = this.line.id
    if (this.store?.get) { try { return !!(await this.store.get('fav', id)) } catch { } }
    try { return (JSON.parse(localStorage.getItem('naqla.fav') || '[]')).includes(id) } catch { return false }
  }

  async toggleFav () {
    const id = this.line.id; const on = !(await this.isFav())
    if (this.store?.put) {
      try { if (on) await this.store.put('fav', id, { id, slug: this.c.slug, at: Date.now() }); else await this.store.del('fav', id) } catch { }
    } else {
      try {
        const arr = new Set(JSON.parse(localStorage.getItem('naqla.fav') || '[]'))
        on ? arr.add(id) : arr.delete(id)
        localStorage.setItem('naqla.fav', JSON.stringify([...arr]))
      } catch { }
    }
    toast(on ? 'انضاف للمفضّلة' : 'انشال من المفضّلة', 'ok', 1400)
    this.renderBar()
  }
}

/** append() that skips null/false (native append would print "null") */
function put (el, ...kids) { el.append(...kids.flat().filter(k => k != null && k !== false)); return el }
/** Replace move tokens inside a coach sentence by «؟» (keeps the idea, hides the answer). */
function mask (text, tokens) {
  if (!text) return null
  let t = String(text)
  for (const tok of tokens.filter(Boolean).sort((a, b) => b.length - a.length)) {
    t = t.split(tok).join('؟')
  }
  return t.replace(/\(?<bdi[^>]*>؟<\/bdi>\)?|\(؟\)/g, '(؟)')
}
function kpi (v, label) { return h('div.kpi', h('b', v), h('small', label)) }
/** Fire-and-forget for optional async APIs: never throws, never leaves an unhandled rejection. */
function quiet (fn) { try { Promise.resolve(fn()).catch(e => console.warn('[naqla]', e)) } catch (e) { console.warn('[naqla]', e) } }
/** Fill a mastery chip from mastery.lineMastery (sync or async). */
export function masteryInto (el, M, line, color) {
  if (!M?.lineMastery) return
  Promise.resolve().then(() => M.lineMastery(line, color)).then(lm => {
    if (!lm || lm.level == null) return
    el.textContent = M.LEVELS_AR?.[lm.level] ?? String(lm.level)
    el.className = 'chip lvl' + lm.level + (lm.due ? ' due' : '')
    if (lm.due) el.title = 'مستوى الإتقان · ' + lm.due + ' للمراجعة اليوم'
  }).catch(() => {})
}

/** «الحصان من g1 إلى f3» — the minimal physical description. */
export function physical (mv) {
  if (!mv) return ''
  const frag = document.createDocumentFragment()
  if (mv.san.startsWith('O-O')) { frag.append('تبييت ' + (mv.san.startsWith('O-O-O') ? 'طويل (جهة الوزير)' : 'قصير (جهة الملك)')); return frag }
  frag.append(PIECE_AR_DEF[mv.piece] + ' من ', bdi(mv.from), ' إلى ', bdi(mv.to))
  if (mv.captured) frag.append(' وبياكل ' + PIECE_AR_DEF[mv.captured])
  if (mv.promotion) frag.append(' وبيترقّى لـ' + PIECE_AR_DEF[mv.promotion])
  if (mv.san.includes('#')) frag.append(' — كش مات!')
  else if (mv.san.includes('+')) frag.append(' مع كش')
  return frag
}

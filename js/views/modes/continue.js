// كمّل اللعب ضد المحرك — play on from the end of a finished line (or any FEN) against Stockfish at an approximate strength.
// Entry: ?slug=&line=<lineId> | ?slug=&pos=<posId> | ?fen=<fen>[&slug=][&color=] | nothing → a picker of finished line endings.
// The engine loads only after the explicit «شغّل المحرك» step. Live evaluation is hidden by default (practice game).
import { Chess } from '../../../vendor/chess.js'
import { Game } from '../../core/game.js'
import { posId } from '../../core/ids.js'
import { manifest, course as loadCourse, evalFor } from '../../core/data.js'
import { h, icon, bdi, num, toast } from '../../core/ui.js'
import { store } from '../../core/store.js'
import { engine } from '../../core/engine.js'
import * as coach from '../../core/coach.js'
import { loadCss, loadScope, recordResult, val, arrowOf } from './_session.js'
import { makeShell, loadPlayCss, phys, ring, kpi, analysisHref, COLOR_AR, turnOf } from './opponent.js'

export const meta = { id: 'continue', title: 'كمّل اللعب ضد المحرك', desc: 'كمّل من نهاية المسار ضد المحرك وحوّل أفضليتك.', icon: 'swords', skill: 'conversion', needsEngine: true }
export async function available (scope) {
  const m = await manifest()
  return (m?.courses || []).filter(c => scope.slugs.includes(c.slug)).reduce((s, c) => s + (c.verified || 0), 0)
}

export const STRENGTH = {
  easy: { ar: 'سهل', skill: 3, ms: 250 },
  mid: { ar: 'متوسط', skill: 9, ms: 600 },
  hard: { ar: 'قوي', skill: 16, ms: 1000 }
}
export const MAX_MOVES = 40
const EVAL_DEPTH = 10
const full = fen => { const f = fen.trim().split(/\s+/); while (f.length < 6) f.push(f.length === 4 ? '0' : '1'); return f.join(' ') }
const key4 = fen => fen.split(' ').slice(0, 4).join(' ')

class Continue {
  constructor (host, query) {
    this.query = query || {}; this.alive = true; this.cache = new Map(); this.strength = 'mid'
    this.sh = makeShell(host, meta, { onQuit: () => this.quit() })
    this.sh.root.__pl = this
    this.sh.body.append(h('div.loading', 'عم نجهّز الموقف…'))
    this.init().catch(e => { console.error('[naqla] continue', e); this.fatal('صار خطأ وقت تجهيز اللعبة.') })
  }

  fatal (msg) {
    this.sh.main.hidden = true
    this.sh.root.append(h('div.tn-empty', icon('layers'), h('h2', 'ما قدرنا نبدأ'), h('p', msg), h('div.tn-actions', h('a.btn.primary', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب'))))
  }

  async init () {
    await Promise.all([loadCss(), loadPlayCss()])
    await store.ready
    const q = this.query
    this.scope = await loadScope(q)
    let course = null
    if (q.slug && /^[a-z0-9-]+$/.test(q.slug)) course = await loadCourse(q.slug)
    this.course = course
    let fen = null; let pid = null; let line = null
    if (course && q.line) {
      line = course.line?.(q.line) || null
      if (line) { pid = line.keys.at(-1); fen = course.pos[pid]?.f || null }
    } else if (course && q.pos && course.pos[q.pos]) { pid = q.pos; fen = course.pos[pid].f }
    if (!fen && q.fen) {
      try { new Chess(full(q.fen)); fen = q.fen.trim().split(/\s+/).slice(0, 6).join(' ') } catch { fen = null }
      if (fen) pid = posId(fen)
    }
    if (!alive(this)) return
    if (!fen) { await this.picker(); return }
    this.start = { fen: full(fen), pid, line }
    this.end = course?.ends?.[pid] || null
    this.color = (q.color === 'w' || q.color === 'b') ? q.color : course && (line || q.pos || course.ends?.[pid]) ? course.color : turnOf(this.start.fen)
    this.setup()
  }

  // ---- picker (finished line endings) ----------------------------------------------------------------------------------
  async picker () {
    const sh = this.sh
    sh.main.hidden = true
    const slugs = this.scope.courses.filter(c => this.scope.slugs.includes(c.slug) && c.verified > 0)
    if (!slugs.length) return this.fatal('ما في مسارات موثّقة بالنطاق المختار.')
    const items = await store.all('item').catch(() => [])
    const last = new Map(items.map(i => [i.id, i.last || '']))
    const box = h('div.pl-picker')
    const sel = h('select.select.pl-course', { 'aria-label': 'الافتتاح', onchange: () => draw(sel.value) }, slugs.map(c => h('option', { value: c.slug }, c.name)))
    const list = h('div.pl-endlist')
    box.append(h('header.page-head', h('div', h('h2', 'اختار موقف تكمّل منو'), h('p.sub', 'أحدث المسارات يلي لعبتها بالأول. كل موقف إلو تقييم محسوب بالمحرك.'))), h('label.fld', h('span', 'الافتتاح'), sel), list)
    sh.root.append(box)
    this.box = box
    const draw = async slug => {
      list.replaceChildren(h('div.loading', 'عم نحمّل…'))
      const c = await loadCourse(slug)
      if (!alive(this)) return
      const seen = new Set(); const rows = []
      for (const l of c.lines) {
        const k = l.keys.at(-1)
        if (seen.has(k) || !c.ends?.[k]) continue
        seen.add(k)
        const rec = l.keys.reduce((m, kk, i) => ((i % 2 === 0) === (c.color === 'w') ? ((last.get('pos:' + kk) || '') > m ? last.get('pos:' + kk) : m) : m), '')
        rows.push({ l, k, rec, end: c.ends[k] })
      }
      rows.sort((a, b) => (b.rec > a.rec ? 1 : b.rec < a.rec ? -1 : 0))
      list.replaceChildren(...(rows.length ? rows.slice(0, 40).map(r => {
        const ev = evalFor(c.color, r.end.e)
        return h('a.pl-endcard', { href: '#/train/continue?slug=' + slug + '&line=' + r.l.id, dataset: { line: r.l.id } },
          h('b', r.l.name || 'مسار'), h('span.chip' + (ev.good ? '.ok' : ev.good === false ? '.opp' : '.muted'), bdi(ev.text), ' ', ev.who),
          h('small', r.rec ? 'آخر مرة لعبتو: ' + new Date(r.rec).toLocaleDateString('ar', { numberingSystem: 'latn' }) : 'ما لعبتو بعد'), icon('left'))
      }) : [h('p.muted', 'ما في مواقف نهاية محلّلة بهالافتتاح.')]))
    }
    sel.value = slugs.find(c => c.slug === this.scope.slugs[0])?.slug || slugs[0].slug
    draw(sel.value)
  }

  // ---- setup ---------------------------------------------------------------------------------------------------------------
  setup () {
    const sh = this.sh; const { fen } = this.start
    this.box?.remove(); sh.main.hidden = false; sh.sticky(false)
    sh.clearPanel(); sh.stat.replaceChildren(); sh.body.replaceChildren(); sh.promptEl.replaceChildren()
    sh.orient(this.color); sh.board.set(fen, { animate: false })
    const toMove = turnOf(fen)
    sh.prompt('جاهز تكمّل؟', 'إنت بتلعب ' + COLOR_AR[this.color] + ' — الدور على ' + COLOR_AR[toMove], 'wait')
    const segBtns = Object.entries(STRENGTH).map(([k, s]) => h('button', { type: 'button', role: 'radio', dataset: { v: k }, 'aria-checked': String(k === this.strength), onclick: () => { this.strength = k; segBtns.forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === k))) } }, s.ar))
    const parts = [
      h('div.pl-posinfo', h('span.chip.purple', 'تلعب ' + COLOR_AR[this.color]), h('span.chip', 'الدور على ' + COLOR_AR[toMove]),
        this.start.line ? h('small.muted', this.start.line.name) : null)
    ]
    if (this.end) parts.push(this.planCard())
    else parts.push(h('p.small.muted.pl-nodata', icon('info'), ' ', this.end === null && this.course ? 'التحليل لسا مو جاهز لهالموقف — فيك تلعب ضد المحرك بس بدون خطة جاهزة.' : 'موقف حرّ: ما عنا خطة مخزّنة إلو.'))
    parts.push(h('div.fld', h('span', 'قوة المحرك (تقريبية)'), h('div.seg.sm.pl-strength', { role: 'radiogroup', 'aria-label': 'قوة المحرك' }, segBtns),
      h('small.muted', 'مقاييس قوة تقريبية (مستوى مهارة Stockfish + وقت تفكير)، مو تصنيف Elo.')))
    parts.push(h('p.small.muted', icon('info'), ' المحرك (حوالي 7 ميغابايت) ما بيتحمّل إلا لما تضغط الزر.'))
    sh.body.append(h('div.pl-setup', parts))
    this.startBtn = sh.btn('شغّل المحرك وابدأ', 'play', () => this.launch(), 'primary big pl-start')
    sh.setCtrl(this.startBtn)
    sh.focusBoard()
  }

  planCard () {
    const e = this.end; const color = this.color
    const plan = coach.planFromFeatures(e, color)
    const ev = evalFor(color, e.e)
    const cands = (e.cands || []).slice(0, 3)
    return h('div.pl-plan.pl-here', h('h3', icon('bulb'), 'خطتك هون'),
      h('p.small', 'التقييم المخزّن: ', bdi(ev.text), ' — ', ev.who, ev.depth ? ' (عمق ' + ev.depth + ')' : '', '.'),
      plan.length ? h('ul', plan.map(t => h('li', t))) : null,
      cands.length ? h('div.pl-cands', h('b', turnOf(this.start.fen) === color ? 'نقلاتك الأقوى:' : 'ردود الخصم المتوقّعة:'),
        h('ul', cands.map(c => h('li', phys(this.start.fen, c.s, color), ' ', bdi(c.s), ' ', h('small.muted', '(' + evalFor(color, { c: c.c, q: c.q }).text + ')'))))) : null)
  }

  // ---- engine start ----------------------------------------------------------------------------------------------------------
  async launch () {
    const sh = this.sh
    this.startBtn.disabled = true
    sh.say('info', 'عم نشغّل المحرك…', 'بيحمّل مرة وحدة وبعدها بيكون جاهز.')
    this.startBtn.querySelector('span').textContent = 'عم نحمّل المحرك…'
    let ok = false
    try { ok = await engine.load() } catch { ok = false }
    if (!alive(this)) return
    if (!ok) {
      sh.say('warn', 'المحرك ما اشتغل', h('p', 'ما قدرنا نحمّل Stockfish (ممكن المتصفح ما بيدعم WebAssembly أو الشبكة بطيئة). فيك تحلّل الموقف على لوحة التحليل بدل ما تلعب ضد المحرك.'),
        h('div.tn-actions', h('a.btn.primary.pl-fail-analysis', { href: analysisHref(this.start.fen) }, icon('search'), 'افتح لوحة التحليل'), h('button.btn.pl-retry', { type: 'button', onclick: () => { engine.quit?.(); this.launch() } }, icon('restart'), 'جرّب مرة تانية')))
      this.startBtn.disabled = false
      this.startBtn.querySelector('span').textContent = 'شغّل المحرك وابدأ'
      sh.root.dataset.engine = 'failed'
      return
    }
    sh.root.dataset.engine = 'ready'
    await this.play()
  }

  // ---- the game ----------------------------------------------------------------------------------------------------------------
  async play () {
    const sh = this.sh; const st = STRENGTH[this.strength]
    const game = this.game = new Game(this.start.fen)
    this.hints = 0; this.moves = 0; this.stop = false; this.evalOn = false; this.over = null; this.befores = []
    sh.clearPanel(); sh.body.replaceChildren(); sh.promptEl.replaceChildren(); sh.sticky(true)
    sh.show(game, null, false)
    this.evalEl = h('div.pl-evalbar', { hidden: true, 'aria-live': 'polite' })
    sh.body.append(h('p.small.muted.pl-note', icon('info'), ' القوة: ', h('b', st.ar), ' (تقريبية). التقييم مخفي — فعّله إذا بدّك.'), this.evalEl)
    this.hintBtn = sh.btn('تلميح', 'bulb', () => this.hint(), 'hint pl-hint')
    this.undoBtn = sh.btn('تراجع', 'undo', () => this.undo(), 'pl-undo')
    this.evalBtn = sh.btn('فرجيني التقييم', 'gauge', () => this.toggleEval(), 'pl-evaltoggle')
    this.evalBtn.setAttribute('aria-pressed', 'false')
    sh.setCtrl(this.hintBtn, this.undoBtn, sh.btn('اقلب', 'flip', () => sh.board.flip(), 'pl-flip'), this.evalBtn, sh.btn('وقّف', 'trophy', () => this.stopNow(), 'pl-stop'))
    this.base = null
    this.renderStat()
    for (;;) {
      if (!alive(this)) return
      const s = game.status()
      if (s.over) { this.over = { reason: s.checkmate ? 'mate' : s.stalemate ? 'stalemate' : 'draw', loser: s.checkmate ? game.turn : null }; break }
      if (this.stop) { this.over = { reason: 'stopped' }; break }
      if (this.moves >= MAX_MOVES) { this.over = { reason: 'limit' }; break }
      if (game.turn === this.color) {
        if (this.base == null) this.base = game.history().length
        this.befores[this.moves] = game.fen
        sh.prompt('دورك', 'نقلة ' + num(this.moves + 1) + ' من ' + num(MAX_MOVES) + ' كحد أقصى', '')
        this.syncBtns(true)
        const mv = await sh.nextMove(game)
        if (!mv) { if (this.stop) continue; if (!alive(this)) return; continue }
        sh.board.mark('hint', [])
        sh.playSan(game, mv.san)
        this.moves++
        this.renderStat()
        if (game.status().over) continue
        this.syncBtns(false)
        sh.prompt('المحرك عم يفكّر…', '', 'wait')
        const r = await engine.play(game.fen, { skill: st.skill, ms: st.ms })
        if (!alive(this)) return
        if (this.stop) continue
        if (!r?.san) { sh.say('warn', 'المحرك وقف عن الرد', 'ممكن صار خلل. بنعرض النتيجة لحد هون.'); this.over = { reason: 'engine' }; break }
        const fenE = game.fen
        const em = sh.playSan(game, r.san)
        if (!em) { this.over = { reason: 'engine' }; break }
        sh.board.flash(em.to, 'info')
        sh.say('info', 'ردّ المحرك', h('p', phys(fenE, r.san, this.color), ' ', bdi(r.san)))
        if (this.evalOn) this.liveEval()
      } else {
        this.syncBtns(false)
        sh.prompt('المحرك عم يفكّر…', '', 'wait')
        const r = await engine.play(game.fen, { skill: st.skill, ms: st.ms })
        if (!alive(this)) return
        if (this.stop) continue
        if (!r?.san) { this.over = { reason: 'engine' }; break }
        const em = sh.playSan(game, r.san)
        if (!em) { this.over = { reason: 'engine' }; break }
        sh.board.flash(em.to, 'info')
      }
    }
    sh.board.allow(null)
    sh.setCtrl(); sh.prompt('خلصت اللعبة', 'عم نحضّر النتيجة…', 'wait')
    await this.summary()
  }

  renderStat () {
    this.sh.stat.replaceChildren(h('span.pl-pf', STRENGTH[this.strength].ar + ' (تقريبي)'), h('span.tn-count', { title: 'نقلاتك' }, num(this.moves), ' / ', num(MAX_MOVES)))
  }

  syncBtns (myTurn) {
    if (!this.hintBtn) return
    this.hintBtn.disabled = !myTurn
    this.undoBtn.disabled = !myTurn || this.moves < 1
  }

  stopNow () { this.stop = true; this.sh.cancelMove(); engine.stop() }
  quit () { if (this.game && !this.over) this.stopNow(); else location.hash = '#/train' }

  async hint () {
    const sh = this.sh; const g = this.game
    if (g.turn !== this.color || this.hinting) return
    this.hinting = true; this.hintBtn.disabled = true
    const r = await engine.analyse(g.fen, { ms: 800, multipv: 1 }).catch(() => null)
    this.hinting = false
    if (!alive(this)) return
    const best = r?.lines?.[0]
    if (!best) { sh.say('warn', 'ما قدرنا نجيب تلميح', 'المحرك ما ردّ.'); this.hintBtn.disabled = false; return }
    this.hints++
    sh.board.mark('hint', [arrowOf(g.fen, best.san, 'move')].filter(Boolean))
    sh.say('warn', 'تلميح المحرك', h('p', phys(g.fen, best.san, this.color), ' ', bdi(best.san), ' — محسوب بعمق ', num(r.depth), ' (تقريبي).'), h('p.small', 'التلميح انحسب عليك (', num(this.hints), ').'))
    this.hintBtn.disabled = false
  }

  undo () {
    const g = this.game; const sh = this.sh
    if (g.turn !== this.color || this.moves < 1 || g.history().length - 2 < (this.base ?? 0)) return
    g.undo(); g.undo()
    this.moves--
    sh.board.mark('hint', [])
    sh.show(g, null, false)
    sh.say('info', 'رجّعنا آخر نقلة إلك وردّ المحرك')
    this.renderStat()
    sh.cancelMove() // the game loop re-enters the student turn with the new legal moves
  }

  async toggleEval () {
    this.evalOn = !this.evalOn
    this.evalBtn.setAttribute('aria-pressed', String(this.evalOn))
    this.evalBtn.querySelector('span').textContent = this.evalOn ? 'خبّي التقييم' : 'فرجيني التقييم'
    this.evalEl.hidden = !this.evalOn
    if (this.evalOn) this.liveEval()
  }

  async liveEval () {
    const g = this.game
    this.evalEl.replaceChildren(h('small.muted', 'عم نقيّم…'))
    const r = await this.evalOf(g.fen)
    if (!alive(this) || !this.evalOn) return
    if (!r) { this.evalEl.replaceChildren(h('small.muted', 'التقييم غير متاح.')); return }
    const ev = evalFor(this.color, r)
    this.evalEl.replaceChildren(icon('gauge'), h('span', 'التقييم: ', h('b', bdi(ev.text)), ' — ', ev.who, ' (عمق ', num(r.depth), ' تقريبي)'))
  }

  /** {cpW, mateW, depth} of a position (cached by FEN); game-over positions are decided by the rules, not the engine. */
  async evalOf (fen) {
    const k = key4(fen)
    if (this.cache.has(k)) return this.cache.get(k)
    let c; try { c = new Chess(full(fen)) } catch { return null }
    let r = null
    if (c.isCheckmate()) r = { cpW: null, mateW: null, depth: 0, matedTurn: c.turn() }
    else if (c.isDraw() || c.isStalemate()) r = { cpW: 0, mateW: null, depth: 0 }
    else {
      const a = await engine.analyse(full(fen), { depth: EVAL_DEPTH, multipv: 1 }).catch(() => null)
      const l = a?.lines?.[0]
      if (l) r = { cpW: l.cpW, mateW: l.mateW, depth: a.depth }
    }
    if (r) this.cache.set(k, r)
    return r
  }

  /** Student-relative value (cp, mate = ±10000) of an evalOf() result. */
  valueOf (r) {
    if (!r) return null
    if (r.matedTurn) return r.matedTurn === this.color ? -10000 : 10000
    return val(this.color, { cpW: r.cpW, mateW: r.mateW })
  }

  // ---- summary -------------------------------------------------------------------------------------------------------------------
  async summary () {
    const sh = this.sh; const g = this.game; const O = this.over
    const body = h('div.tn-sum.pl-sum.pl-cont-sum', { dataset: { over: O.reason, moves: String(this.moves) } }, h('div.loading', 'عم نحلّل مسار اللعبة بالمحرك…'))
    sh.main.hidden = true; sh.root.append(body); this.sumEl = body
    window.scrollTo({ top: 0, behavior: 'instant' })
    // evaluation at every position where the student was to move + the final position (low depth, labelled)
    const fens = this.befores.slice(0, this.moves).concat([g.fen])
    const t0 = Date.now(); const vals = []
    for (let i = 0; i < fens.length; i++) {
      if (!alive(this)) return
      if (Date.now() - t0 > 40000) break
      body.querySelector('.loading').textContent = 'عم نحلّل مسار اللعبة بالمحرك… ' + num(i) + ' / ' + num(fens.length)
      // the engine runs one search at a time: a late live-evaluation or hint request cancels this one (it then resolves
      // null) — ask again instead of losing the verdict of the whole game
      let r = await this.evalOf(fens[i])
      for (let again = 0; !r && again < 2 && alive(this); again++) { await new Promise(res => setTimeout(res, 150)); r = await this.evalOf(fens[i]) }
      vals.push(r ? { r, v: this.valueOf(r), fen: fens[i] } : null)
    }
    if (!alive(this)) return
    const depth = Math.min(...vals.filter(Boolean).map(x => x.r.depth || EVAL_DEPTH).filter(d => d > 0), EVAL_DEPTH)
    const known = vals.filter(Boolean)
    // biggest swing = the student move (+ the reply) after which the evaluation dropped the most
    let swing = null
    for (let i = 0; i + 1 < vals.length; i++) {
      const a = vals[i]; const b = vals[i + 1]
      if (!a || !b || a.v == null || b.v == null) continue
      const d = b.v - a.v
      if (!swing || d < swing.d) swing = { i, d, fen: a.fen, san: g.history()[(this.base ?? 0) + i * 2]?.san }
    }
    const finalV = vals.length === fens.length && vals.at(-1) ? vals.at(-1).v : null
    const startV = this.end?.e ? val(this.color, this.end.e) : (vals[0]?.v ?? null)
    // result line
    let head; let sub = ''
    if (O.reason === 'mate') { const won = O.loser !== this.color; head = won ? 'كش مات — فزت!' : 'كش مات — المحرك فاز'; sub = won ? 'حوّلت الموقف لمات.' : 'جرّب مرة تانية وشوف وين راحت الأفضلية.' } else if (O.reason === 'stalemate') head = 'تعادل بالتجميد (Stalemate)'
    else if (O.reason === 'draw') head = 'تعادل'
    else if (O.reason === 'limit') { head = 'وصلنا للحد الأقصى (' + num(MAX_MOVES) + ' نقلة)'; sub = 'الحكم هلق على التقييم النهائي.' } else if (O.reason === 'engine') head = 'المحرك وقف عن الرد'
    else head = 'وقّفت اللعبة'
    const lastR = vals.at(-1)?.r
    const finalTxt = finalV == null ? 'غير معروف' : lastR.matedTurn ? (lastR.matedTurn === this.color ? 'مات عليك' : 'مات لصالحك') : evalFor(this.color, { cpW: lastR.cpW, mateW: lastR.mateW }).text
    const held = finalV != null && startV != null ? finalV >= startV - 100 : null
    // mastery: one conversion record, only when the game started from a stored end position
    let recorded = false
    if (this.end && this.course && this.start.pid && this.color === this.course.color && held != null) {
      await recordResult({ item: 'end:' + this.start.pid, skill: 'conversion', ok: held, hints: Math.min(3, this.hints), ms: 0, mode: 'continue' })
      recorded = true
    }
    const chartVals = known.map(x => x.v).filter(v => v != null)
    const pgn = g.pgn({ Event: 'Naqla — كمّل ضد المحرك', Site: 'Naqla Chess Academy', Result: O.reason === 'mate' ? (O.loser === 'w' ? '0-1' : '1-0') : (O.reason === 'stalemate' || O.reason === 'draw') ? '1/2-1/2' : '*' })
    body.replaceChildren(
      h('div.tn-sum-h', ring(held ? 1 : 0, held == null ? 0 : 1, held == null ? 'غير معروف' : held ? 'حافظت على الأفضلية' : 'خسرت جزء من الأفضلية'),
        h('div', h('h2', icon('swords'), head), h('p.muted', sub || (held == null ? 'ما قدرنا نقيّم النتيجة النهائية.' : held ? 'التقييم النهائي مو أسوأ من البداية بأكتر من بيدق.' : 'التقييم النهائي أسوأ من البداية بأكتر من بيدق.')))),
      h('div.kpis', kpi(num(this.moves), 'نقلاتك'), kpi(num(this.hints), 'تلميحات'), kpi(finalTxt, 'التقييم النهائي (إلك)'), kpi(startV != null ? fmtCp(startV) : 'غير معروف', 'التقييم عند البداية', ''),
        kpi(STRENGTH[this.strength].ar, 'قوة المحرك (تقريبية)')),
      h('div.pl-trend', h('h3.mini', 'تقييمك عند كل نقلة'), chartVals.length >= 2 ? spark(chartVals) : h('p.muted', 'ما في تقييمات كافية للرسم.'),
        h('p.small.muted', 'التقييم من وجهة نظرك (فوق = أحسن)، محسوب بالمحرك بعمق ', num(depth), ' تقريباً — مو دقيق متل التحليل العميق.')),
      swing && swing.d < -50 ? h('div.pl-swing', icon('warn'), h('div', h('b', 'أكبر انقلاب'), h('p', 'بعد نقلتك رقم ', num(swing.i + 1), swing.san ? [' (', bdi(swing.san), ')'] : '', ' نزل التقييم حوالي ', h('b', (-swing.d / 100).toFixed(1)), ' بيدق.'),
        h('a.btn.sm.pl-swing-link', { href: analysisHref(swing.fen) }, icon('search'), 'حلّل هالموقف')))
        : h('p.small.muted', icon('check'), ' ما في انقلاب كبير بتقييمك خلال اللعبة.'),
      recorded ? h('p.small.muted', icon('check'), ' انسجّلت نتيجتك بمهارة «التحويل» لهالموقف.') : null,
      h('div.tn-actions',
        h('button.btn.primary.pl-pgn', { type: 'button', onclick: () => copy(pgn) }, icon('clipboard'), 'انسخ PGN'),
        h('a.btn.pl-final-analysis', { href: analysisHref(g.fen) }, icon('search'), 'حلّل الموقف النهائي'),
        h('button.btn.pl-again', { type: 'button', onclick: () => { body.remove(); this.setup() } }, icon('restart'), 'العب تاني من نفس الموقف'),
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب')))
    this.result = { held, finalV, startV, swing: swing && { i: swing.i, d: swing.d }, recorded, depth }
    const h2 = body.querySelector('h2'); h2.tabIndex = -1; h2.focus({ preventScroll: true })
  }

  destroy () { this.alive = false; try { engine.stop() } catch { /* ignore */ } this.box?.remove(); this.sh.destroy() }
}

const alive = o => o.alive && o.sh.alive
const fmtCp = v => (Math.abs(v) >= 9000 ? (v > 0 ? '+M' : '−M') : (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) / 100).toFixed(1))

function spark (vals) {
  const W = 300; const H = 70; const cl = v => Math.max(-600, Math.min(600, v))
  const pts = vals.map((v, i) => [Math.round(i / (vals.length - 1) * W), Math.round(H / 2 - cl(v) / 600 * (H / 2 - 4))])
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'pl-spark'); svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'تقييمك من ' + fmtCp(vals[0]) + ' إلى ' + fmtCp(vals.at(-1)))
  svg.innerHTML = `<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#4a4960" stroke-dasharray="3 4"/><polyline fill="none" stroke="#b19aff" stroke-width="3" stroke-linejoin="round" points="${pts.map(p => p.join(',')).join(' ')}"/>` +
    pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#ffd23f"/>`).join('')
  return svg
}

function copy (text) {
  const done = () => toast('اننسخ الـ PGN', 'ok')
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => fallback())
  else fallback()
  function fallback () {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.append(t); t.select()
    try { document.execCommand('copy'); done() } catch { toast('ما قدرنا ننسخ — انسخو يدوي', 'warn') }
    t.remove()
  }
}

export function mount (host, query) {
  const app = new Continue(host, query)
  const un = () => app.destroy()
  un.app = app
  return un
}

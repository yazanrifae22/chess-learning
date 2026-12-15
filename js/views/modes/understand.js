// افهم الوضعية — no memorisation: 3-4 quick questions about a post-opening position whose answers are COMPUTED from the stored
// data (evaluation, ends.threats / features / cands, overlays.hanging, stored move losses). A question that cannot be built from
// data is simply not asked. Skill: strategy; items: end:<posId> or trap:<id>.
import { Chess } from '../../../vendor/chess.js'
import { posId } from '../../core/ids.js'
import { course as loadCourse, traps as loadTraps, evalFor } from '../../core/data.js'
import { h, icon, bdi, num, rich } from '../../core/ui.js'
import { PIECE_AR } from '../../core/pieces.js'
import * as O from '../../core/overlays.js'
import * as coach from '../../core/coach.js'
import { store } from '../../core/store.js'
import { loadCss, loadScope, recordResult, shuffle, val } from './_session.js'
import { makeShell, loadPlayCss, phys, ring, kpi, analysisHref, continueHref, COLOR_AR, turnOf } from './opponent.js'

export const meta = { id: 'understand', title: 'افهم الوضعية', desc: 'وضعية بعد الافتتاح: شو الخطة المناسبة؟', icon: 'bulb', skill: 'strategy', needsEngine: false }
export const available = async () => null

export const EQ_BAND = 40 // «متعادل تقريباً» = within 0.4 pawns
export const GAP = 80 // a distractor must be worse than the answer by at least this many cp
export const full = fen => { const f = fen.trim().split(/\s+/); while (f.length < 6) f.push(f.length === 4 ? '0' : '1'); return f.join(' ') }
const pickN = (a, n, rnd = Math.random) => shuffle(a, rnd).slice(0, n)
const pieceTxt = p => PIECE_AR[p.type] + ' ' + (p.color === 'w' ? 'أبيض' : 'أسود')

// ---- pure question builders (exported: the tests recompute the keys independently) -----------------------------------
/** 'w' | 'eq' | 'b' from the stored evaluation [cpW, mateW, depth] (White-relative), null when unknown. */
export function whoBucket (e) {
  const ev = evalFor('w', e)
  if (ev.mate != null) return ev.mate > 0 ? 'w' : 'b'
  if (ev.cp == null) return null
  return Math.abs(ev.cp) <= EQ_BAND ? 'eq' : ev.cp > 0 ? 'w' : 'b'
}

const legalSans = fen => { try { return new Chess(full(fen)).moves() } catch { return [] } }
const otherSideSans = fen => { try { return new Chess(O.swapFen(full(fen))).moves() } catch { return [] } }

/** Spec: {kind:'end'|'trap', id, slug, color, fen, turn, e, cands, threats, features, material, node, end?, trap?} */
export function buildQuestions (spec, rnd = Math.random) {
  const out = []
  const fen = spec.fen; const color = spec.color
  let chess; try { chess = new Chess(full(fen)) } catch { return out }

  // who is better
  const bucket = spec.e ? whoBucket(spec.e) : null
  if (bucket) {
    out.push({
      type: 'who', text: 'مين أحسن بهالوضعية؟', sub: 'احكم على التقييم الكلي (المحرك)', answer: bucket,
      options: [['w', 'الأبيض'], ['eq', 'متعادل تقريباً'], ['b', 'الأسود']].map(([key, t]) => ({ key, ok: key === bucket, text: t }))
    })
  }

  // best move for the side to move
  if (spec.cands?.length) {
    const mover = turnOf(full(fen)); const sign = mover === 'w' ? 1 : -1
    const v = x => val(mover, { c: x.c, q: x.q })
    const vals = spec.cands.map(x => [x.s, v(x)]).filter(x => x[1] != null)
    if (vals.length) {
      const top = vals.reduce((a, b) => (b[1] > a[1] ? b : a))
      const legal = new Set(legalSans(fen))
      const pool = new Map()
      for (const [s, vv] of vals) if (s !== top[0] && top[1] - vv >= GAP && legal.has(s)) pool.set(s, top[1] - vv)
      for (const [s, m] of Object.entries(spec.node?.m || {})) if (s !== top[0] && m.l != null && m.l >= GAP && legal.has(s) && !pool.has(s)) pool.set(s, m.l)
      if (pool.size >= 2 && legal.has(top[0])) {
        const ds = pickN([...pool.keys()], 3, rnd)
        out.push({
          type: 'best', text: 'شو أحسن نقلة للـ' + (mover === 'w' ? 'أبيض' : 'أسود') + ' هلق؟', sub: mover === color ? 'دورك' : 'دور الخصم — شو أقوى ردّ؟', answer: top[0], mover,
          options: shuffle([top[0], ...ds], rnd).map(s => ({ key: s, ok: s === top[0], san: s, loss: s === top[0] ? 0 : pool.get(s) })),
          _sign: sign
        })
      }
    }
  }

  // most dangerous threat of the side that is NOT to move (ends.threats)
  if (spec.threats?.length) {
    const tc = turnOf(full(fen)) === 'w' ? 'b' : 'w'
    const vt = x => val(tc, { c: x.c, q: x.q })
    const vals = spec.threats.map(x => [x.s, vt(x)]).filter(x => x[1] != null)
    if (vals.length) {
      const top = vals.reduce((a, b) => (b[1] > a[1] ? b : a))
      const legal = new Set(otherSideSans(fen))
      const pool = new Set()
      for (const [s, vv] of vals) if (s !== top[0] && top[1] - vv >= GAP && legal.has(s)) pool.add(s)
      const last = Math.min(...vals.map(x => x[1]))
      if (spec.threats.length >= 3 && top[1] - last >= GAP) for (const s of otherSideSans(fen)) if (!vals.some(x => x[0] === s)) pool.add(s)
      if (pool.size >= 2 && legal.has(top[0])) {
        const ds = pickN([...pool], 3, rnd)
        out.push({
          type: 'threat', text: tc === color ? 'لو قدرت تلعب نقلة مجانية — شو أقوى تهديد عندك؟' : 'شو أخطر تهديد عند الخصم لو ترك الدور له؟',
          sub: 'التهديد = أقوى نقلة بيلعبها لو ما ردّيت عليه', answer: top[0], threatener: tc,
          options: shuffle([top[0], ...ds], rnd).map(s => ({ key: s, ok: s === top[0], san: s, ofSwap: true }))
        })
      }
    }
  }

  // hanging piece
  try {
    const hang = O.hanging(chess)
    if (hang.length <= 1) {
      const others = []
      chess.board().flat().forEach(p => { if (p && p.type !== 'k' && !hang.some(x => x.square === p.square)) others.push({ square: p.square, piece: { type: p.type, color: p.color } }) })
      const ds = pickN(others, hang.length ? 3 : 3, rnd)
      if (ds.length >= 2) {
        const opts = [...(hang[0] ? [{ square: hang[0].square, piece: hang[0].piece, ok: true }] : []), ...ds.map(x => ({ ...x, ok: false }))]
        const items = shuffle(opts, rnd).map(x => ({ key: x.square, ok: x.ok, piece: x.piece, square: x.square }))
        items.push({ key: 'none', ok: hang.length === 0, none: true })
        out.push({ type: 'hanging', text: 'أي قطعة معلّقة (ممكن تنأكل بخسارة للي بيحميها)؟', sub: 'إذا ما في ولا وحدة، اختار «ما في».', answer: hang[0]?.square || 'none', options: items, hang })
      }
    }
  } catch { /* overlay failure → question not asked */ }

  // open file (ends.features.openFiles)
  const of = spec.features?.openFiles
  if (Array.isArray(of) && of.length <= 1) {
    const rest = [...'abcdefgh'].filter(f => !of.includes(f))
    const ds = pickN(rest, of.length ? 3 : 3, rnd)
    const items = shuffle([...(of[0] ? [of[0]] : []), ...ds], rnd).map(f => ({ key: f, ok: f === of[0], file: f }))
    items.push({ key: 'none', ok: of.length === 0, none: true })
    out.push({ type: 'file', text: 'وين العمود المفتوح (بلا ولا بيدق)؟', sub: 'إذا ما في عمود مفتوح، اختار «ما في».', answer: of[0] || 'none', options: items, files: of })
  }
  return out
}

/** At most 4 questions; who + best first when available (the other types fill the rest). */
export function pickQuestions (qs, rnd = Math.random) {
  const first = qs.filter(q => q.type === 'who' || q.type === 'best')
  const rest = shuffle(qs.filter(q => q.type !== 'who' && q.type !== 'best'), rnd)
  const sel = [...first, ...rest].slice(0, 4)
  const ord = { who: 0, best: 1, threat: 2, hanging: 3, file: 4 }
  return sel.sort((a, b) => ord[a.type] - ord[b.type])
}

// ---- position pool -----------------------------------------------------------------------------------------------------
const turnFen = f => full(f).split(' ')[1]
export function endSpecs (course, only = null) {
  const out = []
  for (const [pid, end] of Object.entries(course.ends || {})) {
    if (only && pid !== only) continue
    const node = course.pos[pid]; if (!node?.f) continue
    out.push({ kind: 'end', id: 'end:' + pid, pid, slug: course.slug, color: course.color, fen: node.f, turn: end.turn, e: end.e, cands: end.cands, threats: end.threats, features: end.features, material: end.material, node, end, lineName: course.lines.find(l => l.keys.at(-1) === pid)?.name || '' })
  }
  return out
}
export function trapSpecs (course, traps) {
  const out = []
  for (const t of traps) {
    if (t.course !== course.slug || t.status !== 'verified' || (t.kind !== 'trap' && t.kind !== 'mistake')) continue
    if (t.trigger?.fen && t.replies?.length) out.push({ kind: 'trap', sub: 'trigger', id: 'trap:' + t.id, slug: t.course, color: t.color, fen: t.trigger.fen, turn: turnFen(t.trigger.fen), e: t.ev?.mistake || null, cands: t.replies, node: course.pos[t.trigger.id], trap: t })
    if (t.avoided?.fen && t.avoided.best?.length) out.push({ kind: 'trap', sub: 'avoided', id: 'trap:' + t.id, slug: t.course, color: t.color, fen: t.avoided.fen, turn: turnFen(t.avoided.fen), e: t.ev?.avoided || null, cands: t.avoided.best, node: course.pos[posId(t.avoided.fen)], trap: t })
  }
  return out
}

// ---- the mode ------------------------------------------------------------------------------------------------------------
class Understand {
  constructor (host, query) {
    this.query = query || {}; this.alive = true
    this.sh = makeShell(host, meta, { onQuit: () => this.quit() })
    this.sh.root.__pl = this
    this.sh.body.append(h('div.loading', 'عم نجهّز الأسئلة…'))
    this.run().catch(e => { console.error('[naqla] understand', e); this.empty('صار خطأ وقت تجهيز الأسئلة.') })
  }

  empty (msg) {
    this.sh.main.hidden = true
    this.sh.root.append(h('div.tn-empty', icon('layers'), h('h2', 'ما في أسئلة'), h('p', msg), h('div.tn-actions', h('a.btn.primary', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب'))))
  }

  async run () {
    await Promise.all([loadCss(), loadPlayCss()])
    const [scope, set] = await Promise.all([loadScope(this.query), loadTraps()])
    await store.ready
    this.scope = scope; this.set = set
    const items = await this.pool()
    if (!this.alive) return
    if (!items.length) return this.empty('ما قدرنا نركّب أسئلة من بيانات هالنطاق. جرّب «كل الافتتاحيات» من صفحة التدريب.')
    this.items = items; this.idx = 0; this.results = []
    this.sh.body.replaceChildren()
    this.position()
  }

  /** [{spec, qs}] — positions with at least two buildable questions. */
  async pool () {
    const q = this.query; const N = Math.max(3, Math.round(this.scope.n / 2))
    const out = []; const seen = new Set()
    const take = (specs, limit) => {
      for (const s of shuffle(specs)) {
        if (out.length >= limit || seen.has(s.id + (s.sub || ''))) continue
        const qs = pickQuestions(buildQuestions(s))
        if (qs.length >= 2) { out.push({ spec: s, qs }); seen.add(s.id + (s.sub || '')) }
      }
    }
    if (q.slug && q.pos && /^p[0-9a-z]+$/.test(q.pos)) {
      const c = await loadCourse(q.slug)
      if (c) take(endSpecs(c, q.pos), 1)
      if (out.length) { this.single = true; return out }
    }
    const slugs = shuffle(this.scope.slugs)
    for (const slug of slugs.slice(0, 5)) {
      if (out.length >= N) break
      const c = await loadCourse(slug); if (!c) continue
      const ends = endSpecs(c); const traps = trapSpecs(c, this.set.traps)
      take(ends, Math.min(N, out.length + Math.max(2, Math.ceil(N / 2))))
      take(traps, Math.min(N, out.length + 1))
    }
    return out.sort(() => Math.random() - 0.5).slice(0, N)
  }

  quit () {
    if (this.results.length && !this.sum) return this.summary(true)
    location.hash = '#/train'
  }

  // ---- one position ----------------------------------------------------------------------------------------------------
  position () {
    const sh = this.sh; const it = this.items[this.idx]; const sp = it.spec
    this.cur = { it, qi: 0, right: 0, t0: Date.now(), answers: [] }
    sh.clearPanel(); sh.setCtrl(); sh.orient(sp.color)
    sh.board.set(full(sp.fen), { animate: false })
    sh.stat.replaceChildren(h('span.tn-count', { 'aria-label': 'الموقف ' + (this.idx + 1) + ' من ' + this.items.length }, num(this.idx + 1), ' / ', num(this.items.length)),
      h('div.bar', h('i', { style: { width: (this.idx / this.items.length * 100) + '%' } })))
    const who = sp.turn === sp.color ? 'دورك' : 'دور الخصم'
    sh.cardEl.replaceChildren()
    this.head = h('div.pl-posinfo', chip2(sp.kind === 'end' ? 'وضعية بعد الافتتاح' : sp.sub === 'trigger' ? 'بعد غلطة الخصم' : 'بعد ما تجنّب الفخ'),
      chip2('تلعب ' + COLOR_AR[sp.color]), chip2(who), sp.lineName ? h('small.muted', sp.lineName) : null)
    sh.body.append(this.head)
    sh.focusBoard()
    this.question()
  }

  question () {
    const sh = this.sh; const c = this.cur; const q = c.it.qs[c.qi]; const sp = c.it.spec
    sh.fb.replaceChildren(); sh.board.mark('show', []); sh.board.mark('hint', [])
    sh.prompt('سؤال ' + num(c.qi + 1) + ' من ' + num(c.it.qs.length), q.sub || '')
    const box = h('div.pl-q', { dataset: { type: q.type, pos: sp.id, qi: String(c.qi) } })
    box.__pl = { type: q.type, spec: sp.id, answer: q.answer, options: q.options.map(o => ({ key: o.key, ok: o.ok })) }
    const choices = h('div.tn-choices', { role: 'group', 'aria-label': q.text })
    q.options.forEach(o => {
      const b = h('button.tn-choice' + (o.none ? '.none' : ''), { type: 'button', dataset: { k: o.key }, onclick: () => this.answer(q, o, choices, box) },
        h('span.tn-ci'), h('span.pl-opt', this.optLabel(q, o, sp)))
      o.el = b
      choices.append(b)
    })
    box.append(h('h3.pl-qt', q.text), choices)
    sh.body.replaceChildren(this.head, box)
    sh.setCtrl()
    this.qBox = box
  }

  optLabel (q, o, sp) {
    if (q.type === 'who') return o.text
    if (o.none) return 'ما في'
    if (q.type === 'file') return ['عمود ', bdi(o.file)]
    if (q.type === 'hanging') return [pieceTxt(o.piece), ' على ', bdi(o.square)]
    // moves: physical description first, notation second
    const fen = q.type === 'threat' ? O.swapFen(full(sp.fen)) : full(sp.fen)
    return [phys(fen, o.san, sp.color), ' ', h('small.pl-san', bdi(o.san))]
  }

  answer (q, o, choices, box) {
    const sh = this.sh; const c = this.cur; const sp = c.it.spec
    if (box.dataset.done) return
    box.dataset.done = '1'
    choices.querySelectorAll('.tn-choice').forEach(b => { b.disabled = true })
    const right = !!o.ok
    q.options.forEach(x => {
      if (x.ok) { x.el.classList.add('right'); x.el.querySelector('.tn-ci').replaceChildren(icon('check')) } else if (x === o) { x.el.classList.add('wrong'); x.el.querySelector('.tn-ci').replaceChildren(icon('x')) }
    })
    if (right) c.right++
    c.answers.push({ type: q.type, ok: right, key: o.key })
    const ex = this.explain(q, o, sp)
    sh.say(right ? 'ok' : 'bad', right ? 'صح!' : 'مو هيك', ...ex.nodes)
    sh.board.mark('show', ex.marks)
    const last = c.qi + 1 >= c.it.qs.length
    sh.setCtrl(sh.btn(last ? 'خلاصة الموقف' : 'السؤال التالي', last ? 'check' : 'left', () => (last ? this.finishPosition() : (c.qi++, this.question())), 'primary next pl-next'))
    sh.ctrl.querySelector('.next')?.focus({ preventScroll: true })
  }

  /** The facts behind the answer + board overlays for it (everything computed from data / overlays). */
  explain (q, o, sp) {
    const fen = full(sp.fen); const chess = new Chess(fen); const nodes = []; let marks = []
    const sqOf = (f, san) => { try { const m = new Chess(f).move(san); return m ? { from: m.from, to: m.to } : null } catch { return null } }
    if (q.type === 'who') {
      const ev = evalFor(sp.color, sp.e); const w = evalFor('w', sp.e)
      const mat = sp.material || O.material(chess)
      const diff = mat.diff
      nodes.push(h('p', 'الجواب: ', h('b', q.options.find(x => x.ok).text), ' — التقييم ', bdi(w.text), ' (من جهة الأبيض)', ev.depth ? ' بعمق ' + ev.depth : '', '.'))
      nodes.push(h('p', 'المادة: الأبيض ', bdi(String(mat.w)), ' مقابل الأسود ', bdi(String(mat.b)), diff === 0 ? ' — متساوية.' : diff > 0 ? ' — الأبيض متفوّق بالمادة.' : ' — الأسود متفوّق بالمادة.'))
      const f = sp.features
      if (f?.w && f?.b) nodes.push(h('p.small', 'الملك: الأبيض ', f.w.castled ? 'بيّت' : 'ما بيّت', '، والأسود ', f.b.castled ? 'بيّت' : 'ما بيّت', '.'))
    } else if (q.type === 'best') {
      const top = q.options.find(x => x.ok)
      const e = sp.cands.find(x => x.s === top.key)
      nodes.push(h('p', 'أحسن نقلة: ', phys(fen, top.key, sp.color), ' ', bdi(top.key), e ? [' — تقييمها ', bdi(evalFor(sp.color, e).text), ' (لصالحك إذا موجب).'] : ''))
      if (!o.ok) nodes.push(h('p', 'نقلتك ', bdi(o.key), ' أضعف بحوالي ', h('b', (o.loss / 100).toFixed(1)), ' بيدق حسب التحليل المخزّن.'))
      const mv = sqOf(fen, top.key); if (mv) marks = [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }]
    } else if (q.type === 'threat') {
      const sw = O.swapFen(fen)
      const mv = sqOf(sw, q.answer)
      nodes.push(h('p', 'أقوى تهديد: ', phys(sw, q.answer, sp.color), ' ', bdi(q.answer), '.'))
      nodes.push(h('p.small', 'هاد التهديد بيلعبه ', COLOR_AR[q.threatener], ' لو ما ردّ عليه حدا — محسوب من تحليل المحرك المخزّن.'))
      if (mv) marks = [{ t: 'arrow', from: mv.from, to: mv.to, k: 'threat' }]
    } else if (q.type === 'hanging') {
      const hg = q.hang[0]
      if (hg) {
        nodes.push(h('p', 'المعلّقة: ', pieceTxt(hg.piece), ' على ', bdi(hg.square), ' — ', hg.reason === 'undefended' ? 'ما حدا بيحميها.' : 'بتنهاجم من قطعة أرخص منها.'))
        marks = [{ t: 'sq', sq: hg.square, k: 'key' }, ...hg.attackers.slice(0, 3).map(a => ({ t: 'arrow', from: a.square, to: hg.square, k: 'threat' })), ...hg.defenders.slice(0, 3).map(d => ({ t: 'arrow', from: d.square, to: hg.square, k: 'guard' }))]
      } else nodes.push(h('p', 'ما في قطعة معلّقة بهالوضعية (كل قطعة منهاجَمة محمية بشكل كافي).'))
    } else if (q.type === 'file') {
      if (q.files[0]) { nodes.push(h('p', 'العمود المفتوح: ', bdi(q.files[0]), ' — ما فيه ولا بيدق للطرفين.')); marks = [{ t: 'badge', sq: q.files[0] + '4', k: 'key', text: 'مفتوح' }] } else nodes.push(h('p', 'ما في عمود مفتوح بالكامل بهالوضعية.'))
    }
    return { nodes, marks }
  }

  finishPosition () {
    const sh = this.sh; const c = this.cur; const sp = c.it.spec; const n = c.it.qs.length
    const ok = c.right / n >= 0.75
    this.results.push({ spec: sp, right: c.right, n, ok })
    this.pending ||= []
    this.pending.push(recordResult({ item: sp.id, skill: 'strategy', ok, hints: 0, ms: Date.now() - c.t0, mode: 'understand', tags: [] }))
    // reveal everything for the position: red threat arrow, yellow key squares, blue defenders, plan sentences
    const chess = new Chess(full(sp.fen)); const marks = []
    if (sp.threats?.[0]) {
      try { const m = new Chess(O.swapFen(full(sp.fen))).move(sp.threats[0].s); if (m) marks.push({ t: 'arrow', from: m.from, to: m.to, k: 'threat' }) } catch { /* skip */ }
    }
    try { for (const hg of O.hanging(chess)) { marks.push({ t: 'sq', sq: hg.square, k: 'key' }); hg.defenders.slice(0, 3).forEach(d => marks.push({ t: 'arrow', from: d.square, to: hg.square, k: 'guard' })) } } catch { /* skip */ }
    for (const f of sp.features?.openFiles || []) marks.push({ t: 'badge', sq: f + '4', k: 'key', text: 'مفتوح' })
    sh.board.mark('show', marks)
    const plan = sp.kind === 'end' && sp.end ? coach.planFromFeatures(sp.end, sp.color) : []
    const card = h('div.pl-recap', { dataset: { pos: sp.id } },
      h('h3', icon('bulb'), 'خلاصة الموقف — ', num(c.right), ' من ', num(n)),
      sp.kind === 'trap' ? h('p', 'هالموقف من الفخ ', h('a', { href: '#/traps/' + sp.trap.id }, sp.trap.name), '.') : null,
      plan.length ? h('div.pl-plan', h('b', 'خطتك (جمل شرطية من ميزات الموقف، مو نقلات):'), h('ul', plan.map(t => h('li', rich(t))))) : null,
      h('p.small.muted', 'الأسهم: أحمر = تهديد · أصفر = مربع مهم · أزرق = مدافع.'),
      h('div.tn-actions', sp.kind === 'end' ? h('a.btn.sm', { href: continueHref(full(sp.fen), sp.slug) + '&pos=' + sp.pid }, icon('swords'), 'كمّل ضد المحرك') : null, h('a.btn.sm', { href: analysisHref(full(sp.fen)) }, icon('search'), 'حلّل الموقف')))
    sh.body.replaceChildren(this.head, card)
    sh.prompt(ok ? 'فهمت الوضعية' : 'راجع الخلاصة', 'إجاباتك صح: ' + c.right + ' من ' + n, 'wait')
    sh.reveal(card)
    const last = this.idx + 1 >= this.items.length
    sh.setCtrl(sh.btn(last ? 'شوف النتيجة' : 'الموقف التالي', last ? 'trophy' : 'left', () => { if (last) this.summary(); else { this.idx++; this.position() } }, 'primary next pl-next'))
    sh.ctrl.querySelector('.next')?.focus({ preventScroll: true })
  }

  async summary (early = false) {
    const sh = this.sh
    sh.cancelMove(); this.sum = true
    await Promise.all((this.pending || []).splice(0))
    const R = this.results; const nQ = R.reduce((s, r) => s + r.n, 0); const right = R.reduce((s, r) => s + r.right, 0)
    const sum = h('div.tn-sum.pl-sum', { dataset: { right: String(right), total: String(nQ), positions: String(R.length) } },
      h('div.tn-sum-h', ring(right, nQ), h('div', h('h2', icon('bulb'), early ? 'خلّصنا بدري' : right / (nQ || 1) >= 0.75 ? 'فاهم الوضعيات!' : 'كمّل تدرّب على الفهم'), h('p.muted', 'فهم الوضعية — ', num(R.length), ' موقف'))),
      h('div.kpis', kpi(num(right), 'إجابات صح'), kpi(num(nQ - right), 'إجابات غلط'), kpi(num(R.filter(r => r.ok).length) + '/' + num(R.length), 'مواقف مفهومة')),
      R.length ? h('div.tn-missed', h('h3.mini', 'المواقف'), h('ul', R.map(r => h('li', icon(r.ok ? 'check' : 'x'), h('span', r.spec.kind === 'end' ? (r.spec.lineName || 'وضعية بعد الافتتاح') : r.spec.trap.name), h('small', num(r.right) + ' / ' + num(r.n)),
        r.spec.kind === 'end' ? h('a.sm', { href: '#/openings/' + r.spec.slug + '?tab=plans' }, icon('book'), 'الخطط') : h('a.sm', { href: '#/traps/' + r.spec.trap.id }, icon('trap'), 'الفخ'))))) : null,
      h('div.tn-actions',
        h('button.btn.primary.pl-again', { type: 'button', onclick: () => { sum.remove(); sh.main.hidden = false; this.sum = false; sh.body.replaceChildren(h('div.loading', 'عم نجهّز الأسئلة…')); this.run() } }, icon('shuffle'), 'مواقف جديدة'),
        h('a.btn', { href: '#/train' }, icon('dumbbell'), 'رجوع للتدريب')))
    sh.main.hidden = true
    sh.root.append(sum)
    window.scrollTo({ top: 0, behavior: 'instant' })
    const h2 = sum.querySelector('h2'); h2.tabIndex = -1; h2.focus({ preventScroll: true })
  }

  destroy () { this.alive = false; this.sh.destroy() }
}

const chip2 = t => h('span.chip.purple', t)

export function mount (host, query) {
  const app = new Understand(host, query)
  const un = () => app.destroy()
  un.app = app
  return un
}

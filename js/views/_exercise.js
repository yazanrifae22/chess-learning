// Shared single-exercise runner for #/review and #/exam (and reusable by others): builds an exercise "spec" from a mastery item id
// (pos:<posId> | trap:<id> | end:<posId>) using ONLY stored course / trap data, and runs it on a real board.
// Nothing here invents chess facts: every accepted / rejected move comes from the stored student moves, `replies`/`defenses`,
// or the engine grade of the position (`m[san].g`). A legal move with no data is "unknown" and is never counted as a failure in practice mode.
import { Game } from '../core/game.js'
import { Board } from '../core/board.js'
import { manifest, course as loadCourse, traps as loadTraps, classify, evalFor, statsFor } from '../core/data.js'
import { h, icon, chip, bdi, rich, num, plural, optional, toast, clear } from '../core/ui.js'
import { PIECE_AR_DEF } from '../core/pieces.js'

export const opt = p => optional(new URL(p, import.meta.url).href)

/** Idempotent stylesheet loader for a view's own css file (relative to /css/). */
export function loadCss (name = 'home.css') {
  const href = new URL('../../css/' + name, import.meta.url).href
  if ([...document.querySelectorAll('link[data-css]')].some(l => l.dataset.css === href)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'; link.href = href; link.dataset.css = href
  document.head.append(link)
}

export const sgn = color => (color === 'w' ? 1 : -1)
/** Student-POV value (cp) of a White-relative {c,q}. Mate dominates. null when not analysed. */
export function val (color, c, q) {
  if (q != null) return Math.sign(q) * sgn(color) * (100000 - Math.abs(q) * 100)
  if (c == null) return null
  return c * sgn(color)
}

/** «بعد 3 أيام» from an ISO due date. */
export function dueText (iso, now = Date.now()) {
  if (!iso) return 'غير مجدول'
  const mins = Math.round((+new Date(iso) - now) / 60000)
  if (mins <= 1) return 'هلق تقريباً'
  if (mins < 60) return 'بعد ' + plural(mins, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return 'بعد ' + plural(hrs, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')
  const days = Math.round(hrs / 24)
  if (days < 60) return 'بعد ' + plural(days, 'يوم', 'يومين', 'أيام', 'يوم')
  const mo = Math.round(days / 30)
  return 'بعد ' + plural(mo, 'شهر', 'شهرين', 'شهور', 'شهر')
}

/** «قبل 3 أيام» from an ISO past date. */
export function agoText (iso, now = Date.now()) {
  const mins = Math.round((now - +new Date(iso)) / 60000)
  if (mins < 2) return 'هلق'
  if (mins < 60) return 'قبل ' + plural(mins, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return 'قبل ' + plural(hrs, 'ساعة', 'ساعتين', 'ساعات', 'ساعة')
  const days = Math.round(hrs / 24)
  return days === 1 ? 'مبارح' : 'قبل ' + plural(days, 'يوم', 'يومين', 'أيام', 'يوم')
}

/** a / b kept left-to-right inside RTL text. */
export const frac = (a, b) => h('bdi', { dir: 'ltr' }, num(a) + ' / ' + num(b))

export const TYPE_AR = { pos: 'نقلة بالمنهج', trap: 'عاقب الغلطة', counter: 'انتبه — فخ ضدك', decoy: 'موقف يشبه فخ', end: 'بعد الافتتاح' }
export const itemType = id => id.split(':')[0]

// ---------------------------------------------------------------------------------------------- environment
/** Loads manifest + traps once and lazily courses; indexes student positions and ends so an item id can be resolved to a course. */
export async function createEnv () {
  const [m, T, coach] = await Promise.all([manifest(), loadTraps(), opt('../core/coach.js')])
  const loading = new Map(); const posIdx = new Map(); const endIdx = new Map()
  const index = c => {
    for (const [id, node] of Object.entries(c.pos || {})) {
      if (node.m && Object.values(node.m).some(v => v.r === 's' && !v.x)) { if (!posIdx.has(id)) posIdx.set(id, []); posIdx.get(id).push(c.slug) }
    }
    for (const id of Object.keys(c.ends || {})) { if (!endIdx.has(id)) endIdx.set(id, []); endIdx.get(id).push(c.slug) }
  }
  const env = {
    manifest: m, traps: T.traps || [], mechanisms: T.mechanisms || {}, coach,
    trap: id => (T.traps || []).find(t => t.id === id) || null,
    meta: slug => m?.courses?.find(c => c.slug === slug) || null,
    name: slug => m?.courses?.find(c => c.slug === slug)?.name || slug,
    loaded: new Map(),
    course (slug) {
      if (!slug) return Promise.resolve(null)
      if (!loading.has(slug)) loading.set(slug, loadCourse(slug).then(c => { if (c) { env.loaded.set(slug, c); index(c) } return c }))
      return loading.get(slug)
    },
    async _find (idx, key, prefer = []) {
      const hit = () => { const s = idx.get(key); return s?.length ? s[0] : null }
      if (hit()) return env.course(hit())
      const order = [...new Set([...prefer, ...(m?.courses || []).map(c => c.slug)])].filter(s => !loading.has(s))
      for (let i = 0; i < order.length && !hit(); i += 4) await Promise.all(order.slice(i, i + 4).map(s => env.course(s)))
      return hit() ? env.course(hit()) : null
    },
    findPos: (posId, prefer) => env._find(posIdx, posId, prefer),
    findEnd: (posId, prefer) => env._find(endIdx, posId, prefer)
  }
  return env
}

// ---------------------------------------------------------------------------------------------- spec builders
const Gm = fen => new Game(fen)
const peek = (fen, san) => { try { return Gm(fen).peek(san) } catch { return null } }

export async function buildSpec (env, id, o = {}) {
  const i = id.indexOf(':'); const kind = id.slice(0, i); const key = id.slice(i + 1)
  try {
    if (kind === 'pos') return await posSpec(env, key, o)
    if (kind === 'trap') return await trapSpec(env, key, o)
    if (kind === 'end') return await endSpec(env, key, o)
  } catch { /* fall through */ }
  return null
}

async function posSpec (env, posId, o) {
  const c = await env.findPos(posId, o.prefer)
  if (!c) return null
  const node = c.pos[posId]
  const answers = c.studentMoves(posId).sort((a, b) => (b.n || 0) - (a.n || 0)).map(x => x.san)
  if (!answers.length) return null
  const through = c.linesThrough(posId).slice().sort((a, b) => (b.line.status === 'verified') - (a.line.status === 'verified'))
  let pre = null; let line = through[0]?.line || null
  for (const t of through) {
    if (t.ply > 0) { const pf = c.pos[t.line.keys[t.ply - 1]]?.f; if (pf) { pre = { fen: pf, san: t.line.moves[t.ply - 1] }; line = t.line; break } }
  }
  const ids = [...(node.tr || []), ...(node.tb || [])]
  return {
    id: 'pos:' + posId, type: 'pos', skill: 'recall', slug: c.slug, course: c, color: c.color, orientation: c.color,
    fen: node.f, pre, answers, mc: null, tags: null,
    prompt: 'دورك: العب النقلة يلي بتعرفها بهالموقف',
    study: line ? '#/lesson/' + c.slug + '/' + line.id : '#/openings/' + c.slug,
    lineHint: line?.hint || null, lineName: line?.name || null,
    judge (san) {
      if (answers.includes(san)) return { v: 'ok' }
      const cl = classify(node, san)
      if (cl.kind === 'repertoire') return { v: 'ok' }
      if (cl.kind === 'sound') return { v: 'alt', m: cl.m }
      if (cl.kind === 'error') return { v: 'bad', m: cl.m }
      return { v: 'unknown' }
    },
    strictAlt: true,
    coachCtx: () => ({
      fen: node.f, san: answers[0], ply: line ? (c.linesThrough(posId).find(t => t.line === line)?.ply ?? 0) : 0, orientation: c.color, color: c.color, line, pos: node,
      nextPos: c.pos[node.m?.[answers[0]]?.t] || null, stats: null, band: 1400, course: c, getPos: x => c.pos[x],
      traps: env.traps.filter(t => ids.includes(t.id))
    })
  }
}

async function trapSpec (env, id, o) {
  const t = env.trap(id)
  if (!t || (t.status !== 'verified' && t.status !== 'weak')) return null
  const c = await env.course(t.course)
  if (!c) return null
  const color = t.color
  const base = { id: 'trap:' + id, slug: t.course, course: c, color, orientation: color, trap: t, tags: t.mech || null, study: '#/traps/' + id, lineName: null }
  if (t.kind === 'counter') {
    let pre = null
    try { const g = Game.fromMoves(t.setup.slice(0, -1)); pre = { fen: g.fen, san: t.setup[t.setup.length - 1] } } catch { /* no pre */ }
    const answers = (t.defenses || []).map(d => d.s)
    if (!answers.length) return null
    const node = c.pos[t.before.id]
    return {
      ...base, type: 'counter', skill: 'defense', fen: t.before.fen, pre, answers, mc: null,
      prompt: 'دورك — بس انتبه: ممكن في فخ ضدك. شو بتلعب؟',
      judge (san) {
        if (san === t.mistake) return { v: 'bad', fell: true }
        if (answers.includes(san)) return { v: 'ok' }
        const cl = classify(node, san)
        if (cl.kind === 'repertoire') return { v: 'ok' }
        if (cl.kind === 'sound') return { v: 'alt', m: cl.m }
        if (cl.kind === 'error') return { v: 'bad', m: cl.m }
        return { v: 'unknown' }
      }
    }
  }
  const reps = t.replies || []
  const r0 = reps[0]
  const best = r0 ? val(color, r0.c, r0.q) : null
  const approved = reps.filter(r => best != null && val(color, r.c, r.q) != null && val(color, r.c, r.q) >= best - 50).map(r => r.s)
  const answers = [t.punish[0], ...approved.filter(s => s !== t.punish[0])]
  const node = c.pos[t.trigger.id]
  return {
    ...base, type: 'trap', skill: 'execution', fen: t.trigger.fen, pre: { fen: t.before.fen, san: t.mistake }, answers, mc: null,
    prompt: 'الخصم لعب غلطة — عاقبه!',
    judge (san) {
      if (san === t.punish[0]) return { v: 'ok' }
      if (approved.includes(san)) return { v: 'alt' }
      const g = node?.m?.[san]?.g
      if (g === 'best' || g === 'ok') return { v: 'alt', m: node.m[san] }
      if (g === 'inacc' || g === 'mistake' || g === 'blunder') return { v: 'bad', m: node.m[san] }
      const worse = reps.find(r => r.s === san)
      if (worse) return { v: 'bad', worse }
      return { v: 'unknown' }
    }
  }
}

/** "Look-alike" question (exam only): the position after the safe defence, where the tempting trap move does not work. */
export async function decoySpec (env, id) {
  const t = env.trap(id)
  if (!t || (t.status !== 'verified' && t.status !== 'weak') || !t.avoided?.decoy || !t.avoided.fen) return null
  if (t.avoided.fen.split(' ')[1] !== t.color) return null
  const c = await env.course(t.course)
  if (!c) return null
  const best = t.avoided.best || []
  const b0 = best[0] ? val(t.color, best[0].c, best[0].q) : null
  if (b0 == null) return null
  const answers = best.filter(r => { const v = val(t.color, r.c, r.q); return v != null && v >= b0 - 50 && r.s !== t.avoided.decoy.san }).map(r => r.s)
  if (!answers.length) return null
  const node = c.pos[t.avoided.id]
  return {
    id: 'trap:' + id, type: 'decoy', skill: 'recognition', slug: t.course, course: c, color: t.color, orientation: t.color, trap: t, tags: t.mech || null,
    fen: t.avoided.fen, pre: { fen: t.before.fen, san: t.avoided.san }, answers, mc: null, study: '#/traps/' + id,
    prompt: 'موقف بيشبه فخ… بس مو لازم يكون في فخ. شو أفضل نقلة؟',
    judge (san) {
      if (san === t.avoided.decoy.san) return { v: 'bad', decoy: true }
      if (answers.includes(san)) return { v: 'ok' }
      const g = node?.m?.[san]?.g
      if (g === 'best' || g === 'ok') return { v: 'alt' }
      if (g) return { v: 'bad', m: node.m[san] }
      return { v: 'unknown' }
    }
  }
}

/** End-of-line plan question. Returns null (never invents) unless the stored record has the student to move, a best candidate,
 *  and at least one legal move with a KNOWN worse evaluation to use as a distractor. */
export function endSpecFrom (env, c, posId) {
  const e = c.ends?.[posId]; const node = c.pos?.[posId]
  if (!e || !node?.f || e.turn !== c.color) return null
  const color = c.color
  const cands = (e.cands || []).map(x => ({ ...x, v: val(color, x.c, x.q) })).filter(x => x.v != null && peek(node.f, x.s)).sort((a, b) => b.v - a.v)
  if (!cands.length) return null
  const top = cands[0].v
  const good = cands.filter(x => x.v >= top - 25)
  const goodSet = new Set(good.map(x => x.s))
  const worse = new Map()
  for (const x of cands) if (!goodSet.has(x.s) && top - x.v >= 40) worse.set(x.s, top - x.v)
  for (const [s, mm] of Object.entries(node.m || {})) if (!goodSet.has(s) && mm.l != null && mm.l >= 40 && peek(node.f, s)) worse.set(s, Math.max(worse.get(s) || 0, mm.l))
  if (!worse.size) return null
  const wrong = [...worse.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0])
  const right = good[0].s
  const choices = shuffle([right, ...wrong])
  const line = c.lines.find(l => l.keys[l.keys.length - 1] === posId)
  return {
    id: 'end:' + posId, type: 'end', skill: 'strategy', slug: c.slug, course: c, color, orientation: color, fen: node.f, pre: null,
    answers: [right], accept: good.map(x => x.s), mc: choices, tags: null,
    prompt: 'خلصت النظرية. شو أفضل استمرار بهالموقف؟ اختار نقلة.',
    study: line ? '#/lesson/' + c.slug + '/' + line.id : '#/openings/' + c.slug, plan: e.plan?.[color] || null, lineName: line?.name || null,
    judge (san) { return goodSet.has(san) ? { v: 'ok' } : { v: 'bad', loss: worse.get(san) ?? null } }
  }
}
async function endSpec (env, posId, o) {
  const c = await env.findEnd(posId, o.prefer)
  return c ? endSpecFrom(env, c, posId) : null
}
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

// ---------------------------------------------------------------------------------------------- runner
const VERDICT = {
  ok: ['check', 'صح!', 'ok'], alt: ['check', 'نقلة سليمة — وبنقبلها', 'sound'], strict: ['info', 'نقلة سليمة، بس مو نقلة المنهج', 'miss'],
  bad: ['x', 'لا، مو هيك', 'error'], timeout: ['x', 'خلص الوقت', 'error'], reveal: ['eye', 'هي الإجابة', 'miss']
}

/** runExercise(host, spec, {mode:'review'|'exam', strict, hints, timerSec, header, hideNames, onResult(res)->Promise<{due,...}|void>, nextLabel})
 *  -> { done: Promise<result>, destroy() }.  result = {ok, hints, ms, played, verdict, timedOut, spec} */
export function runExercise (host, spec, o = {}) {
  const exam = o.mode === 'exam'
  const strict = !!o.strict
  const hintsOn = !!o.hints && !exam
  const timers = new Set()
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t); return t }
  let state = 'wait'; let hint = 0; let t0 = Date.now(); let resolve; let tick = null; let gone = false
  const done = new Promise(r => { resolve = r })
  const orient = spec.orientation
  const coach = o.env?.coach || o.coach

  const boardEl = h('div.hm-ex-board')
  const board = new Board(boardEl, { orientation: orient })
  const live = h('div.hm-ex-fb', { 'aria-live': 'polite', role: 'status' })
  const promptEl = h('div.hm-ex-prompt')
  const hintBox = h('div.hm-ex-hint', { hidden: true })
  const mcBox = h('div.hm-ex-mc', { role: 'group', 'aria-label': 'الخيارات' })
  const timerEl = o.timerSec ? h('div.hm-ex-timer', h('i')) : null
  const hintBtn = hintsOn ? h('button.btn.hm-hintbtn', { type: 'button', onclick: () => giveHint() }, icon('bulb'), h('span', 'تلميح 1/3')) : null
  const giveUp = (hintsOn || (!exam && o.reveal !== false)) ? h('button.btn.hm-revealbtn', { type: 'button', onclick: () => reveal() }, icon('eye'), 'ما بعرف — فرجيني') : null
  const skipBtn = exam && o.skip !== false ? h('button.btn.hm-skipbtn', { type: 'button', onclick: () => finish(null, { v: 'bad' }, true) }, icon('right'), 'ما بعرف — تخطّى') : null
  const ctrl = h('div.hm-ex-ctrl', hintBtn, giveUp, skipBtn)
  const chips = h('div.hm-ex-chips',
    chip(TYPE_AR[spec.type], 'purple'),
    o.hideNames ? null : chip(spec.course?.name || spec.slug || '', 'muted'),
    chip(orient === 'w' ? 'تلعب بالأبيض' : 'تلعب بالأسود', 'side-' + orient),
    spec.trap && spec.trap.status === 'weak' && !exam ? chip('غلطة صغيرة', 'warn') : null)
  const panel = h('div.hm-ex-panel', o.header || null, chips, promptEl, timerEl, hintBox, mcBox, ctrl, live)
  host.append(h('section.hm-ex', { dataset: { type: spec.type, item: spec.id } }, h('div.hm-ex-boardcol', boardEl), panel))

  const legalMap = () => Gm(spec.fen).legal()
  const physical = (fen, san) => { try { return coach?.describeMove?.(fen, san, { orientation: orient }) || '' } catch { return '' } }
  const phys = (fen, san) => { const t = physical(fen, san); return t ? rich(t) : null }
  const startFen = spec.pre ? spec.pre.fen : spec.fen

  function setPrompt () {
    clear(promptEl)
    promptEl.append(h('span.pulse', { 'aria-hidden': 'true' }), h('b', spec.prompt),
      spec.type === 'pos' && !exam ? h('small', 'من الذاكرة — بدون ما تشوف المنهج') : null)
  }

  function begin () {
    t0 = Date.now()
    state = 'ask'
    board.mark('hint', [])
    if (spec.mc) {
      board.allow(null)
      renderChoices()
    } else {
      board.onMove = mv => onMove(mv)
      board.onReject = () => { board.say('نقلة غير قانونية'); toast('نقلة غير قانونية', 'bad', 1400) }
      board.allow(legalMap())
    }
    if (o.timerSec) startTimer()
    board.say(spec.prompt)
  }

  // opponent's previous move is animated first (when known)
  board.set(startFen, { animate: false })
  board.allow(null)
  setPrompt()
  if (spec.pre) {
    const mv = peek(spec.pre.fen, spec.pre.san)
    later(() => {
      if (!mv) { board.set(spec.fen, { animate: false }); return begin() }
      board.set(spec.fen, { last: [mv.from, mv.to], animate: true })
      later(begin, 420)
    }, 380)
  } else begin()

  // ---- timer
  function startTimer () {
    const total = o.timerSec * 1000; const bar = timerEl.firstChild
    const end = Date.now() + total
    tick = setInterval(() => {
      const left = end - Date.now()
      bar.style.width = Math.max(0, left / total * 100) + '%'
      timerEl.dataset.left = Math.ceil(left / 1000)
      if (left <= 0) { clearInterval(tick); tick = null; if (state === 'ask') finish(null, { v: 'timeout' }, true) }
    }, 200)
  }

  // ---- hints
  function expectedMove () { return peek(spec.fen, spec.answers[0]) }
  function giveHint () {
    if (state !== 'ask' || hint >= 3) return
    hint++
    const mv = expectedMove()
    let text = ''
    if (hint === 1) {
      if (spec.mc) { hideWrong(1); text = 'شلنا خيار غلط. فكّر بخطة الجانب يلي بتلعبه.' } else if (spec.type === 'pos') text = spec.lineHint || (mv ? 'فكّر بـ' + PIECE_AR_DEF[mv.piece] + ': وين بيشتغل أحسن هلق؟' : 'فكّر بالخطة الأساسية للافتتاح.')
      else if (spec.type === 'counter') text = 'انتبه: نقلة طبيعية هون ممكن تكون فخ. دوّر على نقلة آمنة.'
      else if (spec.type === 'trap') text = spec.trap?.mech?.length ? 'الفكرة: ' + (o.env?.mechanisms?.[spec.trap.mech[0]] || 'تكتيك') + '.' : 'الخصم غلط للتو — دوّر على نقلة بتستغل غلطته.'
      else text = 'قارن بين النقلة المغرية والنقلة الهادية.'
    } else if (hint === 2) {
      if (spec.mc) { hideWrong(1); text = 'شلنا خيار غلط تاني.' } else { if (mv) board.mark('hint', [{ t: 'sq', sq: mv.from, k: 'key' }]); text = 'القطعة يلي لازم تتحرّك معلَّمة بإطار أصفر.' }
    } else {
      if (mv && !spec.mc) board.mark('hint', [{ t: 'arrow', from: mv.from, to: mv.to, k: 'move' }])
      if (spec.mc) { mcBox.querySelectorAll('button').forEach(b => { if (b.dataset.san === spec.answers[0]) b.classList.add('hint3') }) }
      text = 'النقلة معلَّمة بسهم — العبها.'
    }
    hintBox.hidden = false; clear(hintBox); hintBox.append(icon('bulb'), h('p', text))
    if (hintBtn) {
      hintBtn.querySelector('span').textContent = hint >= 3 ? 'التلميح كامل' : 'تلميح ' + (hint + 1) + '/3'
      hintBtn.disabled = hint >= 3
    }
  }
  function hideWrong (n) {
    const wrong = [...mcBox.querySelectorAll('button:not([hidden])')].filter(b => !spec.accept.includes(b.dataset.san))
    wrong.slice(0, Math.min(n, Math.max(0, wrong.length - 1))).forEach(b => { b.hidden = true })
  }

  function reveal () {
    if (state !== 'ask') return
    hint = 3
    finish(null, { v: 'reveal' }, true)
  }

  // ---- multiple choice
  function renderChoices () {
    clear(mcBox)
    for (const san of spec.mc) {
      const desc = physical(spec.fen, san)
      mcBox.append(h('button.hm-mc', { type: 'button', dataset: { san }, onclick: () => choose(san) },
        h('span.hm-mc-san', bdi(san)), desc ? h('span.hm-mc-desc', rich(desc)) : null))
    }
  }
  function choose (san) {
    if (state !== 'ask') return
    finish(san, spec.judge(san, strict))
  }

  // ---- board move
  function onMove ({ san }) {
    if (state !== 'ask') return
    board.allow(null)
    const r = spec.judge(san, strict)
    if (r.v === 'unknown' && !exam) {
      // no analysis for this legal move: not a failure, try again
      const g = Gm(spec.fen); const mv = g.move(san)
      if (mv) board.set(g.fen, { last: [mv.from, mv.to], animate: false })
      toast('ما عنا تحليل لهالنقلة — جرّب نقلة تانية', 'info', 1800)
      later(() => { board.set(spec.fen, { animate: true }); board.allow(legalMap()) }, 650)
      return
    }
    finish(san, r)
  }

  // ---- finish
  async function finish (san, r, forced = false) {
    if (state !== 'ask') return
    state = 'busy'
    if (tick) { clearInterval(tick); tick = null }
    board.allow(null)
    let v = r.v
    if (v === 'unknown') v = 'bad'
    if (v === 'alt' && strict && spec.strictAlt) v = 'strict'
    const ok = v === 'ok' || v === 'alt'
    const ms = Math.min(Date.now() - t0, o.timerSec ? o.timerSec * 1000 : 600000)
    const res = { ok, hints: forced && v === 'reveal' ? 3 : hint, ms, played: san, verdict: v, timedOut: v === 'timeout', unknown: r.v === 'unknown', spec }
    if (san && !spec.mc) { const g = Gm(spec.fen); const mv = g.move(san); if (mv) board.set(g.fen, { last: [mv.from, mv.to], animate: false }) }
    if (exam) {
      board.say('تم تسجيل جوابك')
      live.replaceChildren(h('div.hm-fb.neutral', icon('check'), h('b', 'تم تسجيل جوابك')))
      if (san && !spec.mc) { const mv = peek(spec.fen, san); mv && board.flash(mv.to, 'info') }
      try { await o.onResult?.(res) } catch { /* recording must not block */ }
      later(() => { if (!gone) resolve(res) }, 520)
      return
    }
    let info = null
    try { info = await o.onResult?.(res) } catch { /* ignore */ }
    if (gone) return
    renderFeedback(res, r, info)
  }

  async function renderFeedback (res, r, info) {
    const [ic, title, kind] = VERDICT[res.verdict] || VERDICT.bad
    const answerSan = spec.answers[0]
    const mvA = peek(spec.fen, answerSan)
    // board feedback
    const playedMv = res.played && !spec.mc ? peek(spec.fen, res.played) : null
    if (res.ok && playedMv) board.flash(playedMv.to, 'ok')
    else {
      if (playedMv) board.flash(playedMv.to, 'bad')
      later(() => {
        if (gone) return
        board.set(spec.fen, { animate: true })
        if (mvA) board.mark('hint', [{ t: 'arrow', from: mvA.from, to: mvA.to, k: 'move' }])
      }, 750)
    }
    if (spec.mc) {
      mcBox.querySelectorAll('button').forEach(b => {
        b.disabled = true
        if (spec.accept.includes(b.dataset.san)) b.classList.add('right'); else if (b.dataset.san === res.played) b.classList.add('wrong')
      })
    }
    clear(hintBox); hintBox.hidden = true
    const fb = h('div.hm-fb.' + kind, h('h4', icon(ic), title))
    const ph = phys(spec.fen, answerSan)
    if (!res.ok || res.verdict === 'alt') fb.append(h('p', 'الجواب المطلوب: ', ph || bdi(answerSan)))
    if (res.ok && res.verdict === 'ok' && spec.type !== 'end') fb.append(h('p', ph || bdi(answerSan)))
    if (res.verdict === 'alt') fb.append(h('p.muted', 'نقلتك ', bdi(res.played), ' سليمة حسب تحليل المحرك، وما بتنحسب عليك غلط.'))
    if (res.verdict === 'strict') fb.append(h('p.muted', 'نقلتك ', bdi(res.played), ' سليمة شطرنجياً، بس هون المطلوب نقلة المنهج بالضبط (وضع حفظ).'))
    if (res.verdict === 'bad' && r.fell) {
      const rep = spec.trap?.replies?.[0]
      fb.append(h('p', 'هاي بالذات النقلة يلي بتوقّعك بالفخ', spec.trap?.name ? ' «' + spec.trap.name + '»' : '', rep ? [' — الخصم بيردّ ', bdi(rep.s)] : null, '.'))
    } else if (res.verdict === 'bad' && r.decoy) {
      const d = spec.trap.avoided.decoy
      fb.append(h('p', 'هي النقلة المغرية: بتخسر تقريباً ', h('b', (d.loss / 100).toFixed(1) + ' بيدق'), d.refute?.length ? [' والخصم بيردّ ', bdi(d.refute.slice(0, 3).join(' '))] : null, '. هون ما في فخ.'))
    } else if (res.verdict === 'bad' && r.m?.l != null) {
      fb.append(h('p', 'نقلتك ', bdi(res.played), ' بتخسر تقريباً ', h('b', (r.m.l / 100).toFixed(1) + ' بيدق'), ' حسب المحرك.'))
    } else if (res.verdict === 'bad' && spec.mc && r.loss != null) {
      fb.append(h('p', 'اخترت ', bdi(res.played), ' — أضعف من الأفضل بحوالي ', h('b', (r.loss / 100).toFixed(1) + ' بيدق'), '.'))
    }
    if (res.unknown) fb.append(h('p.muted', 'ما عنا تحليل جاهز لهالنقلة، فاعتبرناها خارج المنهج.'))
    if (info?.due) fb.append(h('p.hm-next-due', icon('calendar'), 'المراجعة الجاية: ', h('b', dueText(info.due))))
    if (res.ok && info?.level != null && info.levelName) fb.append(h('p.small.muted', 'مستوى الإتقان: ', info.levelName))
    if (spec.plan?.length && spec.type === 'end') fb.append(h('ul.plan', spec.plan.slice(0, 3).map(t => h('li', t))))
    live.replaceChildren(fb)
    // coach explanation for positions (practice only)
    if (spec.type === 'pos' && spec.coachCtx && coach?.explain) {
      try {
        const ex = await coach.explain(spec.coachCtx())
        if (!gone && ex) {
          const secs = [['why', 'ليش هي النقلة؟'], ['trap', 'وين الفخ؟'], ['careful', 'انتبه'], ['alt', 'لو لعبت غيرها']].filter(([k]) => ex[k])
          for (const [k, t] of secs.slice(0, 3)) fb.append(h('section.hm-coach', h('h5', t), h('p', rich(ex[k]))))
        }
      } catch { /* optional */ }
    }
    const next = h('div.hm-fb-act',
      h('button.btn.primary.hm-next', { type: 'button', onclick: () => { if (!gone) resolve(res) } }, icon('left'), o.nextLabel || 'التالي'),
      spec.study ? h('a.btn', { href: spec.study }, icon('book'), 'ادرسها') : null)
    live.append(next)
    next.firstChild.focus({ preventScroll: false })
  }

  return {
    done,
    destroy () {
      gone = true
      for (const t of timers) clearTimeout(t)
      timers.clear()
      if (tick) clearInterval(tick)
      try { board.destroy() } catch { /* ignore */ }
      host.replaceChildren()
    }
  }
}

export { evalFor, statsFor, chip, num }

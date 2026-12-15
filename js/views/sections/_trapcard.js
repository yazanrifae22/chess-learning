// Shared helpers + the trap card used by the encyclopedia (#/traps) and the course tabs B/C/D.
// Namespace: tr-. Everything here is computed from data/traps.json; a missing value is shown as «غير معروف».
import { Chess } from '../../../vendor/chess.js'
import { h, icon, chip, bdi, num, optional } from '../../core/ui.js'
import { ensureSprite } from '../../core/pieces.js'
import { manifest, traps as loadTraps } from '../../core/data.js'

const opt = p => optional(new URL(p, import.meta.url).href)

/** Load css/traps.css once (idempotent). */
export function loadCss () {
  const href = new URL('../../../css/traps.css', import.meta.url).href
  if (![...document.querySelectorAll('link[data-css]')].some(l => l.dataset.css === href)) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'; link.href = href; link.dataset.css = href
    document.head.append(link)
  }
}

// ---- vocabulary -----------------------------------------------------------------------------------------
export const KIND_AR = { trap: 'فخ', mistake: 'غلطة خصم', counter: 'فخ مضاد' }
export const KIND_ICON = { trap: 'trap', mistake: 'bolt', counter: 'shield' }
export const STATUS_AR = { verified: 'موثّق بالمحرك', weak: 'غلطة صغيرة', refuted: 'مدحوض — للتوعية بس', unverified: 'غير موثّق بعد' }
export const STATUS_K = { verified: 'ok', weak: 'warn', refuted: 'opp', unverified: 'muted' }
export const STATUS_ICON = { verified: 'check', weak: 'warn', refuted: 'x', unverified: 'info' }
export const TIERS = {
  S: { word: 'ممتاز', rule: 'التحضير سليم (التقييم قبل الغلطة −0.3 أو أحسن)، الربح كبير، والغلطة انقاسَت بـ 5٪ أو أكتر من مباريات 1000–1999 (عيّنة 200 مباراة أو أكتر).' },
  A: { word: 'قوي', rule: 'التحضير معقول (التقييم قبل الغلطة أحسن من −0.7) والغلطة انقاسَت بـ 2٪ أو أكتر من المباريات (عيّنة 100 أو أكتر).' },
  B: { word: 'مقبول', rule: 'المحرك أكّد الفخ، بس تكراره غير معروف أو أقل من 2٪.' },
  C: { word: 'مخاطرة', rule: 'التحضير فيه مخاطرة (التقييم قبل الغلطة −0.7 أو أسوأ) أو نقلات التحضير بتخسر أكتر من 1.0 بيدق.' },
  R: { word: 'مرفوض', rule: 'التحضير بيخسر مع لعب صحيح (−1.5 أو أسوأ) أو المحرك ما أكّد الغلطة.' }
}
export const NO_TIER = { word: 'بدون تصنيف', rule: 'التصنيف (S/A/B/C/R) للفخاخ وغلطات الخصم الموثّقة بس؛ الفخاخ المضادة والغلطات الصغيرة ما إلها تصنيف.' }
export const SIZE_AR = { mate: 'ربح', winning: 'ربح', clear: 'أفضلية', edge: 'أفضلية', none: 'بدون أفضلية واضحة' }
export const SIZE_RANK = { mate: 5, winning: 4, clear: 3, edge: 2, none: 1 }
export const STAR_LABELS = [['effect', 'التأثير'], ['freq', 'التكرار'], ['safety', 'الأمان'], ['difficulty', 'الصعوبة'], ['confidence', 'الثقة']]
export const COLOR_AR = { w: 'الأبيض', b: 'الأسود' }
export const EMPTY_AR = 'ما لقينا فخاخ موثّقة لهالافتتاح بهالنسخة'

// ---- data access ----------------------------------------------------------------------------------------
let ctxP = null
/** {T (traps.json), M (manifest), band, order: Map(slug->order), idx: Map(id->position in file)} */
export function context () {
  if (!ctxP) {
    ctxP = (async () => {
      const [T, M, st] = await Promise.all([loadTraps(), manifest(), opt('../../core/store.js')])
      let band = 1400
      try { await st?.store?.ready; band = st?.store?.settings?.band || 1400 } catch { /* default band */ }
      const order = new Map((M?.courses || []).map(c => [c.slug, c.order]))
      const names = new Map((M?.courses || []).map(c => [c.slug, c.name]))
      const idx = new Map(T.traps.map((t, i) => [t.id, i]))
      return { T, M, band, order, names, idx }
    })()
  }
  return ctxP
}
export const forgetContext = () => { ctxP = null }

/** Mastery level per trap id (0 when unknown). */
export async function levels (ids) {
  const out = new Map()
  const M = await opt('../../core/mastery.js')
  if (!M?.levelOf) return out
  await Promise.all(ids.map(async id => { try { out.set(id, await M.levelOf('trap:' + id)) } catch { /* ignore */ } }))
  return out
}
export async function levelsAr () { return (await opt('../../core/mastery.js'))?.LEVELS_AR || [] }

export const courseName = (ctx, slug) => ctx.names.get(slug) || slug
export const mechLabel = (ctx, m) => ctx.T.mechanisms?.[m] || m
export const sideOf = t => { try { return new Chess(t.trigger.fen).turn() } catch { return t.kind === 'counter' ? (t.color === 'w' ? 'b' : 'w') : t.color } }

/** Measured frequency at a band: {n, k, share} or null when the sample is below 30 games (or missing). */
export function freqAt (t, band) {
  const r = t.freq?.[String(band)]
  if (!r || r[0] < 30) return null
  return { n: r[0], k: r[1], share: r[1] / r[0], band }
}
export const hasMeasured = t => !!t.freq && Object.values(t.freq).some(r => r && r[0] >= 30)

export function sortTraps (list, ctx, how = 'score') {
  const rankSize = t => SIZE_RANK[t.size] || 0
  const sc = t => t.score?.total ?? -1
  const f = t => freqAt(t, ctx.band)?.share ?? -1
  const ord = t => (ctx.order.get(t.course) ?? 999) * 1000 + (ctx.idx.get(t.id) ?? 0)
  const cmp = {
    score: (a, b) => sc(b) - sc(a) || ord(a) - ord(b),
    freq: (a, b) => f(b) - f(a) || sc(b) - sc(a),
    reward: (a, b) => rankSize(b) - rankSize(a) || (b.vTrigger ?? -1e9) - (a.vTrigger ?? -1e9) || sc(b) - sc(a),
    order: (a, b) => ord(a) - ord(b)
  }[how] || ((a, b) => sc(b) - sc(a))
  return list.slice().sort(cmp)
}

// ---- mini board (static, lazy) --------------------------------------------------------------------------
const FILES = 'abcdefgh'
let io = null
function observer () {
  if (io || typeof IntersectionObserver === 'undefined') return io
  io = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); paint(e.target) }
  }, { rootMargin: '300px 0px' })
  return io
}
function paint (el) {
  if (el._done) return
  el._done = true
  const fen = el.dataset.fen; const o = el.dataset.o || 'w'
  const sq = (f, r) => (o === 'w' ? { x: f, y: 7 - r } : { x: 7 - f, y: r })
  const frag = document.createDocumentFragment()
  const rows = fen.split(' ')[0].split('/')
  rows.forEach((row, i) => {
    let f = 0
    for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue }
      const code = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase()
      const p = sq(f, 7 - i)
      const d = document.createElement('i')
      d.className = 'tr-pc'
      d.style.cssText = `left:${p.x * 12.5}%;top:${p.y * 12.5}%`
      d.innerHTML = `<svg viewBox="0 0 40 40"><use href="#pc-${code}"/></svg>`
      frag.append(d)
      f++
    }
  })
  const hl = el.dataset.hl ? el.dataset.hl.split(',') : []
  hl.forEach((s, k) => {
    const p = sq(FILES.indexOf(s[0]), +s[1] - 1)
    const d = document.createElement('b')
    d.className = 'tr-hl' + (k === 1 ? ' to' : '')
    d.style.cssText = `left:${p.x * 12.5}%;top:${p.y * 12.5}%`
    frag.append(d)
  })
  el.append(frag)
}
/** from/to squares of a SAN played from fen (null when illegal). */
export function moveSquares (fen, san) {
  try { const m = new Chess(fen).move(san); return m ? [m.from, m.to] : null } catch { return null }
}
/** Lightweight static board; painted when it scrolls near the viewport. */
export function miniBoard (fen, orientation, { hl = null, label = '', cls = '' } = {}) {
  ensureSprite()
  const el = h('div.tr-thumb' + (cls ? '.' + cls : ''), { role: 'img', 'aria-label': label || 'الموقف عالرقعة', dataset: { fen, o: orientation, hl: hl ? hl.join(',') : '' } })
  const ob = observer()
  if (ob) ob.observe(el); else queueMicrotask(() => paint(el))
  return el
}

// ---- small widgets --------------------------------------------------------------------------------------
export function tierBadge (t) {
  const d = t.tier && TIERS[t.tier] ? TIERS[t.tier] : NO_TIER
  return h('span', { class: 'tr-tier t-' + (t.tier || 'none'), title: d.rule },
    h('b', t.tier || '—'), h('span', d.word))
}
export function meter (label, val) {
  const known = val != null
  return h('span.tr-meter', { 'aria-label': label + ': ' + (known ? val + ' من 5' : 'غير معروف') },
    h('em', label),
    known
      ? h('span.pips', { 'aria-hidden': 'true' }, Array.from({ length: 5 }, (_, i) => h('i', { class: i < val ? 'on' : '' })), h('small', String(val)))
      : h('small.unk', 'غير معروف'))
}
export const fmtScore = t => (t.score?.total == null ? null : t.score.total)

// ---- the card -------------------------------------------------------------------------------------------
export function trapCard (t, ctx, { lv = 0, lvAr = [], showCourse = true } = {}) {
  const f = freqAt(t, ctx.band)
  const total = fmtScore(t)
  const first = t.punish[0]
  const href = '#/traps/' + t.id
  const mechs = (t.mech || []).slice(0, 3)
  const extra = (t.mech || []).length - mechs.length
  const sq = moveSquares(t.before.fen, t.mistake)
  const verb = t.kind === 'counter' ? 'تجنّب' : 'غلطة الخصم'
  const lead = t.kind === 'counter' ? 'عقابه' : 'عقابها'
  const tierLabel = t.tier ? TIERS[t.tier]?.word : NO_TIER.word
  return h('article.tr-card', { dataset: { id: t.id, kind: t.kind, status: t.status, tier: t.tier || '', course: t.course }, 'aria-label': t.name },
    miniBoard(t.trigger.fen, t.color, { hl: sq, label: 'موقف الفخ بعد الغلطة ' + t.mistake }),
    h('div.tr-cbody',
      h('div.tr-ctitle',
        h('h3', h('a.stretch', { href }, t.name)),
        t.nameEn ? h('div.en', { dir: 'ltr' }, t.nameEn) : null,
        t.named === false ? chip('اسم وصفي', 'muted tr-desc', 'info', { title: 'هالفخ ما إله اسم معروف بالمراجع، الاسم وصفي' }) : null),
      h('div.tr-chips',
        showCourse ? chip(courseName(ctx, t.course) + ' · ' + (t.color === 'w' ? 'أبيض' : 'أسود'), 'side-' + t.color) : null,
        chip(KIND_AR[t.kind] || t.kind, 'tr-kind k-' + t.kind, KIND_ICON[t.kind]),
        tierBadge(t),
        chip(STATUS_AR[t.status] || t.status, STATUS_K[t.status] || 'muted', STATUS_ICON[t.status]),
        t.size && t.size !== 'none' ? chip(SIZE_AR[t.size], 'purple') : null,
        lv > 0 ? chip(lvAr[lv] || String(lv), 'lvl' + lv, 'medal', { title: 'مستوى الإتقان' }) : null),
      mechs.length ? h('div.tr-mechs', mechs.map(m => h('span.tr-mech', mechLabel(ctx, m))), extra > 0 ? h('span.tr-mech.more', '+' + extra) : null) : null,
      h('div.tr-line', h('span.lbl', verb), h('span.tr-san.bad', bdi(t.mistake)), h('span.arr', { 'aria-hidden': 'true' }, icon('left')), h('span.lbl', lead), h('span.tr-san.good', bdi(first || '—')), t.punish.length > 1 ? h('small.muted', '+' + (t.punish.length - 1)) : null),
      h('div.tr-meters', STAR_LABELS.map(([k, l]) => meter(l, t.stars?.[k] ?? null))),
      h('div.tr-foot',
        h('div.tr-score', { title: 'مؤشّر ترتيب مو احتمال ربح' }, h('span', 'مؤشّر الفرصة'), h('b', total == null ? 'غير معروف' : num(total)),
          total == null ? null : h('span.bar', h('i', { style: { width: total + '%' } }))),
        h('div.tr-freq', f ? [h('span', 'عند ' + ctx.band + ': '), h('b', num(f.k) + ' من ' + num(f.n))] : h('span.muted', 'التكرار غير معروف'))),
      h('span.sr-only', tierLabel)))
}

/** Render the cards of one course for a course tab (kind = trap|mistake|counter). */
export async function renderCourseKind (box, course, kind) {
  loadCss()
  const ctx = await context()
  const list = sortTraps(ctx.T.traps.filter(t => t.course === course.slug && t.kind === kind), ctx, 'score')
  box.replaceChildren()
  if (!list.length) {
    box.append(h('div.tr-empty', icon('trap'), h('p', EMPTY_AR), h('a.btn.sm', { href: '#/traps' }, icon('book'), 'تصفّح موسوعة الفخاخ')))
    return
  }
  const [lv, lvAr] = await Promise.all([levels(list.map(t => t.id)), levelsAr()])
  box.append(h('div.tr-sec',
    h('div.tr-sec-head', h('b', num(list.length) + ' ' + (kind === 'trap' ? 'فخ' : kind === 'mistake' ? 'غلطة للخصم' : 'فخ مضاد')), h('span.muted', 'مرتّبة حسب مؤشّر الفرصة (ترتيب مو احتمال ربح)'),
      h('a.btn.sm', { href: '#/traps?c=' + course.slug }, icon('search'), 'افتح بالموسوعة')),
    h('div.tr-grid', list.map(t => trapCard(t, ctx, { lv: lv.get(t.id) || 0, lvAr, showCourse: false })))))
}

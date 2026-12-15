// الافتتاحيات — library (#/openings) and course page (#/openings/:slug, sections A–H).
import { manifest, course as loadCourse, lineTraps, solidLine, CLS_AR, STATUS_AR } from '../core/data.js'
import { h, icon, chip, dots, num, linesCount, movesCount, optional, clear, bdi } from '../core/ui.js'

const opt = p => optional(new URL(p, import.meta.url).href)
const mastery = () => opt('../core/mastery.js')

export const SECTIONS = [
  { id: 'lines', label: 'النظرية الأساسية', letter: 'A' },
  { id: 'traps', label: 'الفخاخ', letter: 'B' },
  { id: 'mistakes', label: 'أخطاء الخصم', letter: 'C' },
  { id: 'counter', label: 'فخاخ مضادة', letter: 'D' },
  { id: 'defenses', label: 'دفاعات قوية', letter: 'E' },
  { id: 'plans', label: 'الخطط بعد الافتتاح', letter: 'F' },
  { id: 'games', label: 'مباريات نموذجية', letter: 'G' },
  { id: 'exam', label: 'اختبار عملي', letter: 'H' }
]
const SECTION_HINT = {
  traps: 'الفخاخ يلي بتنصبها بهالافتتاح، مرتّبة حسب الفعالية.',
  mistakes: 'أشهر الغلطات يلي بيعملها الخصم بهالافتتاح وكيف تعاقبه.',
  counter: 'الفخاخ يلي ممكن الخصم ينصبها إلك وكيف تتجنّبها.',
  plans: 'شو بتعمل لما تخلص النظرية: الخطط والأفكار بعد الافتتاح.',
  games: 'مباريات حقيقية بتوضّح الأفكار.',
  exam: 'اختبار عملي على كل الافتتاح.'
}

export async function mount (el, params, query) {
  let alive = true
  if (params.slug) await coursePage(el, params.slug, query, () => alive)
  else await library(el, query)
  return () => { alive = false }
}

// ---- library ------------------------------------------------------------------------------------------
async function library (el, query) {
  const m = await manifest()
  if (!m) { el.append(h('section.empty', h('h1', 'ما قدرنا نحمّل قائمة الافتتاحيات'), h('p', 'تأكّد من الاتصال وحدّث الصفحة.'))); return }
  const M = await mastery()
  const state = { q: query.q || '', color: query.color || 'all' }
  const list = h('div.lib-groups')
  const search = h('input.input', { type: 'search', placeholder: 'دوّر على افتتاح…', value: state.q, 'aria-label': 'بحث في الافتتاحيات', oninput: e => { state.q = e.target.value; draw() } })
  const seg = h('div.seg', { role: 'radiogroup', 'aria-label': 'اللون' },
    ...[['all', 'الكل'], ['w', 'بالأبيض'], ['b', 'بالأسود']].map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(state.color === v), dataset: { v }, onclick: () => { state.color = v; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === v))); draw() } }, t)))
  const totals = m.courses.reduce((a, c) => ({ lines: a.lines + c.lines, verified: a.verified + c.verified }), { lines: 0, verified: 0 })
  el.append(h('section.lib',
    h('header.page-head',
      h('div', h('h1', 'الافتتاحيات'), h('p.sub', num(m.courses.length) + ' افتتاح · ' + linesCount(totals.lines) + ' · ' + num(totals.verified) + ' منها موثّق بالمحرك')),
      h('div.lib-tools', search, seg)),
    list))

  function draw () {
    clear(list)
    const q = state.q.trim().toLowerCase()
    const groups = [
      ['المنهج الأساسي · بالأبيض', c => c.order <= 4, 'w'],
      ['المنهج الأساسي · بالأسود', c => c.order >= 5 && c.order <= 9, 'b'],
      ['مكتبة إضافية', c => c.order >= 10, null]
    ]
    let shown = 0
    for (const [title, test, col] of groups) {
      const cs = m.courses.filter(c => test(c) && (state.color === 'all' || c.color === state.color) &&
        (!q || (c.name + ' ' + c.en + ' ' + (c.groups || []).join(' ')).toLowerCase().includes(q)))
      if (!cs.length) continue
      shown += cs.length
      list.append(h('section.lib-group', { dataset: { group: col || 'extra' } },
        h('h2.group-title', col ? h('span.side-dot.' + col, { 'aria-hidden': 'true' }) : icon('layers'), title, h('small', num(cs.length))),
        h('div.course-grid', cs.map(c => courseCard(c, M)))))
    }
    if (!shown) list.append(h('p.empty-note', 'ما في افتتاح بهالاسم.'))
  }
  draw()
}

function courseCard (c, M) {
  const prog = 0 // filled in below once mastery.courseProgress (async) resolves
  const href = '#/openings/' + c.slug
  const card = h('article.course-card', { dataset: { slug: c.slug, color: c.color } },
    h('div.cc-top',
      h('span.side-dot.' + c.color, { title: c.color === 'w' ? 'تلعب بالأبيض' : 'تلعب بالأسود' }),
      h('div.cc-name', h('h3', h('a.stretch', { href }, c.name)), h('div.en', { dir: 'ltr' }, c.en)),
      h('a.btn.sm.primary.cc-go', { href: '#/lesson/' + c.slug, 'aria-label': 'ابدأ تعلّم ' + c.name }, icon('play'), 'ابدأ')),
    h('div.cc-counts',
      h('b', linesCount(c.lines)),
      c.verified ? chip(num(c.verified) + ' موثّق بالمحرك', 'ok', 'check') : null,
      c.review ? chip(num(c.review) + ' قيد المراجعة', 'warn', 'warn') : null,
      c.unverified ? chip(num(c.unverified) + ' غير موثّق بعد', 'muted', 'info') : null),
    h('div.cc-meta',
      h('span.meta', 'السهولة', dots(c.rating?.[0] ?? 0, 5, 'السهولة')),
      h('span.meta', 'الهجوم', dots(c.rating?.[1] ?? 0, 5, 'الهجوم')),
      h('span.meta', icon('trap'), c.traps ? num(c.traps) + ' فخ' : 'الفخاخ قريباً')),
    h('div.cc-prog', h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(prog * 100), 'aria-label': 'التقدّم' }, h('i', { style: { width: (prog * 100) + '%' } })), h('small', Math.round(prog * 100) + '٪')))
  Promise.resolve().then(() => M?.courseProgressCached?.()).then(m => {
    const v = m?.[c.slug]
    const x = Math.max(0, Math.min(1, Number(v) || 0)), bar = card.querySelector('.cc-prog .bar')
    if (!bar) return
    bar.setAttribute('aria-valuenow', Math.round(x * 100)); bar.firstElementChild.style.width = (x * 100) + '%'
    card.querySelector('.cc-prog small').textContent = Math.round(x * 100) + '٪'
  }).catch(() => {})
  return card
}

// ---- course page --------------------------------------------------------------------------------------
async function coursePage (el, slug, query, alive) {
  el.append(h('div.loading', 'عم نحمّل الافتتاح…'))
  const [c, m, M] = await Promise.all([loadCourse(slug), manifest(), mastery()])
  if (!alive()) return
  clear(el)
  if (!c) {
    el.append(h('section.empty', h('h1', 'الافتتاح مو موجود'), h('a.btn.primary', { href: '#/openings' }, 'رجوع للمكتبة')))
    return
  }
  M?.courseProgress?.(slug, c)?.catch?.(() => {}) // refreshes the cached value the library cards read
  try { doneMap = (await M?.doneLines?.()) || {} } catch { doneMap = {} }
  const doneN = c.lines.filter(l => doneMap[l.id]).length
  const meta = m?.courses.find(x => x.slug === slug) || {}
  const first = c.lines.find(l => l.mandatory) || c.lines[0]
  const tab = SECTIONS.some(s => s.id === query.tab) ? query.tab : 'lines'
  const counts = { verified: 0, review: 0, unverified: 0 }
  c.lines.forEach(l => { counts[l.status] = (counts[l.status] || 0) + 1 })

  const head = h('header.course-head',
    h('nav.crumbs', { 'aria-label': 'مسار التنقّل' }, h('a', { href: '#/openings' }, 'الافتتاحيات'), icon('left'), h('span', c.name)),
    h('div.ch-main',
      h('div.ch-title',
        h('h1', c.name), h('div.en', { dir: 'ltr' }, c.en),
        h('div.ch-chips',
          chip(c.color === 'w' ? 'تلعب بالأبيض' : 'تلعب بالأسود', 'side-' + c.color),
          c.core ? chip('منهج أساسي', 'purple') : chip('مكتبة إضافية', 'muted'),
          chip(linesCount(c.lines.length), ''),
          chip('المسارات المكتملة: ' + num(doneN) + ' من ' + num(c.lines.length), (doneN ? 'ok' : 'muted') + ' done-chip', 'check', { 'data-done': String(doneN), 'data-total': String(c.lines.length) }),
          counts.verified ? chip(num(counts.verified) + ' موثّق بالمحرك', 'ok', 'check') : null,
          counts.review ? chip(num(counts.review) + ' قيد المراجعة', 'warn', 'warn') : null,
          counts.unverified ? chip(num(counts.unverified) + ' غير موثّق بعد', 'muted', 'info') : null,
          h('span.meta', 'السهولة', dots(c.rating?.[0] ?? 0, 5, 'السهولة')),
          h('span.meta', 'الهجوم', dots(c.rating?.[1] ?? 0, 5, 'الهجوم')))),
      h('div.ch-cta',
        h('a.btn.primary', { href: lessonHref(slug, first, 'learn') }, icon('book'), 'ابدأ التعلّم'),
        h('a.btn', { href: lessonHref(slug, first, 'guided') }, icon('target'), 'تدرّب'),
        h('a.btn', { href: lessonHref(slug, first, 'exam') }, icon('medal'), 'اختبار حفظ'),
        doneN ? h('a.btn.done-exam', { href: '#/exam?scope=done&slug=' + slug }, icon('medal'), 'اختبار من المكتملة') : null)),
    c.cue ? h('div.cue', icon('bulb'), h('p', c.cue)) : null,
    c.warning ? h('div.banner.warn', icon('warn'), h('p', c.warning)) : null,
    meta.unverified && !meta.verified ? h('div.banner.muted', icon('info'), h('p', 'مسارات هالافتتاح لسا ما انفحصت بالمحرك. منعرضها للتعلّم، بس ما بتدخل بالمراجعة الإجبارية لحتى تتوثّق.')) : null)

  const tabs = h('div.sec-tabs', { role: 'tablist', 'aria-label': 'أقسام الافتتاح' })
  const panel = h('div.sec-panel', { role: 'tabpanel' })
  el.append(h('section.course', head, tabs, panel))

  const show = async id => {
    tabs.querySelectorAll('[role=tab]').forEach(b => { const on = b.dataset.id === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1 })
    const url = '#/openings/' + slug + (id === 'lines' ? '' : '?tab=' + id)
    if (location.hash !== url) history.replaceState(null, '', url)
    clear(panel)
    panel.setAttribute('aria-labelledby', 'tab-' + id)
    panel.classList.remove('enter'); void panel.offsetWidth; panel.classList.add('enter')
    if (id === 'lines') return linesSection(panel, c, c.lines, M, { groupable: true })
    if (id === 'defenses') return defensesSection(panel, c, M)
    const box = h('div.sec-slot', { dataset: { section: id } })
    panel.append(box)
    const mod = await opt('./sections/' + id + '.js')
    if (mod?.renderSection) {
      try { await mod.renderSection(box, c); return } catch (e) { console.error('[naqla] section', id, e); clear(box) }
    }
    const s = SECTIONS.find(x => x.id === id)
    box.append(h('div.placeholder', h('div.ph-letter', s.letter), h('div', h('h3', s.label), h('p', SECTION_HINT[id] || ''), h('p.muted', 'قيد البناء — هالقسم رح يتعبّى قريباً.'))))
  }
  for (const s of SECTIONS) {
    tabs.append(h('button.sec-tab', {
      type: 'button', role: 'tab', id: 'tab-' + s.id, dataset: { id: s.id }, 'aria-selected': 'false', tabIndex: -1,
      onclick: () => show(s.id),
      onkeydown: e => {
        const all = [...tabs.children]; const i = all.indexOf(e.currentTarget)
        const d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0
        if (!d) return
        e.preventDefault(); const n = all[(i + d + all.length) % all.length]; n.focus(); show(n.dataset.id)
      }
    }, h('span.letter', s.letter), s.label))
  }
  await show(tab)
}

let doneMap = {}   // lineId -> {slug, at, last, clean} of the course page being shown (meta/doneLines)
export const lessonHref = (slug, l, mode = 'learn') => '#/lesson/' + slug + (l ? '/' + l.id : '') + (mode !== 'learn' ? '?mode=' + mode : '')

function defensesSection (panel, c, M) {
  const solid = []; let unknown = 0
  for (const l of c.lines) { const s = solidLine(c, l); if (s === true) solid.push(l); else if (s === null) unknown++ }
  panel.append(h('div.sec-intro', icon('shield'),
    h('p', 'مسارات الخصم فيها بيلعب منيح: كل نقلاته «أفضل نقلة» أو «جيدة» حسب المحرك، وما في غلطة تعاقبه عليها. هون لازم تعرف خطتك مو فخ سريع.'),
    unknown ? h('p.muted', num(unknown) + ' مسار ما انحلّلت كل نقلات الخصم فيه بعد، فما حسبناه هون.') : null))
  if (!solid.length) { panel.append(h('p.empty-note', 'ما في مسارات مثبتة كدفاع قوي لهالافتتاح بعد.')); return }
  linesSection(panel, c, solid, M, { groupable: true })
}

/** Section A list (also reused by E): searchable, groupable, filterable list of lines. */
export function linesSection (panel, c, lines, M, { groupable = true } = {}) {
  const st = { q: '', group: groupable && lines.some(l => l.group) ? 'group' : 'none', status: 'all' }
  const out = h('div.line-groups')
  const statusSeg = h('div.seg.sm', { role: 'radiogroup', 'aria-label': 'الحالة' },
    ...[['all', 'الكل'], ['verified', 'موثّق'], ['review', 'مراجعة'], ['unverified', 'غير موثّق']].map(([v, t]) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(st.status === v), dataset: { v }, onclick: () => { st.status = v; statusSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === v))); draw() } }, t)))
  const groupSel = h('select.select', { 'aria-label': 'التجميع', onchange: e => { st.group = e.target.value; draw() } },
    h('option', { value: 'group', selected: st.group === 'group' }, 'جمّع حسب العائلة'),
    h('option', { value: 'status' }, 'جمّع حسب الحالة'),
    h('option', { value: 'cls' }, 'جمّع حسب النوع'),
    h('option', { value: 'none', selected: st.group === 'none' }, 'بدون تجميع'))
  panel.append(h('div.list-tools',
    h('div.search', icon('search'), h('input.input', { type: 'search', placeholder: 'دوّر باسم المسار أو بنقلة (مثلاً Nxd5)…', 'aria-label': 'بحث في المسارات', oninput: e => { st.q = e.target.value; draw() } })),
    statusSeg, groupSel), out)

  function draw () {
    clear(out)
    const q = st.q.trim().toLowerCase()
    const shown = lines.filter(l => (st.status === 'all' || l.status === st.status) &&
      (!q || (l.name + ' ' + (l.group || '') + ' ' + l.moves.join(' ')).toLowerCase().includes(q)))
    const keyOf = l => st.group === 'group' ? (l.group || 'بدون عائلة') : st.group === 'status' ? STATUS_AR[l.status] : st.group === 'cls' ? (CLS_AR[l.cls] || l.cls) : ''
    const groups = new Map()
    for (const l of shown) { const k = keyOf(l); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(l) }
    for (const [k, ls] of groups) {
      const box = h('div.line-group')
      if (k) box.append(h('h3.lg-title', k, h('small', num(ls.length))))
      box.append(h('ol.line-list', ls.map(l => lineRow(c, l, M))))
      out.append(box)
    }
    if (!shown.length) out.append(h('p.empty-note', 'ما في مسارات بتطابق البحث.'))
  }
  draw()
}

function lineRow (c, l, M) {
  const lvChip = chip('جديد', 'lvl0', null, { title: 'مستوى الإتقان' })
  masteryInto(lvChip, M, l, c.color)
  const traps = lineTraps(c, l)
  const statusK = { verified: 'ok', review: 'warn', unverified: 'muted' }[l.status] || 'muted'
  const preview = l.moves.slice(0, 10).map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m).join(' ') + (l.moves.length > 10 ? ' …' : '')
  return h('li.line-row', { dataset: { id: l.id, status: l.status } },
    h('div.lr-main',
      h('a.lr-name.stretch', { href: lessonHref(c.slug, l, 'learn') }, l.name),
      h('div.lr-moves', bdi(preview))),
    h('div.lr-chips',
      chip(STATUS_AR[l.status] || l.status, statusK, l.status === 'verified' ? 'check' : l.status === 'review' ? 'warn' : 'info'),
      doneMap[l.id] ? chip('✓ مكتمل', 'ok', null, { title: 'لعبته باختبار حفظ بلا ولا غلطة' }) : null,
      lvChip,
      l.cls ? chip(CLS_AR[l.cls] || l.cls, 'cls') : null,
      l.opp?.length ? chip('فيه غلطة للخصم', 'opp', 'bolt') : null,
      traps.any ? chip('فيه فخ', 'trap', 'trap') : null,
      chip(movesCount(l.moves.length), 'muted')),
    h('div.lr-act',
      h('a.btn.sm', { href: lessonHref(c.slug, l, 'guided'), 'aria-label': 'تدرّب على ' + l.name }, icon('target'), h('span', 'تدرّب')),
      h('a.btn.sm', { href: lessonHref(c.slug, l, 'exam'), 'aria-label': 'اختبار حفظ ' + l.name }, icon('medal'), h('span', 'اختبار'))))
}

function safeNum (fn) { try { const v = fn(); return typeof v === 'number' ? v : 0 } catch { return 0 } }
function masteryInto (el, M, line, color) {
  if (!M?.lineMastery) return
  Promise.resolve().then(() => M.lineMastery(line, color)).then(lm => {
    if (!lm || lm.level == null) return
    el.textContent = M.LEVELS_AR?.[lm.level] ?? String(lm.level)
    el.className = 'chip lvl' + lm.level + (lm.due ? ' due' : '')
  }).catch(() => {})
}

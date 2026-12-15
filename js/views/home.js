// #/ — الرئيسية: personalised dashboard. Every number comes from the store or the data files; nothing is invented.
import { manifest, course as loadCourse, stats as loadStats, traps as loadTraps, lineTraps } from '../core/data.js'
import { h, icon, chip, num, pct, plural, clear, sheet, bdi, toast } from '../core/ui.js'
import { store } from '../core/store.js'
import * as M from '../core/mastery.js'
import { coverage, MIN_GAMES } from '../core/opponent.js'
import { frac, loadCss, endSpecFrom, agoText } from './_exercise.js'

export const PRESETS = [10, 20, 30, 45, 60, 90, 120, 180]
export const BANDS = [[1000, '1000–1199'], [1200, '1200–1399'], [1400, '1400–1599'], [1600, '1600–1799'], [1800, '1800–1999'], [2000, '2000+']]
const DEFAULTS = { w: ['fried-liver', 'vienna-gambit'], b: ['caro-kann', 'slav'] }
const BLOCK_ICON = { due: 'calendar', new: 'trap', recognition: 'eye', defense: 'shield', continue: 'swords' }
const MODE_AR = { review: 'مراجعة', mixed: 'اختبار شامل', guided: 'تدريب موجّه', learn: 'تعلّم', exam: 'اختبار حفظ', hunter: 'صيّاد الفخاخ', punish: 'عاقب الغلطة', escape: 'اهرب من الفخ', radar: 'رادار' }
const SKILL_ROUTE = { recall: '#/review', recognition: '#/train/hunter', execution: '#/train/punish', defense: '#/train/escape', strategy: '#/train/continue', conversion: '#/train/continue' }
const SIZE_AR = { mate: 'ربح', winning: 'ربح', clear: 'أفضلية', edge: 'أفضلية' }

// ---------------------------------------------------------------------------------------------- pure helpers (importable in Node)
/** Merge several courses of one colour into one pseudo-course: a reply is covered when ANY selected course answers it. */
export function mergeCourses (courses) {
  const pos = {}
  for (const c of courses) {
    for (const [id, node] of Object.entries(c.pos || {})) {
      const cur = pos[id]
      if (!cur) { pos[id] = { f: node.f, m: node.m ? { ...node.m } : undefined }; continue }
      if (node.m) {
        cur.m ||= {}
        for (const [san, v] of Object.entries(node.m)) { const o = cur.m[san]; if (!o || (o.x && !v.x)) cur.m[san] = v }
      }
    }
  }
  return { color: courses[0].color, pos }
}
/** Coverage over the UNION of the selected courses (all of the same colour) at one rating band. */
export function unionCoverage (courses, statsList, band) {
  if (!courses.length) return null
  const st = {}
  for (const s of [...statsList].reverse()) if (s) Object.assign(st, s)
  return coverage(mergeCourses(courses), st, band)
}
/** "1.e4 e5 2.Nf3" — the moves leading to a position, from any selected course. */
export function pathTo (courses, posId) {
  for (const c of courses) {
    const t = c.linesThrough?.(posId)?.[0]
    if (t) return t.line.moves.slice(0, t.ply).map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m).join(' ')
  }
  return null
}
export const bandKey = band => String(band)
/** Measured frequency of a trap at a band: {k, n, rate} or null when fewer than MIN_GAMES games. */
export function trapFreq (t, band) {
  const f = t.freq?.[bandKey(band)]
  if (!f || f[0] < MIN_GAMES) return null
  return { n: f[0], k: f[1], rate: f[0] ? f[1] / f[0] : 0 }
}

// ---------------------------------------------------------------------------------------------- view
export async function mount (el) {
  loadCss('home.css')
  const H = new Home(el)
  await H.render()
  window.addEventListener('naqla:migrated', H.onMig)
  return () => H.destroy()
}

class Home {
  constructor (el) { this.el = el; this.dead = false; this.onMig = () => this.render() }
  destroy () { this.dead = true; window.removeEventListener('naqla:migrated', this.onMig) }
  prefer () { const r = store.settings.repertoire || {}; return [...(r.w || []), ...(r.b || [])] }

  async render () {
    if (!this.root) this.el.append(h('div.loading', 'عم نجهّز رئيسيتك…'))
    await store.ready
    const [m, T] = await Promise.all([manifest(), loadTraps()])
    if (this.dead) return
    this.m = m; this.T = T
    this.items = await store.all('item')
    const S = store.settings; this.S = S
    const rep = S.repertoire || { w: [], b: [] }
    const repSlugs = [...(rep.w || []), ...(rep.b || [])].filter(s => m?.courses?.some(c => c.slug === s))
    this.repSlugs = repSlugs
    const root = h('section.hm-home')
    this.root = root
    clear(this.el); this.el.append(root)
    if (!m) { root.append(h('section.empty', h('h1', 'ما قدرنا نحمّل البيانات'), h('p', 'تأكّد من الاتصال وحدّث الصفحة.'))); return }

    const needs = !repSlugs.length
    const head = h('header.hm-head',
      h('div', h('h1', 'نقلة — رئيستك'), h('p.sub', needs ? 'جهّز ريبرتوارك أول، وبعدين بنبني إلك جلسة اليوم.' : 'جلسة اليوم، فخاخك، وتغطية ريبرتوارك — كلها من تدريبك الفعلي.')),
      needs ? null : h('button.btn.sm.hm-settings', { type: 'button', onclick: () => this.openSettings() }, icon('list'), 'إعدادات الريبرتوار'))
    root.append(head)
    if (needs) root.append(await this.onboarding())
    root.append(this.kpis(await M.week()))
    const main = h('div.hm-main'); const side = h('div.hm-side')
    root.append(h('div.hm-cols', main, side))
    const cont = await this.continueCard()
    // courses of the repertoire (needed by the starter plan, traps and coverage)
    const courses = (await Promise.all(repSlugs.map(s => loadCourse(s)))).filter(Boolean)
    this.courses = courses
    if (this.dead) return
    main.append(await this.sessionCard(courses), cont, this.trapsCards(repSlugs))
    side.append(this.coverageCard(courses, repSlugs), await this.skillsCard())
    this.root.dataset.ready = '1'
  }

  // ---- onboarding / settings
  async onboarding () {
    const box = h('section.hm-card.hm-onb', { id: 'onboarding' })
    box.append(h('h2', icon('star'), 'ابدأ من هون — 3 خطوات'), await this.settingsForm({ first: true, onSave: () => this.render() }))
    return box
  }
  async openSettings () {
    sheet('إعدادات التدريب', async body => { body.append(await this.settingsForm({ first: false, onSave: () => { document.querySelector('dialog.dlg[open]')?.close(); this.render() } })) })
  }

  async settingsForm ({ first, onSave }) {
    const S = store.settings; const m = this.m
    const rep = S.repertoire || { w: [], b: [] }
    const has = s => m.courses.some(c => c.slug === s)
    const st = {
      band: S.band || 1400, minutes: S.minutes || 30,
      w: new Set(first || !(rep.w.length + rep.b.length) ? DEFAULTS.w.filter(has) : rep.w),
      b: new Set(first || !(rep.w.length + rep.b.length) ? DEFAULTS.b.filter(has) : rep.b)
    }
    const main = { w: m.courses.filter(c => c.color === 'w' && c.order <= 4), b: m.courses.filter(c => c.color === 'b' && c.order >= 5 && c.order <= 9) }
    const extra = m.courses.filter(c => c.order >= 10)
    // which first move does each Black course answer? (from its own lines — nothing assumed)
    const vs = {}
    main.b.forEach(c => { vs[c.slug] = c.first?.[0] || null }) // manifest.first = first move(s) of the course's own lines; no course file is loaded here
    const form = h('form.hm-form', { onsubmit: e => e.preventDefault() })
    const bandSeg = h('div.hm-bands', { role: 'radiogroup', 'aria-label': 'مستواك التقريبي' })
    const drawBands = () => { clear(bandSeg); BANDS.forEach(([v, t]) => bandSeg.append(h('button.hm-band', { type: 'button', role: 'radio', 'aria-checked': String(st.band === v), dataset: { band: v }, onclick: () => { st.band = v; drawBands() } }, h('bdi', { dir: 'ltr' }, t)))) }
    drawBands()
    const course = (c, k) => h('label.hm-chk', h('input', { type: 'checkbox', checked: st[k].has(c.slug), dataset: { slug: c.slug }, onchange: e => { e.target.checked ? st[k].add(c.slug) : st[k].delete(c.slug) } }),
      h('span', c.name), h('small', num(c.verified) + ' موثّق' + (c.traps ? ' · ' + num(c.traps) + ' فخ' : '')))
    const group = (title, list, k) => list.length ? h('div.hm-grp', h('h4', title), h('div.hm-chks', list.map(c => course(c, k)))) : null
    const e4 = main.b.filter(c => vs[c.slug] === 'e4'); const d4 = main.b.filter(c => vs[c.slug] === 'd4'); const oth = main.b.filter(c => vs[c.slug] !== 'e4' && vs[c.slug] !== 'd4')
    const minSeg = h('div.hm-mins', { role: 'radiogroup', 'aria-label': 'دقايق التدريب اليومي' })
    const drawMins = () => { clear(minSeg); PRESETS.forEach(v => minSeg.append(h('button.hm-min', { type: 'button', role: 'radio', 'aria-checked': String(st.minutes === v), dataset: { min: v }, onclick: () => { st.minutes = v; drawMins() } }, String(v)))) }
    drawMins()
    form.append(
      h('div.hm-step', h('h3', h('span.hm-n', '1'), 'مستواك التقريبي'), bandSeg,
        h('p.small.muted', 'مستواك التقريبي — إنت بتختاره، نحنا ما منخمّن تصنيفك. بيحدّد بس أي إحصائيات لاعبين منعرضلك.')),
      h('div.hm-step', h('h3', h('span.hm-n', '2'), 'ريبرتوارك'),
        group('بالأبيض', main.w, 'w'), group('بالأسود — ضد 1.e4', e4, 'b'), group('بالأسود — ضد 1.d4', d4, 'b'), group('بالأسود — تانية', oth, 'b'),
        h('details.hm-more', h('summary', 'مكتبة إضافية (' + num(extra.length) + ')'), h('div.hm-chks', extra.map(c => course(c, c.color))))),
      h('div.hm-step', h('h3', h('span.hm-n', '3'), 'دقايق التدريب باليوم'), minSeg),
      h('div.fb-act', h('button.btn.primary.hm-save', { type: 'button', onclick: async () => {
        if (!st.w.size && !st.b.size) return toast('اختار افتتاح واحد على الأقل', 'bad')
        await store.saveSettings({ band: st.band, minutes: st.minutes, repertoire: { w: [...st.w], b: [...st.b] }, onboarded: true })
        toast('انحفظت إعداداتك', 'ok'); onSave()
      } }, icon('check'), first ? 'ابدأ' : 'احفظ')))
    return form
  }

  // ---- KPIs
  kpis (week) {
    const items = this.items; const now = new Date()
    const due = items.filter(i => i.due && +new Date(i.due) <= +now).length
    const learned = items.filter(i => (i.level || 0) >= 3).length
    const seen = items.filter(i => i.id.startsWith('trap:') && (i.level || 0) >= 1).length
    const exec = items.filter(i => i.id.startsWith('trap:') && (i.level || 0) >= 5).length
    const active = week.filter(d => (d.right || 0) + (d.wrong || 0) > 0 || d.legacy).length
    const right = week.reduce((a, d) => a + (d.right || 0), 0); const wrong = week.reduce((a, d) => a + (d.wrong || 0), 0)
    const fresh = !items.length
    const k = (id, v, label, href, zero) => h(href ? 'a.kpi' : 'div.kpi', { dataset: { kpi: id }, href }, h('b', fresh && zero ? 'لسا ما بلّشت' : v), h('small', label))
    return h('div.hm-kpis', { dataset: { fresh: fresh ? '1' : '0' } },
      k('due', num(due), 'مستحق اليوم', '#/review', false),
      k('learned', num(learned), 'عنصر متعلَّم', null, true),
      k('traps', frac(seen, exec), 'فخاخ شفتها / نفّذتها', null, true),
      k('days', num(active) + ' من 7', 'أيام نشاط هالأسبوع', '#/progress', true),
      k('acc', right + wrong ? pct(right / (right + wrong)) : '—', 'دقّة آخر 7 أيام', null, true))
  }

  // ---- today's session
  async sessionCard (courses) {
    const card = h('section.hm-card.hm-session', { dataset: { card: 'session' } })
    const traps = this.T.traps.filter(t => this.repSlugs.includes(t.course) && t.status === 'verified')
    const byItem = new Map(this.items.map(i => [i.id, i]))
    const ranked = traps.slice().sort((a, b) => (b.score?.total || 0) - (a.score?.total || 0))
    const newTrapIds = ranked.filter(t => t.kind !== 'counter' && !(byItem.get('trap:' + t.id)?.level > 0)).map(t => 'trap:' + t.id)
    const trapIds = ranked.map(t => 'trap:' + t.id)
    const endIds = []
    for (const c of courses) for (const id of Object.keys(c.ends || {})) if (endSpecFrom(null, c, id)) endIds.push('end:' + id)
    this.planCtx = { newTrapIds, trapIds, endIds }
    const body = h('div.hm-plan'); const mins = h('div.hm-mins', { role: 'radiogroup', 'aria-label': 'مدّة الجلسة' })
    let cur = store.settings.minutes || 30
    const draw = async () => {
      clear(mins)
      PRESETS.forEach(v => mins.append(h('button.hm-min', { type: 'button', role: 'radio', 'aria-checked': String(v === cur), dataset: { min: v }, onclick: async () => { cur = v; await store.saveSettings({ minutes: v }); draw() } }, String(v))))
      const plan = await M.planSession(cur, { ...this.planCtx, now: new Date() })
      this.renderPlan(body, plan, cur, courses)
    }
    card.append(h('div.hm-row', h('h2', icon('target'), 'جلسة اليوم'), h('small.muted', 'اختار مدّة الجلسة بالدقايق')), mins, body)
    await draw()
    if (this.items.length < 10) card.append(this.starter(courses))
    return card
  }

  blockLink (b, courses) {
    const rep = this.repSlugs
    const trapOf = id => this.T.traps.find(t => 'trap:' + t.id === id)
    if (b.block === 'due') return ['#/review', 'ابدأ المراجعة']
    if (b.block === 'new') { const t = trapOf(b.items[0]); return [t ? '#/train/punish?slug=' + t.course : '#/train/punish' + (rep[0] ? '?slug=' + rep[0] : ''), 'تعلّم فخاخ'] }
    if (b.block === 'recognition') return ['#/train/hunter', 'ابدأ التمييز']
    if (b.block === 'defense') return ['#/train/escape', 'ابدأ الدفاع']
    return ['#/train/continue' + (rep[0] ? '?slug=' + rep[0] : ''), 'كمّل الخطة']
  }

  renderPlan (body, plan, minutes, courses) {
    clear(body)
    const list = h('ol.hm-blocks', { dataset: { minutes, blocks: plan.length } })
    let acc = 0; let nextBreak = 45
    for (const b of plan) {
      const [href, label] = this.blockLink(b, courses)
      if (minutes >= 90 && acc >= nextBreak) { list.append(h('li.hm-break', icon('heart'), 'استراحة 5 دقايق — قوم، ميّ، وبعدين كمّل')); nextBreak += 45 }
      acc += b.minutes
      list.append(h('li.hm-block', { dataset: { block: b.block, minutes: b.minutes, count: b.items.length } },
        h('span.hm-bi', icon(BLOCK_ICON[b.block] || 'target')),
        h('div.hm-bt', h('b', b.label), h('small', b.items.length ? num(b.items.length) + ' عنصر · ' + num(b.minutes) + ' دقيقة' : num(b.minutes) + ' دقيقة · تدريب حرّ')),
        h('a.btn.sm.primary', { href }, icon('play'), label)))
    }
    body.append(list, h('p.small.muted', minutes >= 90 ? 'الجلسات الطويلة مقسّمة على أنواع تدريب مختلفة مع استراحات، لأن الحفظ بيتحسّن بالتنويع.' : 'الدقايق مقسّمة حسب يلي مستحق عندك وأضعف مهاراتك.'))
  }

  /** Honest starter plan for a new user: first trap-rich verified lines of the repertoire, straight from the data. */
  starter (courses) {
    const picks = []
    for (const c of courses) {
      const cand = []
      for (const l of c.lines) {
        if (l.status !== 'verified') continue
        const t = lineTraps(c, l)
        const ids = t.tr.filter(id => this.T.traps.some(x => x.id === id && x.status === 'verified'))
        if (ids.length) cand.push({ c, l, ids })
      }
      cand.sort((a, b) => b.ids.length - a.ids.length || a.l.moves.length - b.l.moves.length)
      picks.push(cand.slice(0, 2))
    }
    const flat = []
    for (let i = 0; i < 2; i++) for (const p of picks) if (p[i]) flat.push(p[i])
    const box = h('div.hm-starter', { dataset: { starter: '1' } }, h('h3', icon('bulb'), 'خطة البداية — مسارات فيها فخاخ'))
    if (!flat.length) { box.append(h('p.muted', 'ما لقينا مسارات موثّقة فيها فخاخ بالريبرتوار المختار. جرّب تضيف افتتاح من الإعدادات.')); return box }
    box.append(h('ul.hm-lines', flat.slice(0, 5).map(({ c, l, ids }) => {
      const t = this.T.traps.find(x => x.id === ids[0])
      return h('li', { dataset: { line: l.id } }, h('div', h('b', l.name), h('small', c.name + ' · ' + plural(ids.length, 'فخ واحد', 'فخّين', 'فخاخ', 'فخ') + (t?.name ? ' — ' + t.name : ''))),
        h('div.hm-btns', h('a.btn.sm', { href: '#/lesson/' + c.slug + '/' + l.id }, icon('book'), 'تعلّم'), h('a.btn.sm.primary', { href: '#/lesson/' + c.slug + '/' + l.id + '?mode=guided' }, icon('target'), 'تدرّب')))
    })))
    return box
  }

  // ---- continue where you left
  async continueCard () {
    const logs = await store.all('log')
    if (!logs.length) return h('section.hm-card.hm-cont', { dataset: { card: 'continue' } }, h('h2', icon('play'), 'كمّل من وين وقفت'), h('p.muted', 'لسا ما بلّشت — أول مسار بتتدرّب عليه رح يظهر هون.'))
    const last = logs.reduce((a, b) => (a.at > b.at ? a : b))
    let href = '#/review'; let what = 'مراجعة'
    const mode = last.mode || 'review'
    if (last.item.startsWith('trap:')) { href = '#/traps/' + last.item.slice(5); what = 'فخ' } else if (last.item.startsWith('pos:')) {
      const id = last.item.slice(4)
      for (const slug of this.repSlugs) {
        const c = await loadCourse(slug)
        const t = c?.linesThrough?.(id)?.[0]
        if (t) { href = '#/lesson/' + slug + '/' + t.line.id + (mode === 'guided' || mode === 'exam' ? '?mode=' + mode : ''); what = c.name; break }
      }
    }
    if (mode === 'mixed') href = '#/exam'
    return h('section.hm-card.hm-cont', { dataset: { card: 'continue' } }, h('h2', icon('play'), 'كمّل من وين وقفت'),
      h('div.hm-row', h('div', h('b', MODE_AR[mode] || mode), h('small.muted', ' · ' + what + ' · ' + agoText(last.at))), h('a.btn.primary', { href }, icon('left'), 'كمّل')))
  }

  // ---- traps
  trapsCards (repSlugs) {
    const band = store.settings.band || 1400
    const rows = this.T.traps.filter(t => repSlugs.includes(t.course) && (t.status === 'verified'))
    const rank = list => list.map(t => ({ t, f: trapFreq(t, band) })).filter(x => x.f).sort((a, b) => b.f.rate - a.f.rate)
    const attack = rank(rows.filter(t => t.kind !== 'counter')); const counter = rank(rows.filter(t => t.kind === 'counter'))
    const unknownA = rows.filter(t => t.kind !== 'counter').length - attack.length
    const unknownC = rows.filter(t => t.kind === 'counter').length - counter.length
    const row = ({ t, f }) => h('li', { dataset: { trap: t.id } },
      h('a.hm-tn', { href: '#/traps/' + t.id }, h('b', t.name), h('small', this.m.courses.find(c => c.slug === t.course)?.name || t.course)),
      h('span.hm-freq', { title: 'تكرارها عند ' + band + '+' }, h('b', pct(f.rate)), h('small', num(f.k) + ' من ' + num(f.n))),
      h('span.hm-tags', chip(SIZE_AR[t.size] || 'أفضلية', t.size === 'mate' || t.size === 'winning' ? 'ok' : 'cls'), t.coop?.length ? chip('بحاجة غلطات إضافية', 'warn') : null,
        t.score?.total != null ? chip('مؤشّر الفرصة ' + t.score.total, 'muted') : null))
    const mk = (id, title, ic, list, unknown, empty) => h('section.hm-card.hm-traps', { dataset: { card: id } }, h('h2', icon(ic), title),
      !repSlugs.length ? h('p.muted', 'اختار ريبرتوارك أول.') : list.length ? h('ol.hm-trlist', list.slice(0, 5).map(row)) : h('p.muted', empty),
      unknown > 0 && repSlugs.length ? h('p.small.muted', num(unknown) + ' فخ تكرارها غير معروف (عيّنة أقل من ' + MIN_GAMES + ' مباراة بهالمستوى).') : null)
    const frag = document.createDocumentFragment()
    frag.append(
      mk('traps-top', 'أخطر الفخاخ بريبرتوارك', 'trap', attack, unknownA, 'ما في فخ بريبرتوارك عنده عيّنة كافية بمستوى ' + band + '.'),
      mk('traps-counter', 'انتبه — فخاخ ممكن توقع فيها', 'warn', counter, unknownC, 'ما في فخ مضاد مقاس بعيّنة كافية بمستوى ' + band + '.'))
    return frag
  }

  // ---- coverage
  coverageCard (courses, repSlugs) {
    const band = store.settings.band || 1400
    const card = h('section.hm-card.hm-cov-card', { dataset: { card: 'coverage', band } },
      h('h2', icon('map'), 'تغطية الريبرتوار'),
      h('p.small.muted', 'كم من ردود الخصم الحقيقية (لاعبين بمستوى ' + band + '+) عندك جواب إلها. تقدير من عيّنة مباريات، مو ضمان.'))
    for (const color of ['w', 'b']) {
      const sel = courses.filter(c => c.color === color)
      const box = h('div.hm-cov', { dataset: { color } })
      card.append(box)
      box.append(h('h3', h('span.side-dot.' + color), color === 'w' ? 'بالأبيض' : 'بالأسود', sel.length ? h('small', sel.map(c => c.name).join(' + ')) : null))
      if (!sel.length) { box.append(h('p.muted', 'ما اخترت افتتاح بهاللون.')); continue }
      const slot = h('div.loading.sm', 'عم نحسب…'); box.append(slot)
      Promise.all(sel.map(c => loadStats(c.slug))).then(async sts => {
        await new Promise(r => setTimeout(r, 0))
        if (this.dead) return
        const cov = unionCoverage(sel, sts, band)
        slot.replaceWith(this.covBody(cov, sel, color))
      })
    }
    card.append(h('p.hm-honest', icon('info'), 'ما في افتتاح بتقدر تفرضه على الخصم — هاي التغطية بتقول شو الأرجح يلعبوه، مو شو رح يلعبوه.'))
    return card
  }

  covBody (cov, sel, color) {
    const frag = h('div.hm-covb', { dataset: { covered: cov.covered.toFixed(4), unknown: cov.unknown.toFixed(4), uncovered: cov.uncoveredTotal.toFixed(4) } })
    const p = x => Math.round(x * 100)
    frag.append(h('div.hm-stack', { role: 'img', 'aria-label': 'ضمن تحضيرك لآخر المسار ' + p(cov.covered) + '٪، بيطلع من تحضيرك ' + p(cov.uncoveredTotal) + '٪، لسا ضمن تحضيرك لما خلصت العيّنة ' + p(cov.unknown) + '٪' },
      h('i.cv', { style: { flexGrow: cov.covered } }), h('i.un', { style: { flexGrow: cov.uncoveredTotal } }), h('i.uk', { style: { flexGrow: cov.unknown } })),
    h('p.hm-legend', h('span.lg.cv', 'ضمن تحضيرك لآخر المسار ' + p(cov.covered) + '٪'), h('span.lg.uk', 'لسا ضمن تحضيرك لما خلصت العيّنة ' + p(cov.unknown) + '٪'), h('span.lg.un', 'الخصم بيطلع من تحضيرك ' + p(cov.uncoveredTotal) + '٪')))
    if (cov.inBook?.length) { // how long real opponents stay inside the preparation, move by move
      const upto = Math.min(cov.measuredDepth || 0, cov.inBook.length - 1)
      const marks = [2, 4, 6, 8, 12, 16].filter(k => k <= upto)
      if (marks.length) frag.append(h('div.hm-depth', { role: 'list', 'aria-label': 'قدّيش بتضل المباراة ضمن تحضيرك' }, marks.map(k =>
        h('div', { role: 'listitem', dataset: { ply: k, share: cov.inBook[k].toFixed(4) } }, h('b', p(cov.inBook[k]) + '٪'), h('small', 'بعد النقلة ' + num(k / 2))))))
    }
    const top = cov.uncovered.slice(0, 5)
    if (top.length) {
      frag.append(h('h4', 'أكتر ردود بتطلّعك من تحضيرك'), h('ol.hm-unc', top.map(u => {
        const path = pathTo(sel, u.posId)
        return h('li', { dataset: { pos: u.posId, san: u.san } }, h('span', path ? bdi(path) : 'موقف بالمسار', ' ← الخصم بيلعب ', bdi(u.san)),
          h('b', pct(u.share, 1)), h('a.btn.sm', { href: '#/analysis?fen=' + encodeURIComponent(u.fen) }, icon('board'), 'شوف'))
      })))
    } else frag.append(h('p.muted', 'ما في ردود غير مغطّاة معروفة بعيّنة كافية.'))
    return frag
  }

  // ---- weakest skills / patterns
  async skillsCard () {
    const sum = await M.skillSummary(); const wp = (await M.weakPatterns()).filter(x => x.attempts >= 2).slice(0, 3)
    const rows = M.SKILLS.map((k, i) => ({ k, i, s: sum[k] })).filter(x => x.s.attempts > 0).sort((a, b) => a.s.accuracy - b.s.accuracy)
    const label = t => this.T.mechanisms?.[t] || t
    return h('section.hm-card', { dataset: { card: 'skills' } }, h('h2', icon('gauge'), 'أضعف مهاراتك'),
      !rows.length ? h('p.muted', 'لسا ما بلّشت — بعد أول مراجعة رح تظهر مهاراتك هون.')
        : h('ul.hm-weak', rows.slice(0, 3).map(({ k, i, s }) => h('li', h('span', M.SKILLS_AR[i]), h('b', pct(s.accuracy)), h('small', num(s.attempts) + ' محاولة'), h('a.btn.sm', { href: SKILL_ROUTE[k] }, icon('dumbbell'), 'درّب هالمهارة')))),
      wp.length ? h('div', h('h4', 'أنماط ضعيفة'), h('ul.hm-weak', wp.map(p => h('li', h('span', label(p.tag)), h('b', pct(p.accuracy)), h('small', num(p.attempts) + ' محاولة'), h('a.btn.sm', { href: '#/train/hunter?mech=' + encodeURIComponent(p.tag) }, icon('dumbbell'), 'درّب هالنمط'))))) : null)
  }
}

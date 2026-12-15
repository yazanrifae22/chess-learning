// #/progress — تقدّمي: skills, mastery ladder, per-course table, heatmap, review load, weak patterns, data management.
import { manifest, traps as loadTraps, course as loadCourse } from '../core/data.js'
import { h, icon, chip, num, pct, clear, modal, toast, bdi } from '../core/ui.js'
import { store } from '../core/store.js'
import * as M from '../core/mastery.js'
import { frac, loadCss, agoText } from './_exercise.js'

const LEVEL_HELP = [
  'ما شفته بعد', 'شفته بالتعلّم — بس المشاهدة وحدها ما بتعطي أكتر من هيك', 'نجحت فيه مع تلميح', 'لعبته صح من الذاكرة وبدون تلميح',
  'ميّزته بموقف عشوائي مو بترتيب المسار', 'نفّذته صح بموقف عشوائي (مثلاً عاقبت الغلطة)', 'نجحت فيه بمراجعة بعد 7 أيام أو أكتر',
  'ثابت + استقرار 30 يوم أو أكتر + آخر 3 مراجعات بلا تلميح']
const SKILL_ROUTE = { recall: '#/review', recognition: '#/train/hunter', execution: '#/train/punish', defense: '#/train/escape', strategy: '#/train/continue', conversion: '#/train/continue' }

export async function mount (el) {
  loadCss('home.css')
  const P = new Progress(el)
  await P.start()
  const un = () => P.destroy()
  return un
}

class Progress {
  constructor (el) { this.el = el; this.dead = false; this.onMig = () => this.start(true) }
  destroy () { this.dead = true; window.removeEventListener('naqla:migrated', this.onMig) }

  async start (again = false) {
    if (!again) { this.el.append(h('div.loading', 'عم نجمع تقدّمك…')); window.addEventListener('naqla:migrated', this.onMig) }
    await store.ready
    const [m, T] = await Promise.all([manifest(), loadTraps()])
    this.m = m; this.T = T
    this.items = await store.all('item')
    this.days = await store.all('day')
    this.done = await M.doneLines()
    if (this.dead) return
    const root = h('section.hm-pg')
    clear(this.el); this.el.append(root)
    this.root = root
    const n = this.items.length
    root.append(h('header.page-head', h('div', h('h1', 'تقدّمي'), h('p.sub', n ? num(n) + ' عنصر بتتعلّمه — كل الأرقام من نشاطك الفعلي.' : 'لسا ما بلّشت — بعد أول مراجعة أو تدريب رح تظهر أرقامك هون.'))))
    root.append(this.doneTile())
    const grid = h('div.hm-grid2')
    root.append(grid)
    grid.append(await this.skillsCard(), this.ladderCard())
    root.append(this.courseCard(), h('div.hm-grid2', this.heatCard(), this.loadCard()), await this.patternsCard(), this.legendCard(), await this.dataCard())
  }

  // ---- completed lines (meta/doneLines)
  doneTile () {
    const n = Object.keys(this.done || {}).length
    return h('div.hm-card.hm-done', { dataset: { card: 'done', n } },
      h('div.kpis', h('div.kpi.ok', h('b', num(n)), h('small', 'مسارات مكتملة'))),
      h('p.small.muted', n ? 'مسارات لعبتها باختبار حفظ بلا ولا غلطة.' : 'لسا ما في — خلّص «اختبار حفظ» لمسار بلا ولا غلطة وبينضاف لهون.'),
      n ? h('a.btn.sm', { href: '#/exam?scope=done' }, icon('medal'), 'اختبار من المكتملة') : h('a.btn.sm', { href: '#/openings' }, icon('book'), 'الافتتاحيات'))
  }

  // ---- skills
  async skillsCard () {
    const sum = await M.skillSummary()
    const any = M.SKILLS.some(k => sum[k].attempts)
    return h('div.hm-card', { dataset: { card: 'skills' } }, h('h2', icon('target'), 'المهارات الست'),
      !any ? h('p.muted', 'لسا ما بلّشت — المهارات بتنقاس من إجاباتك بالمراجعة والتدريب.') : null,
      h('ul.hm-skills', M.SKILLS.map((k, i) => {
        const s = sum[k]
        return h('li', { dataset: { skill: k } }, h('span.hm-sk-n', M.SKILLS_AR[i]),
          h('div.bar', { role: 'img', 'aria-label': s.attempts ? 'الدقّة ' + Math.round(s.accuracy * 100) + '٪' : 'لسا ما بلّشت' }, h('i', { style: { width: (s.accuracy == null ? 0 : s.accuracy * 100) + '%' } })),
          h('span.hm-sk-v', s.attempts ? pct(s.accuracy) : '—'), h('small', s.attempts ? num(s.attempts) + ' محاولة' : 'لسا ما بلّشت'))
      })))
  }

  // ---- ladder distribution
  ladderCard () {
    const counts = M.LEVELS.map(() => 0)
    for (const i of this.items) counts[Math.min(7, i.level || 0)]++
    const max = Math.max(1, ...counts)
    return h('div.hm-card', { dataset: { card: 'ladder' } }, h('h2', icon('layers'), 'سلّم الإتقان'),
      this.items.length ? null : h('p.muted', 'لسا ما في عناصر — كل شي بيبلّش من «جديد».'),
      h('ol.hm-ladder', M.LEVELS_AR.map((name, lv) => h('li', { dataset: { level: lv } },
        h('span.hm-lv-n', h('b', String(lv)), ' ', name),
        h('div.bar', h('i', { style: { width: (counts[lv] / max * 100) + '%' } })), h('span.hm-lv-c', num(counts[lv]))))))
  }

  // ---- per course
  courseCard () {
    const rep = store.settings.repertoire || {}
    const inRep = new Set([...(rep.w || []), ...(rep.b || [])])
    const tbody = h('tbody')
    const rows = new Map(); const traps = this.T.traps
    const all = this.m?.courses || []
    const showAll = h('button.btn.sm', { type: 'button', onclick: () => { card.classList.toggle('all'); showAll.textContent = card.classList.contains('all') ? 'اعرض يلي إلهم نشاط بس' : 'اعرض كل الافتتاحيات' } }, 'اعرض كل الافتتاحيات')
    const card = h('div.hm-card.hm-courses', { dataset: { card: 'courses' } }, h('div.hm-row', h('h2', icon('book'), 'حسب الافتتاح'), showAll),
      h('div.hm-scroll', h('table.hm-tbl.hm-ctbl', h('thead', h('tr', ['الافتتاح', 'مسارات موثّقة', 'مواقف متعلَّمة', 'فخاخ منفّذة', 'آخر دراسة'].map(t => h('th', { scope: 'col' }, t)))), tbody)))
    for (const c of all) {
      const tr = h('tr', { dataset: { slug: c.slug, active: inRep.has(c.slug) ? '1' : '0' } },
        h('th', { scope: 'row' }, c.name), h('td', num(c.verified)), h('td.pos', '…'), h('td.trp', '…'), h('td.last', '…'))
      rows.set(c.slug, tr); tbody.append(tr)
    }
    const byId = new Map(this.items.map(i => [i.id, i]))
    const fill = async c => {
      const co = await loadCourse(c.slug)
      if (this.dead || !co) return
      const ids = new Set()
      for (const l of co.lines) if (l.status === 'verified') for (let p = 0; p < l.moves.length; p++) if ((co.color === 'w') === (p % 2 === 0)) ids.add('pos:' + l.keys[p])
      let learned = 0; let touched = 0; let last = null
      for (const id of ids) { const it = byId.get(id); if (!it) continue; touched++; if ((it.level || 0) >= 3) learned++; if (it.last && (!last || it.last > last)) last = it.last }
      const ct = traps.filter(t => t.course === c.slug && t.status === 'verified' && t.kind !== 'counter')
      let exec = 0
      for (const t of ct) { const it = byId.get('trap:' + t.id); if (it) { touched++; if ((it.level || 0) >= 5) exec++; if (it.last && (!last || it.last > last)) last = it.last } }
      const tr = rows.get(c.slug)
      tr.querySelector('.pos').replaceChildren(ids.size ? frac(learned, ids.size) : '—')
      tr.querySelector('.trp').replaceChildren(ct.length ? frac(exec, ct.length) : '—')
      tr.querySelector('.last').textContent = last ? agoText(last) : 'ما درست'
      tr.dataset.active = (touched || inRep.has(c.slug)) ? '1' : '0'
      tr.dataset.ready = '1'
    }
    ;(async () => { for (let i = 0; i < all.length; i += 3) await Promise.all(all.slice(i, i + 3).map(fill)) })()
    return card
  }

  // ---- heatmap (8 weeks)
  heatCard () {
    const map = new Map(this.days.map(d => [d.id, d]))
    const today = new Date(); today.setHours(12, 0, 0, 0)
    const start = new Date(today); start.setDate(start.getDate() - 55)
    // align to the week start (Saturday, the usual Arabic week start)
    const off = (start.getDay() + 1) % 7; start.setDate(start.getDate() - off)
    const cells = []; let active = 0
    for (let i = 0; i < 56 + off; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i)
      if (d > today) { cells.push(h('i.hm-hc.fut')); continue }
      const rec = map.get(M.dateKey(d)); const n = rec ? (rec.right || 0) + (rec.wrong || 0) + (rec.legacy ? (rec.legacyLines || 0) : 0) : 0
      if (n) active++
      const lv = n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4
      cells.push(h('i.hm-hc.l' + lv, { title: M.dateKey(d) + ' — ' + (n ? num(n) + ' إجابة' : 'ما في نشاط'), 'data-n': n, role: 'img', 'aria-label': M.dateKey(d) + ' ' + n }, n ? String(n) : ''))
    }
    return h('div.hm-card', { dataset: { card: 'heat' } }, h('h2', icon('calendar'), 'آخر 8 أسابيع'),
      h('div.hm-heat', { dir: 'ltr' }, cells),
      h('p.small.muted', active ? num(active) + ' يوم نشط. الرقم داخل المربع = عدد الإجابات (أو المسارات القديمة).' : 'لسا ما في أيام نشاط مسجّلة.'))
  }

  // ---- upcoming load (14 days)
  loadCard () {
    const now = new Date(); const k0 = new Date(now); k0.setHours(0, 0, 0, 0)
    const counts = Array(14).fill(0)
    for (const i of this.items) {
      if (!i.due) continue
      const d = Math.floor((new Date(i.due).setHours(0, 0, 0, 0) - k0) / 86400000)
      counts[Math.max(0, Math.min(13, d))]++
    }
    const max = Math.max(1, ...counts)
    const total = counts.reduce((a, b) => a + b, 0)
    return h('div.hm-card', { dataset: { card: 'load' } }, h('h2', icon('gauge'), 'حمل المراجعات — 14 يوم'),
      total ? null : h('p.muted', 'ما في مراجعات مجدولة بعد.'),
      h('div.hm-load', { dir: 'rtl' }, counts.map((n, i) => {
        const d = new Date(k0); d.setDate(d.getDate() + i)
        return h('div.hm-ld', { title: M.dateKey(d) + ': ' + n, dataset: { n } }, h('b', String(n)), h('i', { style: { height: Math.max(3, n / max * 100) + '%' } }), h('small', i === 0 ? 'اليوم' : String(d.getDate())))
      })),
      h('p.small.muted', 'اليوم = المستحق الآن + المتأخّر. المجموع المجدول: ' + num(total) + ' عنصر.'))
  }

  // ---- weak patterns
  async patternsCard () {
    const wp = (await M.weakPatterns()).filter(x => x.attempts >= 1).slice(0, 6)
    const label = t => this.T.mechanisms?.[t] || t
    return h('div.hm-card', { dataset: { card: 'patterns' } }, h('h2', icon('warn'), 'أضعف الأنماط'),
      wp.length ? h('ul.hm-patterns', wp.map(p => h('li', h('span', label(p.tag)), h('b', pct(p.accuracy)), h('small', num(p.attempts) + ' محاولة'),
        h('a.btn.sm', { href: '#/train/hunter?mech=' + encodeURIComponent(p.tag) }, icon('dumbbell'), 'درّب هالنمط'))))
        : h('p.muted', 'لسا ما في أنماط مقاسة — بتظهر بعد ما تحلّ فخاخ.'))
  }

  legendCard () {
    return h('div.hm-card', { dataset: { card: 'legend' } }, h('h2', icon('info'), 'شو معنى المستويات الثمانية؟'),
      h('ol.hm-levels', M.LEVELS_AR.map((n, i) => h('li', h('b', n), ' — ', LEVEL_HELP[i]))),
      h('p.hm-quote', 'ما في شي بيصير متقَن بكبسة — لازم تنجح بمراجعة بعد أسبوع.'))
  }

  // ---- data management
  async dataCard () {
    const backend = store.backend
    const BE = { indexedDB: 'IndexedDB (تخزين المتصفّح)', localStorage: 'localStorage (احتياطي)', memory: 'ذاكرة مؤقتة — التقدّم ما رح ينحفظ بعد إغلاق الصفحة' }
    let backup = null; let legacyKeys = []
    try { backup = JSON.parse(localStorage.getItem('naqla.legacy-backup') || 'null'); legacyKeys = ['naqla.v1', 'fried46-v1'].filter(k => localStorage.getItem(k) != null) } catch { /* private mode */ }
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: e => this.importFile(e.target.files[0], e.target) })
    return h('div.hm-card', { dataset: { card: 'data' } }, h('h2', icon('shield'), 'بياناتي'),
      h('ul.hm-meta',
        h('li', 'مكان الحفظ: ', h('b', { 'data-backend': backend }, BE[backend] || String(backend))),
        h('li', 'نسخة التقدّم القديم: ', backup ? h('b', { 'data-legacy-backup': '1' }, 'موجودة (' + new Date(backup.at).toLocaleDateString('ar', { numberingSystem: 'latn' }) + ')') : h('b', { 'data-legacy-backup': '0' }, 'ما في تقدّم قديم'),
          legacyKeys.length ? ' — المفاتيح القديمة ما انمسحت.' : ''),
        h('li', 'عناصر محفوظة: ', h('b', num(this.items.length)), ' · أيام: ', h('b', num(this.days.length)))),
      h('div.fb-act',
        h('button.btn.primary.hm-export', { type: 'button', onclick: () => this.exportJson() }, icon('down'), 'نزّل تقدّمي (JSON)'),
        h('button.btn.hm-import', { type: 'button', onclick: () => file.click() }, icon('up'), 'استورد من ملف'),
        h('button.btn.hm-reset', { type: 'button', onclick: () => this.resetAll() }, icon('x'), 'صفّر التقدّم'), file),
      h('p.small.muted', 'الاستيراد بيستبدل تقدّمك الحالي. التصفير بيمسح المراجعات والسجلّ والمسارات المكتملة بس — إعداداتك والنسخة الاحتياطية القديمة بيضلّوا.'))
  }

  async exportJson () {
    const data = await store.exportAll()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = h('a', { href: URL.createObjectURL(blob), download: 'naqla-progress-' + M.dateKey(new Date()) + '.json' })
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    toast('نزّلنا ملف تقدّمك', 'ok')
  }

  async importFile (f, input) {
    if (!f) return
    let obj
    try { obj = JSON.parse(await f.text()) } catch { input.value = ''; return toast('الملف مو JSON صالح', 'bad') }
    if (!obj || obj.app !== 'naqla' || obj.format !== 1 || typeof obj.data !== 'object' || obj.data == null) { input.value = ''; return toast('هاد مو ملف تقدّم من نقلة (النسخة غير مدعومة)', 'bad', 3200) }
    const n = k => Object.keys(obj.data[k] || {}).length
    const m = modal('استيراد التقدّم', (body, close) => {
      body.append(h('p', 'رح نستبدل تقدّمك الحالي (', h('b', num(this.items.length)), ' عنصر) بتقدّم الملف (', h('b', num(n('item'))), ' عنصر، ', h('b', num(n('day'))), ' يوم).'),
        h('p.muted', 'تاريخ الملف: ' + (obj.at ? new Date(obj.at).toLocaleString('ar', { numberingSystem: 'latn' }) : 'غير معروف')),
        h('div.fb-act', h('button.btn.primary.hm-confirm', { type: 'button', onclick: async () => {
          try { await store.importAll(obj); close(); toast('استوردنا التقدّم', 'ok'); this.start(true) } catch { toast('فشل الاستيراد', 'bad') }
        } }, 'استبدل'), h('button.btn', { type: 'button', onclick: () => close() }, 'إلغاء')))
    })
    await m.closed
    input.value = ''
  }

  resetAll () {
    modal('تصفير التقدّم', (body, close) => {
      const inp = h('input.input.hm-reset-input', { type: 'text', placeholder: 'احذف', 'aria-label': 'اكتب كلمة احذف للتأكيد', autocomplete: 'off' })
      const go = h('button.btn.primary.hm-reset-go', { type: 'button', disabled: true, onclick: async () => {
        for (const k of ['item', 'log', 'day']) await store.clear(k)
        for (const id of await store.keys('meta')) if (id !== 'settings' && id !== 'migration' && id !== 'doneBackfill') await store.del('meta', id)
        close(); toast('صفّرنا التقدّم', 'ok'); this.start(true)
      } }, 'صفّر نهائياً')
      inp.addEventListener('input', () => { go.disabled = inp.value.trim() !== 'احذف' })
      body.append(h('p', 'رح تنمسح كل المراجعات والإحصائيات والسجلّ، وما في رجوع. لتأكّد اكتب كلمة «احذف» بالخانة.'), inp,
        h('div.fb-act', go, h('button.btn', { type: 'button', onclick: () => close() }, 'إلغاء')))
    })
  }
}

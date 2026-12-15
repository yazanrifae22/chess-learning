// #/review — مراجعة اليوم: the due queue from mastery.dueItems(), run through the shared exercise runner.
import { frac, loadCss, createEnv, buildSpec, runExercise, dueText, itemType } from './_exercise.js'
import { h, icon, chip, num, plural, pct, clear } from '../core/ui.js'
import { store } from '../core/store.js'
import * as M from '../core/mastery.js'

const PAGE = 40

export async function mount (el, params, query) {
  loadCss('home.css')
  const R = new Review(el)
  const un = () => R.destroy()
  await R.start()
  return un
}

class Review {
  constructor (el) { this.el = el; this.dead = false; this.cur = null }

  destroy () { this.dead = true; this.cur?.destroy?.(); this.cur = null }

  async start () {
    this.el.append(h('div.loading', 'عم نجهّز مراجعتك…'))
    await store.ready
    this.env = await createEnv()
    this.root = h('section.hm-rv')
    this.area = h('div.hm-rv-area')
    this.head = h('header.page-head.hm-rv-top')
    this.root.append(this.head, this.area)
    clear(this.el); this.el.append(this.root)
    await this.load()
  }

  prefer () { const r = store.settings.repertoire || {}; return [...(r.w || []), ...(r.b || [])] }

  /** Resolve due items to courses, interleave across courses (traps mixed in), cap per run. */
  async load () {
    if (this.dead) return
    this.cur?.destroy?.(); this.cur = null
    clear(this.area)
    const now = new Date()
    const due = await M.dueItems(now)
    this.totalDue = due.length
    const buckets = new Map(); let skipped = 0
    const add = (slug, it) => { if (!buckets.has(slug)) buckets.set(slug, []); buckets.get(slug).push(it) }
    for (const it of due) {
      const type = itemType(it.id); const key = it.id.slice(type.length + 1)
      if (type === 'trap') { const t = this.env.trap(key); if (t && (t.status === 'verified' || t.status === 'weak')) add(t.course, it); else skipped++ } else if (type === 'pos') {
        const c = await this.env.findPos(key, this.prefer()); c ? add(c.slug, it) : skipped++
      } else if (type === 'end') {
        const c = await this.env.findEnd(key, this.prefer()); c ? add(c.slug, it) : skipped++
      } else skipped++
      if (this.dead) return
    }
    const lists = [...buckets.values()]
    const order = []
    for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length) order.push(l[i])
    this.more = Math.max(0, order.length - PAGE)
    const specs = []
    for (const it of order.slice(0, PAGE)) {
      const s = await buildSpec(this.env, it.id, { prefer: this.prefer() })
      s ? specs.push(s) : skipped++
      if (this.dead) return
    }
    this.skipped = skipped
    this.specs = specs
    this.results = []
    this.idx = 0
    this.noRecord = false
    this.t0 = Date.now()
    this.renderTop(specs.length ? 'run' : 'empty')
    if (!specs.length) return this.renderEmpty()
    this.next()
  }

  renderTop (mode) {
    clear(this.head)
    this.head.append(h('div', h('h1', 'مراجعة اليوم'),
      h('p.sub', mode === 'early' ? 'تدريب مبكّر — ما بيتسجّل ولا بيغيّر جدول مراجعاتك.' : 'اسأل نفسك من الذاكرة: كل إجابة بتحدّد موعد المراجعة الجاية.')),
    h('div.hm-chips',
      chip(num(this.totalDue) + ' مستحق اليوم', this.totalDue ? 'warn' : 'muted', 'calendar', { 'data-due-total': this.totalDue }),
      this.skipped ? chip(num(this.skipped) + ' تخطّيناهم (بدون بيانات)', 'muted', 'info') : null))
  }

  progress (i, n, label = 'مراجعة') {
    return h('div.hm-prog', { 'data-total': n, 'data-index': i + 1 },
      h('b', label), h('span.cnt', num(i + 1) + ' / ' + num(n)),
      h('div.bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': i, 'aria-label': 'تقدّم المراجعة' }, h('i', { style: { width: (n ? i / n * 100 : 0) + '%' } })))
  }

  next () {
    if (this.dead) return
    if (this.idx >= this.specs.length) return this.summary()
    const spec = this.specs[this.idx]
    const host = h('div.hm-rv-run')
    clear(this.area); this.area.append(host)
    const last = this.idx + 1 === this.specs.length
    const header = this.progress(this.idx, this.specs.length, this.noRecord ? 'تدريب مبكّر' : 'مراجعة')
    this.cur = runExercise(host, spec, {
      mode: 'review', strict: false, hints: true, env: this.env, header, nextLabel: last ? 'خلّصت — شوف الملخّص' : 'التالي',
      onResult: async res => {
        if (this.noRecord) return null
        const it = await M.record({ item: spec.id, skill: spec.skill, ok: res.ok, hints: res.hints, ms: res.ms, mode: 'review', at: new Date().toISOString(), played: res.played, tags: spec.tags || undefined })
        return { due: it.due, level: it.level, levelName: M.LEVELS_AR[it.level] }
      }
    })
    this.cur.done.then(res => { if (this.dead) return; this.results.push(res); this.idx++; this.next() })
  }

  async summary () {
    this.cur?.destroy?.(); this.cur = null
    const r = this.results; const n = r.length
    const right = r.filter(x => x.ok).length; const wrong = n - right
    const ms = r.reduce((a, x) => a + x.ms, 0)
    const items = await store.all('item')
    const now = new Date(); const t = new Date(now); t.setDate(t.getDate() + 1)
    const k = d => M.dateKey(d)
    const today = items.filter(i => i.due && k(i.due) === k(now) && +new Date(i.due) > +now).length
    const tomorrow = items.filter(i => i.due && k(i.due) === k(t)).length
    const remainingDue = (await M.dueItems(new Date())).length
    clear(this.area)
    const mins = Math.max(1, Math.round(ms / 60000))
    this.area.append(h('div.hm-sum', { dataset: { n, right } },
      h('h2', icon(wrong === 0 ? 'trophy' : 'check'), this.noRecord ? 'خلص التدريب المبكّر' : (wrong === 0 ? 'ممتاز! مراجعة نظيفة' : 'خلصت مراجعة اليوم')),
      h('div.kpis',
        kv(pct(n ? right / n : 0), 'الدقّة', 'ok'), kv(frac(right, n), 'صح'),
        kv(num(wrong), this.noRecord ? 'أخطاء' : 'تعثّرات (بترجع قريب)'),
        kv(plural(mins, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'), 'الوقت الفعلي')),
      this.noRecord ? h('p.muted', 'ما سجّلنا شي من هالتدريب، فجدولك متل ما هو.') : h('div.hm-back',
        h('b', 'شو بيرجعلك:'),
        h('span', today ? num(today) + ' عنصر بيرجع اليوم تاني (يلي تعثّرت فيها)' : 'ما في شي بيرجع اليوم تاني'),
        h('span', tomorrow ? num(tomorrow) + ' عنصر بيرجع بكرا' : 'ما في عناصر مجدولة لبكرا')),
      r.some(x => !x.ok) ? h('div.hm-miss', h('h3', 'يلي لازم تراجعه'), h('ul', r.filter(x => !x.ok).map(x => h('li', h('span', x.spec.course?.name || '') , ' · ', h('a', { href: x.spec.study }, 'ادرسها'))))) : null,
      h('div.fb-act',
        remainingDue > 0 && !this.noRecord ? h('button.btn.primary.hm-continue', { type: 'button', onclick: () => this.load() }, icon('play'), 'كمّل (' + num(remainingDue) + ' لسا مستحق)') : null,
        h('a.btn', { href: '#/' }, icon('home'), 'الرئيسية'),
        h('a.btn', { href: '#/progress' }, icon('chart'), 'تقدّمي'))))
  }

  async renderEmpty () {
    const items = await store.all('item')
    const now = Date.now()
    const upcoming = items.filter(i => i.due && +new Date(i.due) > now).sort((a, b) => +new Date(a.due) - +new Date(b.due))
    const learned = items.filter(i => (i.level || 0) >= 3 && !(i.due && +new Date(i.due) <= now))
    clear(this.area)
    const nextDue = upcoming[0]
    this.area.append(h('div.hm-empty',
      h('div.stub-ico', icon('calendar')),
      h('h2', items.length ? 'ما في شي مستحق هلق' : 'لسا ما في شي للمراجعة'),
      nextDue
        ? h('p', 'أقرب مراجعة: ', h('b', dueText(nextDue.due)), ' (' + new Date(nextDue.due).toLocaleString('ar', { weekday: 'long', hour: 'numeric', minute: '2-digit', numberingSystem: 'latn' }) + ') — ' + num(upcoming.length) + ' عنصر مجدول.')
        : h('p', 'بتبلّش المراجعة بعد ما تتدرّب على أول مسار: كل نقلة بتحفظها بتنجدول لحالها.'),
      this.skipped ? h('p.muted', num(this.skipped) + ' عنصر مستحق ما قدرنا نفتحه لأن بياناته غير متوفّرة.') : null,
      h('div.hm-more-practice',
        h('h3', 'تدريب إضافي'),
        h('div.hm-btns',
          h('a.btn.primary', { href: '#/train/punish' }, icon('swords'), 'عاقب الغلطات'),
          h('a.btn', { href: '#/train/hunter' }, icon('trap'), 'صيّاد الفخاخ'),
          h('a.btn', { href: '#/openings' }, icon('book'), 'تعلّم مسار جديد'),
          h('a.btn', { href: '#/exam' }, icon('medal'), 'اختبار شامل')),
        learned.length ? h('div.hm-early',
          h('button.btn.hm-early-btn', { type: 'button', onclick: () => this.early(learned) }, icon('dumbbell'), 'تدريب مبكّر على ' + num(Math.min(10, learned.length)) + ' عنصر متعلَّم'),
          h('p.small.muted', 'بدون تسجيل: ما في وضع «مراجعة مبكّرة» بالنظام يحمي الجدول، فهالتدريب ما بيكتب شي ولا بيغيّر مواعيدك.')) : null)))
  }

  async early (learned) {
    const pick = learned.slice().sort(() => Math.random() - 0.5).slice(0, 10)
    const specs = []
    for (const it of pick) { const s = await buildSpec(this.env, it.id, { prefer: this.prefer() }); if (s) specs.push(s) }
    if (!specs.length) return
    this.specs = specs; this.results = []; this.idx = 0; this.noRecord = true
    this.renderTop('early')
    this.next()
  }
}

const kv = (v, label, k = '') => h('div.kpi' + (k ? '.' + k : ''), h('b', v), h('small', label))
